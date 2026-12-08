import { h, icon } from './util.js';

const host = () => document.getElementById('app');

export function toast(msg, err = false) {
  const t = h('div', { class: 'toast' + (err ? ' err' : ''), role: 'status' }, msg);
  host().append(t);
  setTimeout(() => t.remove(), err ? 5000 : 2500);
}

/** Folha inferior modal. build(close) devolve o conteúdo. */
export function sheet(build) {
  const close = () => ov.remove();
  const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, build(close)));
  host().append(ov);
  return close;
}

/** Caixa de confirmação no tema do app (substitui o confirm() do navegador). Devolve Promise<boolean>. */
export function confirmar(mensagem, { titulo = 'Tem certeza?', ok = 'Confirmar', perigo = false, cancelar = 'Cancelar' } = {}) {
  return new Promise((resolve) => {
    const fim = (v) => { ov.remove(); document.removeEventListener('keydown', tecla); resolve(v); };
    const tecla = (e) => { if (e.key === 'Escape') fim(false); };
    const btnOk = h('button', { class: 'btn ' + (perigo ? 'btn-danger-solid' : 'btn-primary'), style: { flex: 1.3 }, onclick: () => fim(true) }, ok);
    const ov = h('div', { class: 'overlay confirm', onclick: (e) => { if (e.target === ov) fim(false); } },
      h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': titulo },
        h('h2', null, titulo), h('p', null, mensagem),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-outline', style: { flex: 1 }, onclick: () => fim(false) }, cancelar), btnOk)));
    document.addEventListener('keydown', tecla);
    host().append(ov); btnOk.focus();
  });
}

export function backBar(title, href, sub) {
  return h('div', { class: 'topbar' },
    h('a', { class: 'icon-btn', href, 'aria-label': 'Voltar' }, icon('back', 26, 2.5)),
    h('div', null, h('h1', null, title), sub ? h('div', { class: 'sub', style: { marginTop: 0 } }, sub) : null));
}

/** Roda uma ação mostrando "carregando" no botão (spinner + texto) e travando os botões vizinhos. */
const VERBOS = [[/exclu|remov|apag/i, 'Excluindo…'], [/finaliz/i, 'Finalizando…'], [/cadastr|cri|adicion/i, 'Salvando…'], [/conect/i, 'Conectando…']];
export async function guarded(btn, fn) {
  const old = btn.textContent;
  const irmaos = [...(btn.closest('.overlay, .row, .view') || btn.parentElement || btn).querySelectorAll('button')].filter((b) => b !== btn && !b.disabled);
  btn.disabled = true; irmaos.forEach((b) => { b.disabled = true; });
  const rotulo = (VERBOS.find(([re]) => re.test(old)) || [0, 'Salvando…'])[1];
  btn.classList.add('busy'); btn.textContent = rotulo;
  try { return await fn(); }
  catch (e) { toast(e.message || 'Algo deu errado', true); }
  finally {
    btn.disabled = false; btn.classList.remove('busy'); irmaos.forEach((b) => { b.disabled = false; });
    if (btn.isConnected && !btn.dataset.keep) btn.textContent = old;
  }
}
