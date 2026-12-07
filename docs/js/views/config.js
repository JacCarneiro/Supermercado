import { h } from '../util.js';
import { getConfig, saveConfig, clearConfig } from '../config.js';
import { call } from '../api.js';
import { load } from '../store.js';
import { backBar, toast, guarded } from '../ui.js';

export function config(primeiraVez) {
  const c = getConfig();
  const url = h('input', { class: 'input', id: 'u', type: 'url', value: c.apiUrl, placeholder: 'https://script.google.com/macros/s/…/exec', autocapitalize: 'off' });
  const tok = h('input', { class: 'input', id: 't', type: 'password', value: c.token, placeholder: 'Token mostrado ao rodar setup()', autocapitalize: 'off' });
  const ok = h('button', { class: 'btn btn-primary', style: { width: '100%' }, onclick: () => guarded(ok, async () => {
    saveConfig({ apiUrl: url.value, token: tok.value });
    await call('ping');
    toast('Conectado!'); await load(); location.hash = '#/inicio'; }) }, 'Salvar e conectar');
  return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    primeiraVez ? null : backBar('Conexão', '#/inicio'),
    h('div', { class: 'view', style: { paddingTop: primeiraVez ? undefined : '8px' } },
      primeiraVez ? h('div', null, h('h1', { class: 'title' }, 'Compras de Supermercado'), h('div', { class: 'sub' }, 'Conecte o app à sua planilha para começar.')) : null,
      h('div', { class: 'card', style: { fontSize: '14px', lineHeight: 1.5, color: 'var(--muted)' } },
        '1) No Apps Script, rode ', h('b', null, 'setup()'), ' e copie o token do log.', h('br'),
        '2) Implante como Web App e copie a URL terminada em ', h('b', null, '/exec'), '.', h('br'), '3) Cole os dois abaixo. Ficam salvos só neste aparelho.'),
      h('div', { class: 'field' }, h('label', { for: 'u' }, 'URL do Web App'), url),
      h('div', { class: 'field' }, h('label', { for: 't' }, 'Token'), tok), ok,
      primeiraVez ? null : h('button', { class: 'btn btn-danger', onclick: () => { if (confirm('Desconectar este aparelho?')) { clearConfig(); location.hash = '#/config'; location.reload(); } } }, 'Desconectar')));
}
