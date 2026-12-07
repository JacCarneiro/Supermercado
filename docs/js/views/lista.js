import { h, icon, brl, fmtQtd, norm, clear } from '../util.js';
import { state, setorNome, mercadoAtivo, updateItem, removeItem } from '../store.js';
import { sheet, toast, guarded } from '../ui.js';

const closed = new Set();
const UNITS = ['un', 'kg', 'g', 'L', 'pct', 'cx'];

export function lista() {
  let q = '';
  const box = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });
  const itens = state.atual.itens;

  function draw() {
    clear(box);
    const f = itens.filter((i) => !q || norm(i.nome).includes(norm(q)));
    if (!f.length) { box.append(h('div', { class: 'empty' }, itens.length ? 'Nenhum item encontrado.' : 'Sua lista está vazia. Toque em “Adicionar item”.')); return; }
    const por = new Map();
    f.forEach((i) => { if (!por.has(i.setor_id)) por.set(i.setor_id, []); por.get(i.setor_id).push(i); });
    por.forEach((arr, sid) => {
      const open = !closed.has(sid);
      const g = h('div', { class: 'group' },
        h('button', { class: 'head', 'aria-expanded': String(open), onclick: () => { open ? closed.add(sid) : closed.delete(sid); draw(); } },
          h('span', { class: 'badge' }, arr.length),
          h('span', { class: 'grow', style: { fontSize: '16px', fontWeight: 700 } }, setorNome(sid)),
          h('span', { style: { fontSize: '13px', fontWeight: 600, color: 'var(--muted)' } }, brl(arr.reduce((a, i) => a + i.qtd * (i.preco_estimado || 0), 0))),
          h('span', { style: { transform: open ? 'rotate(180deg)' : 'none', color: 'var(--muted)' } }, icon('chevron', 20, 2.5))),
        open ? arr.map((i) => h('button', { class: 'item', onclick: () => editar(i) },
          h('div', { class: 'grow' }, h('div', { class: 'n' }, i.nome), h('div', { class: 'q' }, fmtQtd(i.qtd, i.unidade))),
          h('div', { class: 'p' }, i.preco_estimado ? brl(i.qtd * i.preco_estimado) : '—'))) : null);
      box.append(g);
    });
  }

  function editar(i) {
    sheet((close) => {
      const qtd = h('input', { class: 'input', type: 'text', inputMode: 'decimal', value: String(i.qtd).replace('.', ',') });
      let un = i.unidade, sid = i.setor_id;
      const un$ = h('div', { class: 'chips' }), s$ = h('div', { class: 'chips' });
      const chips = () => {
        clear(un$).append(...UNITS.map((u) => h('button', { class: 'chip', 'aria-pressed': String(u === un), onclick: () => { un = u; chips(); } }, u)));
        clear(s$).append(...state.setores.map((s) => h('button', { class: 'chip', 'aria-pressed': String(s.id === sid), onclick: () => { sid = s.id; chips(); } }, s.nome)));
      };
      chips();
      const save = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => guarded(save, async () => {
        await updateItem({ id: i.id, qtd: qtd.value, unidade: un, setor_id: sid }); close(); rerender(); }) }, 'Salvar');
      const del = h('button', { class: 'btn btn-danger', style: { flex: 1 }, onclick: () => guarded(del, async () => { await removeItem(i.id); close(); toast('Item removido'); rerender(); }) }, 'Remover');
      return [h('h2', null, i.nome),
        h('div', { class: 'field' }, h('label', null, 'Quantidade'), qtd),
        h('div', null, h('div', { class: 'label' }, 'Unidade'), un$),
        h('div', null, h('div', { class: 'label' }, 'Setor'), s$),
        h('div', { class: 'row' }, del, save)];
    });
  }
  const rerender = () => window.dispatchEvent(new Event('app:rerender'));

  const m = mercadoAtivo();
  draw();
  return h('div', { class: 'view has-fab' },
    h('div', null, h('h1', { class: 'title' }, 'Lista de compras'),
      h('div', { class: 'sub' }, `${itens.length} ${itens.length === 1 ? 'item' : 'itens'} · Estimado ${brl(state.atual.lista.total_estimado)}`)),
    h('a', { class: 'card row', href: '#/mercados', style: { minHeight: '52px', padding: '0 14px' } },
      h('span', { style: { color: 'var(--green)' } }, icon('store', 22)),
      h('div', { class: 'grow', style: { fontSize: '15px', fontWeight: 700 } }, m ? m.nome : '—'),
      h('span', { style: { fontSize: '13px', fontWeight: 700, color: 'var(--green)' } }, 'Trocar')),
    h('label', { class: 'search' }, icon('search', 20), h('input', { type: 'search', placeholder: 'Buscar item na lista', 'aria-label': 'Buscar item na lista', oninput: (e) => { q = e.target.value; draw(); } })),
    h('div', { class: 'label', style: { letterSpacing: '.5px' } }, 'AGRUPADO POR SETOR, NA ORDEM DO SUPERMERCADO'),
    box,
    h('a', { class: 'fab', href: '#/adicionar' }, icon('plus', 24, 2.5), 'Adicionar item'));
}
