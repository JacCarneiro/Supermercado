import { h, icon, fmtQtd } from '../util.js';
import { state, setorNome, toggleItem, finalizar } from '../store.js';
import { pending } from '../api.js';
import { toast, guarded } from '../ui.js';

/** Lista completa por setor (na ordem do mercado), para ir marcando o que já está no carrinho. */
export function compras() {
  const itens = state.atual.itens;
  const feitos = itens.filter((i) => i.comprado).length;
  const pct = itens.length ? Math.round((feitos / itens.length) * 100) : 0;
  const m = state.mercados.find((x) => x.id === state.atual.lista.supermercado_id) || state.mercados.find((x) => x.ativo);

  const por = new Map();
  itens.forEach((i) => { if (!por.has(i.setor_id)) por.set(i.setor_id, []); por.get(i.setor_id).push(i); });

  const fin = h('button', { class: 'btn btn-primary', style: { width: '100%', minHeight: '56px', borderRadius: '16px', fontSize: '17px' }, onclick: () => guarded(fin, async () => {
    const falta = itens.length - feitos;
    if (falta && !confirm(`Faltam ${falta} ${falta === 1 ? 'item' : 'itens'}. Eles passam para a próxima lista. Finalizar a compra?`)) return;
    const id = await finalizar();
    location.hash = `#/cupom/${id}`;
  }) }, 'Finalizar compra');

  const sync = pending();
  return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    h('div', { class: 'shop-head' },
      h('div', { class: 'row', style: { gap: '8px' } },
        h('a', { class: 'icon-btn', href: '#/lista', 'aria-label': 'Voltar' }, icon('back', 26, 2.5)),
        h('div', { class: 'grow' },
          h('div', { style: { fontSize: '20px', fontWeight: 800 } }, m ? m.nome : 'Compras'),
          h('div', { style: { fontSize: '14px', fontWeight: 600 } }, `${feitos} de ${itens.length} itens no carrinho`)),
        sync ? h('span', { class: 'sync' }, state.offline ? `Offline · ${sync}` : 'Sincronizando…') : null,
        h('div', { style: { fontSize: '20px', fontWeight: 800 } }, pct + '%')),
      h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('div', { style: { width: pct + '%' } }))),
    h('div', { class: 'view', style: { paddingTop: '8px', gap: '8px' } },
      itens.length ? [...por.entries()].map(([sid, arr]) => [
        h('div', { class: 'sec-title' }, h('h2', null, setorNome(sid)), h('span', null, `${arr.filter((i) => i.comprado).length} de ${arr.length}`)),
        arr.map((i) => h('button', { class: 'check-row', 'aria-pressed': String(i.comprado), onclick: () => toggleItem(i.id) },
          h('span', { class: 'box' }, i.comprado ? icon('check', 22, 3.5) : null),
          h('span', { class: 'nm' }, i.nome), h('span', { class: 'qt' }, fmtQtd(i.qtd, i.unidade))))]) :
        h('div', { class: 'empty' }, 'Nada na lista ainda.', h('br'), h('a', { href: '#/adicionar', style: { color: 'var(--green)', fontWeight: 800 } }, 'Adicionar itens'))),
    h('div', { class: 'footbar' }, fin));
}
