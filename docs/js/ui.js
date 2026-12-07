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

export function backBar(title, href, sub) {
  return h('div', { class: 'topbar' },
    h('a', { class: 'icon-btn', href, 'aria-label': 'Voltar' }, icon('back', 26, 2.5)),
    h('div', null, h('h1', null, title), sub ? h('div', { class: 'sub', style: { marginTop: 0 } }, sub) : null));
}

export async function guarded(btn, fn) {
  const old = btn.textContent; btn.disabled = true;
  try { return await fn(); }
  catch (e) { toast(e.message || 'Algo deu errado', true); }
  finally { btn.disabled = false; if (btn.isConnected && !btn.dataset.keep) btn.textContent = old; }
}
