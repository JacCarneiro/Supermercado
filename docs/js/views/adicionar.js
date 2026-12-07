import { h, clear, norm, fmtNum, brl } from '../util.js';
import { state, setorNome, addItem } from '../store.js';
import { backBar, toast, guarded } from '../ui.js';

const UNITS = ['un', 'kg', 'g', 'L', 'pct', 'cx'];

export function adicionar() {
  let qtd = 1, un = 'un', sid = null, sugerido = null, prod = null;
  const nome = h('input', { class: 'input', id: 'nome', type: 'text', autocomplete: 'off', placeholder: 'Ex.: Leite integral', style: { borderColor: 'var(--green)' } });
  const sug$ = h('div', { class: 'chips' }), hint$ = h('div'), qtd$ = h('div', { class: 'val' }), un$ = h('div', { class: 'chips' }), s$ = h('div', { class: 'chips' }), est$ = h('div');
  const step = () => (un === 'kg' ? 0.5 : 1);

  function drawQtd() { qtd$.textContent = fmtNum(qtd); }
  function drawUn() { clear(un$).append(...UNITS.map((u) => h('button', { class: 'chip', 'aria-pressed': String(u === un), onclick: () => { un = u; drawUn(); } }, u))); }
  function drawSetores() {
    clear(s$).append(...state.setores.map((s) => h('button', { class: 'chip', 'aria-pressed': String(s.id === sid), onclick: () => { sid = s.id; drawSetores(); } }, s.nome)));
    clear(hint$);
    if (sugerido && sugerido === sid) hint$.append(h('div', { class: 'hint' }, `Setor sugerido pelo cadastro de produtos: ${setorNome(sugerido)}`));
    clear(est$);
    if (prod && prod.preco_ref) est$.append(h('div', { class: 'hint' }, `Último preço pago: ${brl(prod.preco_ref)} por ${un}`));
  }
  function pick(p) { prod = p; nome.value = p.nome; un = p.unidade_padrao || un; sid = sugerido = p.setor_id; drawUn(); drawSetores(); drawSug(); }
  function drawSug() {
    clear(sug$);
    const q = norm(nome.value);
    if (q.length < 2 || (prod && norm(prod.nome) === q)) return;
    state.produtos.filter((p) => norm(p.nome).includes(q)).slice(0, 5)
      .forEach((p) => sug$.append(h('button', { class: 'chip', style: { height: '44px' }, onclick: () => pick(p) }, p.nome)));
  }
  nome.addEventListener('input', () => { prod = state.produtos.find((p) => norm(p.nome) === norm(nome.value)) || null; if (prod) pick(prod); else { sugerido = null; drawSug(); drawSetores(); } });

  const go = async (btn, voltar) => {
    if (!nome.value.trim()) { toast('Informe o produto', true); nome.focus(); return; }
    await guarded(btn, async () => {
      await addItem({ nome: nome.value, qtd, unidade: un, setor_id: sid || undefined });
      toast(`${nome.value.trim()} adicionado`);
      if (voltar) location.hash = '#/lista';
      else { nome.value = ''; prod = null; qtd = 1; sid = sugerido = null; drawQtd(); drawSug(); drawSetores(); nome.focus(); }
    });
  };
  const b1 = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => go(b1, true) }, 'Adicionar à lista');
  const b2 = h('button', { class: 'btn btn-outline', style: { flex: 1 }, onclick: () => go(b2, false) }, 'Adicionar outro');
  drawQtd(); drawUn(); drawSetores();

  return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    backBar('Novo item', '#/lista'),
    h('div', { class: 'view', style: { paddingTop: '8px', gap: '18px' } },
      h('div', { class: 'field' }, h('label', { for: 'nome' }, 'Produto'), nome, sug$),
      h('div', null, h('div', { class: 'label' }, 'Quantidade'),
        h('div', { class: 'stepper' },
          h('button', { 'aria-label': 'Diminuir', onclick: () => { qtd = Math.max(step(), +(qtd - step()).toFixed(3)); drawQtd(); } }, '−'), qtd$,
          h('button', { class: 'plus', 'aria-label': 'Aumentar', onclick: () => { qtd = +(qtd + step()).toFixed(3); drawQtd(); } }, '+'))),
      h('div', null, h('div', { class: 'label' }, 'Unidade'), un$),
      h('div', null, h('div', { class: 'label' }, 'Setor'), s$, hint$, est$)),
    h('div', { class: 'footbar row' }, b2, b1));
}
