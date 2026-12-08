import { h, icon, brl, hoje } from '../util.js';
import { state, mercadoAtivo } from '../store.js';
import { installState, promptInstall } from '../install.js';
import { getTheme, toggleTheme } from '../theme.js';

export function inicio() {
  const lista = state.atual, dash = state.dash || { meses: [], gasto_mes: 0, media: 0, economia: 0, compras_mes: 0 };
  const m = mercadoAtivo();
  const escuro = getTheme() === 'dark';
  const itens = lista ? lista.itens : [];
  const setores = new Set(itens.map((i) => i.setor_id)).size;
  const feitos = itens.filter((i) => i.comprado).length;
  const max = Math.max(1, ...dash.meses.map((x) => x.valor));

  const inst = installState();
  const installCard = inst.mode === 'none' ? null : h('div', { class: 'card row' },
    h('div', { style: { width: '40px', height: '40px', borderRadius: '12px', background: 'var(--green-soft)', color: 'var(--green-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' } }, icon('phone', 22)),
    h('div', { class: 'grow' },
      h('div', { style: { fontSize: '14px', fontWeight: 700 } }, 'Instale na tela inicial'),
      h('div', { class: 'sub', style: { fontSize: '12px' } }, inst.mode === 'ios' ? 'Toque em Compartilhar › Adicionar à Tela de Início.' : 'Abra como um app, em tela cheia.')),
    inst.mode === 'prompt' ? h('button', { class: 'btn btn-primary', style: { minHeight: '44px', borderRadius: '12px', fontSize: '14px' }, onclick: promptInstall }, 'Instalar') : null);

  return h('div', { class: 'view has-fab' },
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('div', { class: 'sub', style: { fontWeight: 500 } }, hoje()), h('h1', { class: 'title' }, 'Suas compras')),
      h('button', { class: 'icon-btn', 'aria-label': escuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro', title: escuro ? 'Modo claro' : 'Modo escuro',
        onclick: () => { toggleTheme(); window.dispatchEvent(new Event('app:rerender')); } }, icon(escuro ? 'sun' : 'moon', 24)),
      h('button', { class: 'icon-btn', 'aria-label': 'Atualizar o app', title: 'Atualizar o app', onclick: atualizarApp }, icon('refresh', 24)),
      h('a', { class: 'icon-btn', href: '#/config', 'aria-label': 'Configurações' }, icon('gear', 24)),
      ),

    h('div', { class: 'hero' },
      h('div', null,
        h('div', { class: 'eyebrow' }, 'PRÓXIMA COMPRA'),
        h('div', { class: 'name' }, m ? m.nome : 'Escolha um supermercado'),
        h('div', { style: { fontSize: '14px', marginTop: '2px' } },
          `${itens.length} ${itens.length === 1 ? 'item' : 'itens'} · ${setores} ${setores === 1 ? 'setor' : 'setores'}` +
          (lista && lista.lista.total_estimado ? ` · Estimado ${brl(lista.lista.total_estimado)}` : '') +
          (feitos ? ` · ${feitos} no carrinho` : ''))),
      h('a', { class: 'btn btn-white', href: itens.length ? '#/lista' : '#/adicionar' }, itens.length ? 'Abrir lista de compras' : 'Adicionar itens', icon('arrow', 20, 2.5))),

    h('div', { class: 'tile-grid' },
      tile('Gasto no mês', brl(dash.gasto_mes)), tile('Média por compra', brl(dash.media)),
      tile(dash.economia >= 0 ? 'Economia vs. estimado' : 'Acima do estimado', brl(Math.abs(dash.economia)), true), tile('Compras no mês', String(dash.compras_mes))),

    h('div', { class: 'card' },
      h('div', { class: 'row', style: { justifyContent: 'space-between' } },
        h('div', { style: { fontSize: '15px', fontWeight: 700 } }, 'Gastos por mês'),
        h('a', { href: '#/historico', style: { fontSize: '13px', fontWeight: 700, color: 'var(--green-text)' } }, 'Ver histórico')),
      h('div', { class: 'bars' }, dash.meses.map((x, i) =>
        h('div', { class: 'b' },
          h('div', { class: 't' }, x.valor ? String(Math.round(x.valor)) : ''),
          h('div', { class: 'bar', style: { height: Math.round((x.valor / max) * 70) + 'px', background: i === dash.meses.length - 1 ? 'var(--green)' : 'var(--green-mid)' } }),
          h('div', { class: 't' }, x.mes))))),
    installCard,
    h('a', { class: 'fab', href: '#/adicionar' }, icon('plus', 24, 2.5), 'Adicionar item'));
}
const tile = (k, v, soft) => h('div', { class: 'card tile' + (soft ? ' soft' : '') }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));

// Apaga o cache do app e recarrega para pegar a versão mais nova publicada.
async function atualizarApp() {
  const app = document.getElementById('app');
  app.append(h('div', { class: 'loading-full', role: 'status' },
    h('div', { class: 'spin', 'aria-label': 'Atualizando' }), h('div', { class: 'sub' }, 'Atualizando o app…')));
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (window.caches) {
      const ks = await caches.keys();
      await Promise.all(ks.map((k) => caches.delete(k)));
    }
  } catch (e) { /* segue para o reload */ }
  location.reload();
}
