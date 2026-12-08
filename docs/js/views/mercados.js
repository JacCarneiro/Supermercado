import { h, icon, clear } from '../util.js';
import { state, setorNome, ativarMercado, addMercado, setRota, renameMercado, removeMercado } from '../store.js';
import { sheet, toast, guarded, confirmar } from '../ui.js';

export function mercados() {
  const cards = state.mercados.map((m) => {
    const chips = m.rota.slice(0, 3).map((id, i) => `${i + 1} ${setorNome(id)}`);
    if (m.rota.length > 3) chips.push(`+${m.rota.length - 3}`);
    const usar = h('button', { class: 'btn ' + (m.ativo ? '' : 'btn-primary'), style: { flex: 1, minHeight: '48px', borderRadius: '12px', fontSize: '15px', background: m.ativo ? 'var(--green-soft)' : undefined, color: m.ativo ? 'var(--green-dark)' : undefined },
      onclick: () => !m.ativo && guarded(usar, async () => { await ativarMercado(m.id); toast(`${m.nome} em uso`); }) }, m.ativo ? 'Em uso' : 'Usar agora');
    return h('div', { class: 'market' + (m.ativo ? ' on' : '') },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { style: { fontSize: '18px', fontWeight: 800 } }, m.nome), h('div', { class: 'sub' }, `${m.rota.length} setores na ordem de caminhada`)), m.ativo ? h('span', { class: 'tag' }, 'Ativo') : null),
      h('div', { class: 'chips', style: { marginTop: 0, gap: '6px' } }, chips.map((c) => h('span', { class: 'chip sm' }, c))),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-outline', style: { flex: 1, minHeight: '48px', borderRadius: '12px', fontSize: '15px' }, onclick: () => editar(m) }, 'Editar setores'), usar));
  });

  return h('div', { class: 'view' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('h1', { class: 'title' }, 'Supermercados'), h('div', { class: 'sub' }, 'Cada mercado tem a sua própria ordem de setores.'))),
    cards,
    h('button', { class: 'btn', style: { minHeight: '56px', border: '2px dashed var(--green)', background: 'transparent', color: 'var(--green-text)', borderRadius: '16px' }, onclick: novo }, icon('plus', 22, 2.5), 'Novo supermercado'));
}

function novo() {
  sheet((close) => {
    const nome = h('input', { class: 'input', id: 'mn', placeholder: 'Ex.: Mercado do Bairro', style: { borderColor: 'var(--green)' } });
    const copia = h('select', { class: 'input', id: 'mc' }, h('option', { value: '' }, 'Ordem padrão do app'), state.mercados.map((m) => h('option', { value: m.id }, m.nome)));
    const ok = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => guarded(ok, async () => {
      if (!nome.value.trim()) throw new Error('Informe o nome');
      await addMercado(nome.value, copia.value || undefined); close(); toast('Supermercado cadastrado'); }) }, 'Salvar');
    return [h('h2', null, 'Novo supermercado'),
      h('div', { class: 'field' }, h('label', { for: 'mn' }, 'Nome'), nome),
      h('div', { class: 'field' }, h('label', { for: 'mc' }, 'Começar com a ordem de'), copia),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-outline', style: { flex: 1 }, onclick: close }, 'Cancelar'), ok)];
  });
}

/** Reordenar setores: setas grandes (funciona bem no toque). */
function editar(m) {
  sheet((close) => {
    let ordem = m.rota.slice();
    const nome = h('input', { class: 'input', value: m.nome, 'aria-label': 'Nome do supermercado' });
    const lista = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= ordem.length) return; [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; draw(); };
    function draw() {
      clear(lista).append(...ordem.map((id, i) => h('div', { class: 'order-row' },
        h('span', { class: 'pos' }, i + 1), h('span', { class: 'grow', style: { fontWeight: 700 } }, setorNome(id)),
        h('button', { 'aria-label': 'Subir', disabled: i === 0, onclick: () => move(i, -1) }, icon('up', 20, 2.5)),
        h('button', { 'aria-label': 'Descer', disabled: i === ordem.length - 1, onclick: () => move(i, 1) }, icon('down', 20, 2.5)))));
    }
    draw();
    const save = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => guarded(save, async () => {
      if (nome.value.trim() && nome.value.trim() !== m.nome) await renameMercado(m.id, nome.value);
      await setRota(m.id, ordem); close(); toast('Ordem salva'); }) }, 'Salvar ordem');
    const del = h('button', { class: 'btn btn-danger', style: { flex: 1 }, onclick: async () => {
      if (!await confirmar('A ordem dos setores deste mercado também será apagada.', { titulo: `Excluir ${m.nome}?`, ok: 'Excluir', perigo: true })) return;
      guarded(del, async () => { await removeMercado(m.id); close(); }); } }, 'Excluir');
    return [h('h2', null, 'Ordem dos setores'), h('div', { class: 'sub', style: { marginTop: '-8px' } }, 'Monte a sequência do jeito que você caminha neste mercado.'),
      nome, lista, h('div', { class: 'row' }, state.mercados.length > 1 ? del : null, save)];
  });
}
