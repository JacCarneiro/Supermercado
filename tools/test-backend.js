const assert = require('assert');
const { createGas } = require('./gas-mock');
const g = createGas();
const token = g.setup();
const ok = (action, p) => { const r = g.call(action, p); assert(r.ok, action + ': ' + r.error); return r.data; };

assert.strictEqual(g.call('bootstrap', {}, 'errado').ok, false);
let b = ok('bootstrap');
assert.strictEqual(b.setores.length, 9);
assert(b.produtos.length > 30);
assert.strictEqual(b.supermercados.length, 1);
const setor = (n) => b.setores.find((s) => s.nome === n).id;

// itens: produto conhecido herda setor; produto novo vai ao setor escolhido
let d = ok('item.add', { nome: 'Leite integral', qtd: '6', unidade: 'L' });
assert.strictEqual(d.itens[0].setor_id, setor('Laticínios'));
d = ok('item.add', { nome: 'Banana prata', qtd: '1,5', unidade: 'kg' });
d = ok('item.add', { nome: 'Tapioca', qtd: 2, unidade: 'pct', setor_id: setor('Mercearia/Cereais') });
d = ok('item.add', { nome: 'Água sanitária', qtd: 2, unidade: 'L' });
assert.strictEqual(d.itens.length, 4);
assert.strictEqual(d.itens[0].nome, 'Banana prata', 'ordenado pela rota (Hortifruti primeiro)');
assert.strictEqual(d.itens[0].qtd, 1.5);
assert.strictEqual(ok('bootstrap').produtos.find((p) => p.nome === 'Tapioca').setor_id, setor('Mercearia/Cereais'));

// rota por mercado: inverter ordem muda a ordenação
const mid = b.supermercados[0].id;
const inv = b.supermercados[0].rota.slice().reverse();
ok('mercado.rota', { supermercado_id: mid, setores: inv });
d = ok('bootstrap').atual;
assert.strictEqual(d.itens[0].nome, 'Água sanitária', 'Limpeza vem antes após inverter');
ok('mercado.rota', { supermercado_id: mid, setores: b.supermercados[0].rota });

// novo mercado copia ordem; ativar
let ms = ok('mercado.add', { nome: 'Atacadão', copiar_de: mid });
assert.strictEqual(ms.length, 2);
const novo = ms.find((m) => m.nome === 'Atacadão');
assert.deepStrictEqual(novo.rota, b.supermercados[0].rota);
ok('mercado.ativar', { id: novo.id });
ok('mercado.ativar', { id: mid });

// marcar
d = ok('bootstrap').atual;
const ids = d.itens.map((i) => i.id);
ok('item.marcar', { id: ids[0], comprado: true });
ok('item.marcar', { id: ids[1], comprado: true });
ok('item.marcar', { id: ids[2], comprado: true });
assert.strictEqual(ok('item.marcar', { id: 'inexistente', comprado: true }).ignorado, true);

// finalizar: não comprado migra
let f = ok('lista.finalizar', { lista_id: d.lista.id });
assert.strictEqual(f.atual.itens.length, 1);
assert.notStrictEqual(f.atual.lista.id, d.lista.id);

// cupom por texto
const texto = `SUPERMERCADO X
CNPJ 00.000.000/0001-00
001 7891 BANANA PRATA KG 1,532 KG x 5,99 9,18
002 LEITE UHT INT 1L 6 UN x 5,60 33,60
003 TAPIOCA GOMA 500G 2 UN x 4,10 8,20
VALOR TOTAL R$ 50,98`;
const c = ok('cupom.texto', { lista_id: d.lista.id, texto });
assert.strictEqual(c.linhas.length, 3);
assert(c.linhas.every((l) => l.item_id), 'todas ligadas: ' + JSON.stringify(c.linhas.map((l) => [l.nome, l.item_nome, l.status])));
assert.strictEqual(c.total, 50.98);
const conf = ok('cupom.confirmar', { lista_id: d.lista.id, linhas: c.linhas, total: c.total, data: '2026-12-07' });
assert.strictEqual(conf.itens_gravados, 3);

// histórico, preços e apelidos aprendidos
const compras = ok('historico.compras');
assert.strictEqual(compras[0].pago, 50.98);
const precos = ok('historico.precos');
assert(precos.find((p) => p.nome === 'Leite integral').para === 5.6);
const prod = g.sandbox.SheetDB.all(g.sandbox.SHEETS.PRODUTOS).find((p) => p.nome === 'Leite integral');
assert(prod.apelidos.includes('leite uht int 1l'));
assert.strictEqual(Number(prod.preco_ref), 5.6);
// reimportar substitui o histórico (idempotente)
ok('cupom.confirmar', { lista_id: d.lista.id, linhas: c.linhas, total: c.total, data: '2026-12-07' });
assert.strictEqual(g.sandbox.SheetDB.all(g.sandbox.SHEETS.HISTORICO).length, 3);
// estimativa do próximo item vem do último cupom
const d2 = ok('item.add', { nome: 'Leite integral', qtd: 6, unidade: 'L' });
assert.strictEqual(d2.itens.find((i) => i.nome === 'Leite integral').preco_estimado, 5.6);
assert.strictEqual(ok('dashboard').compras_mes >= 1, true);
// cadastro de produto no catálogo
const np = ok('produto.add', { nome: 'açúcar demerara', unidade: 'kg', setor_id: setor('Mercearia/Cereais') });
assert.strictEqual(np.produto.nome, 'Açúcar demerara');
assert.strictEqual(np.produto.setor_id, setor('Mercearia/Cereais'));
assert.strictEqual(np.produto.unidade_padrao, 'kg');
assert(np.produtos.some((x) => x.id === np.produto.id));
assert.strictEqual(g.call('produto.add', { nome: 'ACUCAR DEMERARA' }).ok, false, 'duplicado recusado (ignora acento/maiúscula)');
assert.strictEqual(g.call('produto.add', { nome: '  ' }).ok, false);
assert.strictEqual(ok('produto.add', { nome: 'Pilha' }).produto.setor_id, setor('Outros'), 'sem setor vai para Outros');
// editar / excluir produto
const dem = np.produto;
ok('item.add', { nome: 'Açúcar demerara', qtd: 2, unidade: 'kg' });
const rn = ok('produto.update', { id: dem.id, nome: 'açúcar mascavo', unidade: 'g', setor_id: setor('Padaria') });
assert.strictEqual(rn.produtos.find((x) => x.id === dem.id).nome, 'Açúcar mascavo');
assert.strictEqual(rn.produtos.find((x) => x.id === dem.id).unidade_padrao, 'g');
assert.strictEqual(rn.produtos.find((x) => x.id === dem.id).setor_id, setor('Padaria'));
const it2 = rn.atual.itens.find((i) => i.produto_id === dem.id);
assert.strictEqual(it2.nome, 'Açúcar mascavo', 'item da lista aberta acompanha o nome');
assert.strictEqual(it2.setor_id, setor('Padaria'), 'e o setor');
assert.strictEqual(it2.unidade, 'kg', 'unidade do item não muda');
assert.strictEqual(g.call('produto.update', { id: dem.id, nome: 'arroz' }).ok, false, 'nome de outro produto recusado');
assert.strictEqual(g.call('produto.update', { id: dem.id, nome: ' ' }).ok, false);
assert.strictEqual(g.call('produto.update', { id: 'x', nome: 'Z' }).ok, false);
assert.strictEqual(ok('produto.update', { id: dem.id, nome: 'Açúcar mascavo' }).produtos.length, rn.produtos.length, 'mesmo nome em si é permitido');
// histórico: renomear propaga; excluir mantém o histórico e tira da lista aberta
const leite = ok('bootstrap').produtos.find((x) => x.nome === 'Leite integral');
ok('produto.update', { id: leite.id, nome: 'Leite integral UHT' });
assert(ok('historico.precos').some((x) => x.nome === 'Leite integral UHT'), 'histórico renomeado');
const antes = ok('bootstrap').atual.itens.length;
const ex = ok('produto.remove', { id: dem.id });
assert(!ex.produtos.some((x) => x.id === dem.id));
assert.strictEqual(ex.atual.itens.length, antes - 1, 'saiu da lista aberta');
assert.strictEqual(g.sandbox.SheetDB.all(g.sandbox.SHEETS.HISTORICO).length, 3, 'histórico mantido');
assert.deepStrictEqual(ok('produto.remove', { id: dem.id }).produtos.some((x) => x.id === dem.id), false, 'excluir de novo é inofensivo');
// categorias (setores)
const c1 = ok('setor.add', { nome: 'pet shop' });
const ps = c1.setores.find((x) => x.nome === 'Pet shop');
assert(ps, 'criada com inicial maiúscula');
assert.strictEqual(g.call('setor.add', { nome: 'PET SHOP' }).ok, false, 'duplicada recusada');
assert.strictEqual(g.call('setor.add', { nome: ' ' }).ok, false);
const pr1 = ok('produto.add', { nome: 'Ração', unidade: 'kg', setor_id: ps.id });
assert.strictEqual(pr1.produto.setor_id, ps.id, 'produto cai na nova categoria');
assert.strictEqual(ok('setor.rename', { id: ps.id, nome: 'animais' }).setores.find((x) => x.id === ps.id).nome, 'Animais');
assert.strictEqual(g.call('setor.rename', { id: ps.id, nome: 'padaria' }).ok, false, 'nome de outra recusado');
const ord = ok('setor.move', { id: ps.id, dir: -1 }).setores.map((x) => x.id);
assert.strictEqual(ord[ord.length - 2], ps.id, 'subiu uma posição');
assert.strictEqual(g.call('setor.remove', { id: setor('Outros') }).ok, false, 'Outros protegida');
const rm = ok('setor.remove', { id: ps.id });
assert(!rm.setores.some((x) => x.id === ps.id));
assert.strictEqual(rm.produtos.find((x) => x.id === pr1.produto.id).setor_id, setor('Outros'), 'produtos vão para Outros');
console.log('backend OK — token:', token.slice(0, 6) + '…');
