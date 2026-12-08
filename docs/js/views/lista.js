import { h, icon, brl, fmtQtd, norm, clear } from '../util.js';
import { state, setorNome, mercadoAtivo, toggleItem, updateItem, removeItem, finalizar } from '../store.js';
import { pending } from '../api.js';
import { sheet, toast, guarded, confirmar } from '../ui.js';

const UNITS = ['un', 'kg', 'g', 'L', 'pct', 'cx'];

/** Lista de compras por setor (na ordem do supermercado): é a mesma tela para montar a lista e para marcar no mercado. */
export function lista() {
  let q = '';
  const itens = state.atual.itens;
  const feitos = itens.filter((i) => i.comprado).length;
  const pct = itens.length ? Math.round((feitos / itens.length) * 100) : 0;
  const m = mercadoAtivo();
  const box = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });

  function draw() {
    clear(box);
    const f = itens.filter((i) => !q || norm(i.nome).includes(norm(q)));
    if (!f.length) { box.append(h('div', { class: 'empty' }, itens.length ? 'Nenhum item encontrado.' : 'Sua lista está vazia. Toque em “Adicionar item”.')); return; }
    const por = new Map();
    f.forEach((i) => { if (!por.has(i.setor_id)) por.set(i.setor_id, []); por.get(i.setor_id).push(i); });
    por.forEach((arr, sid) => {
      box.append(h('div', { class: 'sec-title' }, h('h2', null, setorNome(sid)), h('span', null, `${arr.filter((i) => i.comprado).length} de ${arr.length}`)));
      arr.forEach((i) => box.append(h('div', { class: 'row', style: { gap: '6px' } },
        h('button', { class: 'check-row', style: { flex: 1, minWidth: 0 }, 'aria-pressed': String(i.comprado), onclick: () => toggleItem(i.id) },
          h('span', { class: 'box' }, i.comprado ? icon('check', 22, 3.5) : null),
          h('span', { class: 'nm' }, i.nome), h('span', { class: 'qt' }, fmtQtd(i.qtd, i.unidade))),
        h('button', { class: 'icon-btn', style: { flex: 'none', color: 'var(--muted)' }, 'aria-label': `Editar ${i.nome}`, onclick: () => editar(i) }, icon('edit', 22)))));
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
        await updateItem({ id: i.id, qtd: qtd.value, unidade: un, setor_id: sid }); close(); }) }, 'Salvar');
      const del = h('button', { class: 'btn btn-danger', style: { flex: 1 }, onclick: () => guarded(del, async () => { await removeItem(i.id); close(); toast('Item removido'); }) }, 'Remover');
      return [h('h2', null, i.nome),
        h('div', { class: 'field' }, h('label', null, 'Quantidade'), qtd),
        h('div', null, h('div', { class: 'label' }, 'Unidade'), un$),
        h('div', null, h('div', { class: 'label' }, 'Setor'), s$),
        h('div', { class: 'row' }, del, save)];
    });
  }

  const fin = h('button', { class: 'btn btn-primary', style: { flex: 1, whiteSpace: 'nowrap', padding: '0 10px', fontSize: '15px' }, onclick: async () => {
    if (!itens.length) { toast('A lista está vazia', true); return; }
    const falta = itens.length - feitos;
    if (falta && !await confirmar(`Faltam ${falta} ${falta === 1 ? 'item' : 'itens'}. Eles passam para a próxima lista.`, { titulo: 'Finalizar a compra?', ok: 'Finalizar' })) return;
    guarded(fin, async () => { const id = await finalizar(); location.hash = `#/cupom/${id}`; });
  } }, 'Finalizar compra');

  draw();
  const sync = pending();
  return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    h('div', { class: 'view', style: { gap: '12px' } },
      h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('h1', { class: 'title' }, 'Lista de compras'),
          h('div', { class: 'sub' }, `${feitos} de ${itens.length} no carrinho · Estimado ${brl(state.atual.lista.total_estimado)}`)),
        sync ? h('span', { class: 'sync', style: { background: 'var(--green-soft)', color: 'var(--green-dark)' } }, state.offline ? `Offline · ${sync}` : 'Sincronizando…') : null),
      h('div', { class: 'progress', style: { background: 'var(--green-soft)' }, role: 'progressbar', 'aria-label': 'Progresso das compras', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' },
        h('div', { style: { width: pct + '%', background: 'var(--green)' } })),
      h('a', { class: 'card row', href: '#/mercados', style: { minHeight: '52px', padding: '0 14px' } },
        h('span', { style: { color: 'var(--green-text)' } }, icon('store', 22)),
        h('div', { class: 'grow', style: { fontSize: '15px', fontWeight: 700 } }, m ? m.nome : '—'),
        h('span', { style: { fontSize: '13px', fontWeight: 700, color: 'var(--green-text)' } }, 'Trocar')),
      h('label', { class: 'search' }, icon('search', 20), h('input', { type: 'search', placeholder: 'Buscar item na lista', 'aria-label': 'Buscar item na lista', oninput: (e) => { q = e.target.value; draw(); } })),
      box),
    h('div', { class: 'footbar row' },
      h('a', { class: 'btn btn-outline', style: { flex: 1, whiteSpace: 'nowrap', padding: '0 10px', fontSize: '15px' }, href: '#/adicionar' }, icon('plus', 20, 2.5), 'Adicionar item'), fin));
}
