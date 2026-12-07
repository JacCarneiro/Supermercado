import { h, icon, norm, clear, fmtQtd } from '../util.js';
import { state, subscribe, setorNome, itemDoProduto, toggleProduto, mudarQtd } from '../store.js';

const fechados = new Set();

/** Catálogo de produtos cadastrados: tocar adiciona (ou tira) da lista de compras. */
export function produtos() {
  let q = '';
  const sub$ = h('div', { class: 'sub' });
  const lista$ = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });
  const foot$ = h('div');

  function draw() {
    const noLista = state.atual.itens.length;
    clear(sub$).append(`${noLista} ${noLista === 1 ? 'item' : 'itens'} na lista de compras`);

    clear(lista$);
    const rota = state.atual.rota || [];
    const grupos = new Map();
    state.produtos.filter((p) => !q || norm(p.nome).includes(norm(q))).forEach((p) => {
      const k = p.setor_id || 'outros';
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(p);
    });
    if (!grupos.size) lista$.append(h('div', { class: 'empty' }, q ? 'Nenhum produto encontrado.' : 'Nenhum produto cadastrado ainda.'));
    const ordem = [...grupos.keys()].sort((a, b) => (rota.indexOf(a) < 0 ? 99 : rota.indexOf(a)) - (rota.indexOf(b) < 0 ? 99 : rota.indexOf(b)));
    ordem.forEach((sid) => {
      const arr = grupos.get(sid).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const aberto = q || !fechados.has(sid);
      const sel = arr.filter((p) => itemDoProduto(p.id)).length;
      lista$.append(h('button', { class: 'sec-title btn-like', 'aria-expanded': String(!!aberto), onclick: () => { fechados.has(sid) ? fechados.delete(sid) : fechados.add(sid); draw(); } },
        h('h2', null, sid === 'outros' ? 'Outros' : setorNome(sid)),
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, `${sel} de ${arr.length}`,
          h('span', { style: { transform: aberto ? 'rotate(180deg)' : 'none' } }, icon('chevron', 18, 2.5)))));
      if (!aberto) return;
      arr.forEach((p) => {
        const it = itemDoProduto(p.id);
        lista$.append(h('button', { class: 'check-row pick-row', 'aria-pressed': String(!!it), onclick: () => {
          if (it && it.comprado && !confirm(`${p.nome} já está marcado como comprado. Tirar da lista?`)) return;
          toggleProduto(p); } },
          h('span', { class: 'box' }, it ? icon('check', 22, 3.5) : null),
          h('span', { class: 'nm' }, p.nome),
          it ? null : h('span', { class: 'un' }, p.unidade_padrao || 'un')));
        if (it) lista$.append(h('div', { class: 'qty-strip' }, 'Quantidade',
          h('button', { 'aria-label': `Diminuir ${p.nome}`, onclick: () => mudarQtd(it, -1) }, '−'),
          h('span', { class: 'v' }, fmtQtd(it.qtd, it.unidade)),
          h('button', { class: 'plus', 'aria-label': `Aumentar ${p.nome}`, onclick: () => mudarQtd(it, 1) }, '+')));
      });
    });

    clear(foot$);
    if (noLista) foot$.append(h('div', { class: 'footbar' }, h('a', { class: 'btn btn-primary', href: '#/lista', style: { width: '100%', minHeight: '56px', borderRadius: '16px', fontSize: '17px' } },
      `Ver lista de compras (${noLista})`, icon('arrow', 20, 2.5))));
  }

  const root = h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    h('div', { class: 'view', style: { gap: '12px' } },
      h('div', null, h('h1', { class: 'title' }, 'Produtos'), sub$),
      h('div', { class: 'sub', style: { marginTop: '-6px' } }, 'Toque no que precisa comprar: ele vai direto para a lista.'),
      h('label', { class: 'search' }, icon('search', 20), h('input', { type: 'search', placeholder: 'Buscar produto', 'aria-label': 'Buscar produto', oninput: (e) => { q = e.target.value; draw(); } })),
      lista$),
    foot$);
  draw();
  const unsub = subscribe(() => { if (!root.isConnected) { unsub(); return; } draw(); }); // mudanças de estado redesenham só a lista
  return root;
}
