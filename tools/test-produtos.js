// Teste da aba Produtos: toques rápidos, quantidade, cancelar antes de sincronizar e remover.
const assert = require('assert');
const { chromium } = require('playwright');
const { start, gas } = require('./dev-server');

const servidor = () => gas.call('bootstrap').data.atual.itens;
const espera = async (cond, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (cond()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error('tempo esgotado esperando a sincronização'); };

(async () => {
  const srv = await start(8098);
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const U = 'http://localhost:8098/';
  // os diálogos de confirmação são do app: confirma automaticamente quando aparecem
  const auto = setInterval(() => p.evaluate(() => { const b = document.querySelector('.dialog .row button:last-child'); if (b) b.click(); }).catch(() => {}), 80);
  await p.goto(U);
  await p.fill('#u', U + 'api'); await p.fill('#t', 'DEV'); await p.click('text=Salvar e conectar');
  await p.waitForSelector('text=Suas compras');
  await p.goto(U + '#/produtos'); await p.waitForSelector('.pick-row');
  const linha = (nome) => p.locator('.pick-row', { has: p.locator('.nm', { hasText: new RegExp('^' + nome + '$') }) });
  const marcados = () => p.locator('.pick-row[aria-pressed=true]').count();

  // 1) três toques seguidos aparecem na hora e chegam à planilha
  for (const n of ['Arroz', 'Café', 'Banana prata']) await linha(n).click();
  assert.strictEqual(await marcados(), 3, 'marcação imediata');
  assert(await p.locator('text=3 itens na lista de compras').count(), 'contador');
  await espera(() => servidor().length === 3).catch(async (e) => { console.log('servidor:', servidor().map((i) => i.nome), 'fila:', await p.evaluate(() => localStorage.getItem('sm_outbox_v1'))); throw e; });
  assert.deepStrictEqual(servidor().map((i) => i.nome).sort(), ['Arroz', 'Banana prata', 'Café']);

  // 2) quantidade
  await p.locator('button[aria-label="Aumentar Arroz"]').click();
  await p.locator('button[aria-label="Aumentar Arroz"]').click();
  await espera(() => servidor().find((i) => i.nome === 'Arroz').qtd === 2).catch(async (e) => { console.log('servidor:', servidor().map((i) => [i.nome, i.qtd]), 'fila:', await p.evaluate(() => localStorage.getItem('sm_outbox_v1')), 'tela:', await p.locator('.qty-strip .v').allInnerTexts()); throw e; });
  // 3) liga e desliga rápido: não pode sobrar na planilha
  await linha('Sal').click(); await linha('Sal').click();
  await p.waitForTimeout(2500);
  assert(!servidor().some((i) => i.nome === 'Sal'), 'Sal cancelado');
  assert.strictEqual(await marcados(), 3);
  // 3b) liga, deixa enviar e desliga ainda com id temporário
  await linha('Açúcar').click(); await p.waitForTimeout(150); await linha('Açúcar').click();
  await p.waitForTimeout(3000);
  assert(!servidor().some((i) => i.nome === 'Açúcar'), 'Açúcar cancelado mesmo após enviar');
  // 4) remover item já sincronizado
  await linha('Café').click();
  await espera(() => !servidor().some((i) => i.nome === 'Café'));
  // 5) busca mantém o foco/texto ao tocar
  await p.fill('input[type=search]', 'feij'); await linha('Feijão carioca').click();
  assert.strictEqual(await p.inputValue('input[type=search]'), 'feij', 'busca preservada');
  await espera(() => servidor().some((i) => i.nome === 'Feijão carioca'));
  // 5b) cadastrar produto novo (com e sem adicionar à lista)
  await p.fill('input[type=search]', 'granola');
  await p.click('text=Cadastrar “granola”');
  await p.fill('#np', 'granola caseira');
  await p.click('.sheet button:has-text("pct")'); await p.click('.sheet button:has-text("Mercearia/Cereais")');
  await p.click('.sheet button.btn-primary');
  await p.waitForSelector('text=Granola caseira cadastrado');
  await espera(() => servidor().some((i) => i.nome === 'Granola caseira' && i.unidade === 'pct'));
  assert(gas.call('bootstrap').data.produtos.some((x) => x.nome === 'Granola caseira'), 'no catálogo');
  assert.strictEqual(await p.inputValue('input[type=search]'), '', 'busca limpa após cadastrar');
  await p.click('button:has-text("Novo produto")'); await p.fill('#np', 'Pilha AA');
  await p.click('.sheet button:has-text("Já adicionar")'); // desliga "adicionar à lista"
  assert(await p.locator('.sheet button:has-text("Só cadastrar")').count(), 'alternou para só cadastrar');
  await p.click('.sheet button.btn-primary');
  await p.waitForSelector('text=Pilha AA cadastrado');
  await p.waitForTimeout(2000);
  assert(gas.call('bootstrap').data.produtos.some((x) => x.nome === 'Pilha AA'), 'Pilha no catálogo');
  assert(!servidor().some((i) => i.nome === 'Pilha AA'), 'Pilha fora da lista');
  await p.click('button:has-text("Novo produto")'); await p.fill('#np', 'arroz');
  await p.click('.sheet button.btn-primary');
  await p.waitForSelector('text=já está cadastrado');
  await p.click('.sheet button:has-text("Cancelar")');
  // 5c) editar: renomeia, muda setor e unidade; o item que já está na lista acompanha
  await p.fill('input[type=search]', ''); await p.waitForTimeout(200);
  await p.click('button[aria-label="Editar Granola caseira"]');
  await p.fill('#np', 'granola low carb');
  await p.click('.sheet button:has-text("Padaria")'); await p.click('.sheet button:has-text("cx")');
  await p.click('.sheet button.btn-primary');
  await p.waitForSelector('text=Produto atualizado');
  const gr = () => gas.call('bootstrap').data.produtos.find((x) => x.nome === 'Granola low carb');
  assert(gr(), 'renomeado no catálogo'); assert.strictEqual(gr().unidade_padrao, 'cx');
  assert(servidor().some((i) => i.nome === 'Granola low carb'), 'item da lista renomeado');
  assert(await p.locator('.pick-row .nm', { hasText: 'Granola low carb' }).count(), 'aparece na tela');
  // 5d) editar com nome de outro produto é recusado
  await p.click('button[aria-label="Editar Granola low carb"]'); await p.fill('#np', 'arroz');
  await p.click('.sheet button.btn-primary'); await p.waitForSelector('text=Já existe outro produto');
  await p.click('.sheet button.btn-danger'); // excluir (confirmação aceita)
  await p.waitForSelector('text=Produto excluído');
  assert(!gas.call('bootstrap').data.produtos.some((x) => x.nome === 'Granola low carb'), 'excluído do catálogo');
  assert(!servidor().some((i) => i.nome === 'Granola low carb'), 'saiu da lista');
  assert.strictEqual(await p.locator('.pick-row .nm', { hasText: 'Granola low carb' }).count(), 0, 'sumiu da tela');
  // 6) a Lista mostra tudo, sem ids temporários
  await p.waitForTimeout(2500);
  await p.goto(U + '#/lista'); await p.waitForSelector('.check-row');
  assert.strictEqual(await p.locator('.check-row').count(), servidor().length);
  const cache = await p.evaluate(() => localStorage.getItem('sm_cache_v1'));
  assert(!/"tmp_/.test(cache), 'sem ids temporários no cache');
  assert.deepStrictEqual(errs, []);
  await p.screenshot({ path: '/tmp/claude-0/s/576377077584/scratchpad/prod-lista.png' });
  await p.goto(U + '#/produtos'); await p.waitForSelector('.pick-row'); await p.waitForTimeout(300);
  await p.screenshot({ path: '/tmp/claude-0/s/576377077584/scratchpad/prod-tela.png' });
  // categorias nas configurações
  await p.goto(U + '#/config'); await p.waitForSelector('.cat-row');
  await p.click('text=Nova'); await p.fill('#nc', 'pet shop'); await p.click('.overlay .btn-primary');
  await p.waitForSelector('.cat-row:has-text("Pet shop")');
  assert(gas.call('bootstrap').data.setores.some((x) => x.nome === 'Pet shop'), 'categoria na planilha');
  await p.click('[aria-label="Editar Pet shop"]'); await p.fill('#nc', 'Animais'); await p.click('.overlay .btn-primary');
  await p.waitForSelector('.cat-row:has-text("Animais")');
  await p.screenshot({ path: '/tmp/claude-0/s/576377077584/scratchpad/cfg.png' });
  await p.click('[aria-label="Editar Animais"]'); await p.click('.btn-danger:has-text("Excluir")');
  await p.waitForFunction(() => !document.querySelector('.cat-row')?.parentElement.textContent.includes('Animais'));
  assert(!gas.call('bootstrap').data.setores.some((x) => x.nome === 'Animais'), 'categoria excluída');
  assert.deepStrictEqual(errs, []);
  await b.close(); srv.close();
  clearInterval(auto); console.log('produtos OK');
})().catch((e) => { console.error(e); process.exit(1); });
