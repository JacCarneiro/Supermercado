import { h, icon, clear } from './util.js';
import { isConfigured } from './config.js';
import { state, subscribe, restoreCache, load } from './store.js';
import { flush, onOutbox } from './api.js';
import { onInstallChange } from './install.js';
import { inicio } from './views/inicio.js';
import { lista } from './views/lista.js';
import { adicionar } from './views/adicionar.js';
import { produtos } from './views/produtos.js';
import { mercados } from './views/mercados.js';
import { cupom } from './views/cupom.js';
import { historico, limparCacheHistorico } from './views/historico.js';
import { config } from './views/config.js';
import { applyTheme } from './theme.js';

const app = document.getElementById('app');
const NAV = [['inicio', 'Início', 'home'], ['lista', 'Lista', 'list'], ['produtos', 'Produtos', 'grid'], ['mercados', 'Mercados', 'store'], ['historico', 'Histórico', 'history']];
const ROTAS = { inicio, lista, adicionar, produtos, mercados, historico };
const SEM_NAV = ['cupom', 'config'];
let atual = '';

function rota() {
  const [, nome = 'inicio', arg] = location.hash.split('/');
  return { nome, arg };
}

function render() {
  const { nome, arg } = rota();
  if (!isConfigured()) { clear(app).append(config(true)); return; }
  if (nome === 'config') { clear(app).append(config(false)); return; }
  if (!state.ready) {
    clear(app).append(h('div', { class: 'view' }, state.error
      ? [h('div', { class: 'empty' }, state.error), h('button', { class: 'btn btn-primary', onclick: () => load() }, 'Tentar de novo'), h('a', { class: 'btn btn-ghost', href: '#/config' }, 'Rever conexão')]
      : h('div', { class: 'spin', role: 'status', 'aria-label': 'Carregando' })));
    app.querySelector('.view').style.flex = '1 1 0';
    if (!SEM_NAV.includes(nome)) app.append(barraNav(nome));
    return;
  }
  const scroll = app.querySelector('.view');
  const y = scroll && atual === location.hash ? scroll.scrollTop : 0;
  let view;
  try { view = nome === 'cupom' ? cupom(arg) : (ROTAS[nome] || inicio)(); }
  catch (e) { view = h('div', { class: 'view' }, h('div', { class: 'empty' }, 'Erro ao montar a tela: ' + e.message)); }
  // a tela ocupa o espaço restante e a barra de abas fica sempre visível embaixo (inclusive no Safari/iOS)
  view.style.flex = '1 1 0'; view.style.minHeight = '0';
  clear(app).append(view);
  if (!SEM_NAV.includes(nome)) {
    app.append(barraNav(nome));
  }
  const nv = app.querySelector('.view'); if (nv && y) nv.scrollTop = y;
  atual = location.hash;
}

function barraNav(nome) {
  return h('nav', { class: 'nav', 'aria-label': 'Navegação principal' }, NAV.map(([k, t, ic]) =>
    h('a', { href: `#/${k}`, 'aria-current': (nome === k || (nome === 'adicionar' && k === 'lista') || (!ROTAS[nome] && k === 'inicio')) ? 'page' : null }, icon(ic, 24), t)));
}

// Telas com formulário/overlay não podem ser redesenhadas por mudanças de estado.
const ESTATICAS = ['adicionar', 'produtos', 'cupom', 'config']; // essas telas se atualizam sozinhas (mantêm busca e rolagem)
subscribe(() => { if (!ESTATICAS.includes(rota().nome) && !app.querySelector('.overlay, .scan')) render(); });
window.addEventListener('app:rerender', () => { if (!ESTATICAS.includes(rota().nome)) render(); });
window.addEventListener('hashchange', () => { if (rota().nome === 'historico') limparCacheHistorico(); render(); window.scrollTo(0, 0); });
onInstallChange(() => { if (rota().nome === 'inicio') render(); });
onOutbox(() => { if (rota().nome === 'lista' && !app.querySelector('.overlay')) render(); });
window.addEventListener('online', () => { flush().then(() => load()); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && isConfigured()) load(); });

// Altura real da área visível (alguns navegadores/PWAs erram o 100dvh logo após recarregar e escondem a barra de abas).
function ajustaAltura() { app.style.height = (window.visualViewport ? window.visualViewport.height : window.innerHeight) + 'px'; }
ajustaAltura();
['resize', 'orientationchange', 'pageshow', 'focus'].forEach((ev) => window.addEventListener(ev, ajustaAltura));
if (window.visualViewport) window.visualViewport.addEventListener('resize', ajustaAltura);
setTimeout(ajustaAltura, 300); setTimeout(ajustaAltura, 1200);

applyTheme();
restoreCache();
render();
if (isConfigured()) load();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
