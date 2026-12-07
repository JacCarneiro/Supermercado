import { h, brl, fmtData, pct, clear } from '../util.js';
import { call } from '../api.js';

let aba = 'compras';
let cache = { compras: null, precos: null };

export function historico() {
  const corpo = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });
  const segs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Visão' });

  function drawSegs() {
    clear(segs).append(...[['compras', 'Compras'], ['precos', 'Preços']].map(([k, t]) =>
      h('button', { 'aria-pressed': String(aba === k), onclick: () => { aba = k; drawSegs(); drawCorpo(); } }, t)));
  }
  async function drawCorpo() {
    clear(corpo);
    if (!cache[aba]) {
      corpo.append(h('div', { class: 'spin' }));
      try { cache[aba] = await call(aba === 'compras' ? 'historico.compras' : 'historico.precos'); }
      catch (e) { clear(corpo).append(h('div', { class: 'empty' }, e.message)); return; }
      clear(corpo);
    }
    const dados = cache[aba];
    if (aba === 'compras') {
      if (!dados.length) corpo.append(h('div', { class: 'empty' }, 'Suas compras finalizadas aparecem aqui.'));
      dados.forEach((c) => corpo.append(h(c.pago === null ? 'a' : 'div', { class: 'card row', href: c.pago === null ? `#/cupom/${c.id}` : null },
        h('div', { class: 'grow' }, h('div', { style: { fontSize: '16px', fontWeight: 800 } }, c.supermercado), h('div', { class: 'sub', style: { fontSize: '13px' } }, `${fmtData(c.data)} · ${c.itens} itens`)),
        c.pago === null ? h('span', { style: { fontWeight: 800, color: 'var(--green-text)', fontSize: '14px' } }, 'Importar cupom')
          : h('div', { style: { textAlign: 'right' } }, h('div', { style: { fontSize: '17px', fontWeight: 800 } }, brl(c.pago)),
            c.delta_pct === null ? null : h('div', { class: c.delta_pct > 0 ? 'up' : 'down', style: { fontSize: '12px', fontWeight: 800 } }, `${c.delta_pct > 0 ? '↑' : '↓'} ${pct(c.delta_pct)} vs. estimado`)))));
    } else {
      corpo.append(h('div', { class: 'sub' }, 'Variação do preço unitário nas últimas compras.'));
      if (!dados.length) corpo.append(h('div', { class: 'empty' }, 'Importe um cupom fiscal para acompanhar os preços.'));
      dados.forEach((p) => corpo.append(h('div', { class: 'card row' },
        h('div', { class: 'grow' }, h('div', { style: { fontSize: '16px', fontWeight: 800 } }, p.nome),
          h('div', { class: 'sub', style: { fontSize: '13px' } }, `${brl(p.de)} → `, h('b', { style: { color: 'var(--ink)' } }, brl(p.para))),
          p.melhor ? h('div', { class: 'sub', style: { fontSize: '12px' } }, `Menor: ${brl(p.melhor.preco)} · ${p.melhor.mercado}`) : null),
        spark(p.serie.map((s) => s.preco), p.delta_pct > 0),
        h('div', { class: p.delta_pct > 0 ? 'up' : 'down', style: { width: '68px', textAlign: 'right', fontSize: '14px', fontWeight: 800 } }, p.serie.length < 2 ? '—' : `${p.delta_pct > 0 ? '↑ +' : '↓ '}${pct(p.delta_pct)}`))));
    }
  }
  drawSegs(); drawCorpo();
  return h('div', { class: 'view' }, h('h1', { class: 'title' }, 'Histórico'), segs, corpo);
}
export const limparCacheHistorico = () => { cache = { compras: null, precos: null }; };

function spark(v, sobe) {
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1, step = v.length > 1 ? 76 / (v.length - 1) : 0;
  const pts = v.map((x, i) => `${(4 + i * step).toFixed(1)},${(32 - ((x - min) / span) * 28).toFixed(1)}`).join(' ');
  return h('span', { html: `<svg width="84" height="36" viewBox="0 0 84 36" role="img" aria-label="Tendência de preço"><polyline points="${pts}" fill="none" style="stroke:${sobe ? 'var(--amber)' : 'var(--green-text)'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>` });
}
