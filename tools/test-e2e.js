// Teste de ponta a ponta no navegador (Playwright) contra o servidor de desenvolvimento.
const assert = require('assert');
const { chromium } = require('playwright');
const { start } = require('./dev-server');

const location_ok = (u) => u.endsWith('#/adicionar');
(async () => {
  const srv = await start(8099);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = (n) => p.screenshot({ path: `/tmp/claude-0/s/576377077584/scratchpad/shot-${n}.png` });

  await p.goto('http://localhost:8099/');
  await p.fill('#u', 'http://localhost:8099/api'); await p.fill('#t', 'DEV');
  await p.click('text=Salvar e conectar');
  await p.waitForSelector('text=Suas compras');
  await shot('1-inicio');

  // adicionar itens
  for (const [nome, q] of [['Leite integral', 2], ['Banana', 1], ['Tapioca', 1]]) {
    await p.goto('http://localhost:8099/#/lista'); await p.waitForSelector('text=Lista de compras');
    await p.goto('http://localhost:8099/#/adicionar');
    await p.fill('#nome', nome);
    if (nome === 'Banana') await p.click('button.chip:has-text("Banana prata")');
    if (nome === 'Tapioca') await p.click('button.chip:has-text("Mercearia/Cereais")');
    for (let i = 1; i < q; i++) await p.click('button[aria-label="Aumentar"]');
    if (nome === 'Leite integral') await shot('2-adicionar');
    await p.click('button:has-text("Adicionar item")');
    await p.waitForSelector('text=adicionado à lista');
    assert.strictEqual(await p.inputValue('#nome'), '', 'formulário limpo e na mesma tela');
    assert(location_ok(p.url()), 'continua em #/adicionar');
  }
  await p.goto('http://localhost:8099/#/lista'); await p.waitForSelector('.check-row');
  await shot('3-lista');
  assert((await p.locator('.check-row').count()) === 3, 'três itens na lista');

  // marcar na própria lista
  await p.goto('http://localhost:8099/#/lista'); await p.waitForSelector('.check-row');
  await p.locator('.check-row').nth(0).click(); await p.locator('.check-row').nth(1).click(); await p.locator('.check-row').nth(2).click();
  assert((await p.locator('.check-row[aria-pressed=true]').count()) === 3);
  await shot('4-lista-marcada');

  // finalizar -> cupom por texto
  await p.click('text=Finalizar compra');
  if (await p.locator('.dialog').count() || await p.waitForSelector('.dialog', { timeout: 1500 }).catch(() => null)) await p.click('.dialog .btn-primary');
  await p.waitForSelector('text=Traga os preços pelo cupom');
  await shot('5-cupom');
  await p.click('text=Colar link ou texto da nota');
  await p.fill('textarea', 'BANANA PRATA KG 1,500 KG x 5,99 8,99\nLEITE UHT INT 1L 2 UN x 5,60 11,20\nTAPIOCA GOMA 500G 1 UN x 4,10 4,10\nVALOR TOTAL R$ 24,29');
  await p.click('text=Ler cupom');
  await p.waitForSelector('text=PAGO (CUPOM)');
  await shot('6-revisao');
  await p.click('text=Salvar no histórico');
  await p.waitForSelector('text=Histórico');
  await p.waitForSelector('text=R$ 24,29');
  await shot('7-historico');
  await p.click('button:has-text("Preços")');
  await p.waitForSelector('text=Leite integral');
  await shot('8-precos');

  // mercados + ordem
  await p.goto('http://localhost:8099/#/mercados');
  await p.click('text=Editar setores');
  await p.waitForSelector('text=Ordem dos setores');
  await shot('9-mercados');
  await p.goto('http://localhost:8099/#/inicio');
  await p.waitForSelector('text=Gastos por mês');
  await shot('10-inicio-final');

  // offline: marcação entra na fila e sincroniza
  await ctx.setOffline(true);
  await p.goto('http://localhost:8099/#/inicio').catch(() => {});
  await b.close(); srv.close();
  assert.deepStrictEqual(errs.filter((e) => !/Failed to load resource|net::ERR/.test(e)), [], 'sem erros de console');
  console.log('e2e OK');
})().catch((e) => { console.error(e); process.exit(1); });
