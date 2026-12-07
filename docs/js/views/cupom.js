import { h, icon, brl, fmtData, pct, clear } from '../util.js';
import { call } from '../api.js';
import { state, load } from '../store.js';
import { backBar, sheet, toast, guarded } from '../ui.js';

/** Importação do cupom fiscal: QR Code, foto ou link/texto -> revisão -> grava preços e histórico. */
export function cupom(listaId) {
  const root = h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } });
  let res = null;

  function pagina(corpo, rodape) {
    clear(root).append(backBar('Cupom fiscal', '#/historico', 'Traga os preços sem digitar'), corpo, rodape || null);
  }

  // ---------- entrada ----------
  function entrada() {
    pagina(h('div', { class: 'view', style: { paddingTop: '8px' } },
      h('div', { class: 'card' }, h('div', { style: { fontSize: '20px', fontWeight: 800 } }, 'Traga os preços pelo cupom'),
        h('div', { class: 'sub', style: { marginTop: '6px', lineHeight: 1.45, fontSize: '14px' } }, 'Nada de digitar item por item. O app lê o cupom e liga cada linha ao produto da sua lista.')),
      opt('qr', 'Escanear QR Code do cupom', 'Mais rápido e mais preciso', true, scanQr),
      opt('camera', 'Fotografar o cupom', state.ia ? 'Leitura do texto da foto' : 'Requer a chave de IA no servidor', false, foto),
      opt('link', 'Colar link ou texto da nota', 'Recebido por e-mail/SMS ou copiado do app da nota', false, colar),
      h('a', { class: 'btn btn-ghost', href: '#/historico' }, 'Pular e importar depois')));
  }
  const opt = (ic, t, s, main, fn) => h('button', { class: 'opt' + (main ? ' main' : ''), onclick: fn }, icon(ic, 30), h('span', { class: 'grow' }, t, h('small', null, s)));

  async function processa(acao, payload, aguarde = 'Lendo o cupom…') {
    pagina(h('div', { class: 'view' }, h('div', { class: 'spin' }), h('div', { class: 'empty' }, aguarde)));
    try { res = await call(acao, { lista_id: listaId, ...payload }); revisao(); }
    catch (e) { toast(e.message, true); entrada(); }
  }

  // QR Code via BarcodeDetector (Chrome/Android). Em navegadores sem suporte, orienta alternativas.
  async function scanQr() {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) {
      toast('Este navegador não lê QR Code aqui. Use “Colar link” ou “Fotografar”.', true); return;
    }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
    catch { toast('Permita o uso da câmera para escanear.', true); return; }
    const video = h('video', { autoplay: true, playsInline: true, muted: true }); video.srcObject = stream;
    let vivo = true;
    const fim = () => { vivo = false; stream.getTracks().forEach((t) => t.stop()); ov.remove(); };
    const ov = h('div', { class: 'scan' }, video, h('div', { class: 'bar' }, h('span', null, 'Aponte para o QR Code do cupom'), h('button', { class: 'btn btn-line', style: { minHeight: '44px' }, onclick: fim }, 'Cancelar')));
    document.getElementById('app').append(ov);
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    (async function loop() {
      while (vivo) {
        try { const r = await det.detect(video); if (r.length && /^https?:\/\//i.test(r[0].rawValue)) { const url = r[0].rawValue; fim(); processa('cupom.url', { url }); return; } } catch { /* quadro ainda não pronto */ }
        await new Promise((r) => setTimeout(r, 250));
      }
    })();
  }

  function foto() {
    if (!state.ia) { toast('Leitura por foto precisa da ANTHROPIC_API_KEY configurada no Apps Script.', true); return; }
    const inp = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });
    inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return;
      const { base64, mime } = await reduz(f);
      processa('cupom.foto', { imagem: base64, mime }, 'Lendo a foto do cupom…');
    });
    document.body.append(inp); inp.click(); setTimeout(() => inp.remove(), 60000);
  }

  function colar() {
    sheet((close) => {
      const ta = h('textarea', { class: 'input', placeholder: 'Cole aqui o link da nota (https://…) ou o texto do cupom', 'aria-label': 'Link ou texto do cupom' });
      const ok = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => { const v = ta.value.trim(); if (!v) return; close(); /^https?:\/\/\S+$/i.test(v) ? processa('cupom.url', { url: v }) : processa('cupom.texto', { texto: v }); } }, 'Ler cupom');
      return [h('h2', null, 'Colar link ou texto'), ta, h('div', { class: 'row' }, h('button', { class: 'btn btn-outline', style: { flex: 1 }, onclick: close }, 'Cancelar'), ok)];
    });
  }

  // ---------- revisão ----------
  function revisao() {
    const linhas = res.linhas;
    const pagoLinhas = () => linhas.reduce((a, l) => a + (Number(l.total) || 0), 0);
    const pago = res.total || pagoLinhas();
    const est = res.estimado || 0;
    const diff = pago - est;
    const ligados = new Set(linhas.map((l) => l.item_id).filter(Boolean));
    const precisa = linhas.filter((l) => l.status !== 'ok');

    const nomeItem = (id) => (res.itens_sem_linha.find((i) => i.id === id) || {}).nome;
    const lista$ = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } });
    function draw() {
      clear(lista$);
      const itensLista = new Map();
      res.itens_sem_linha.forEach((i) => itensLista.set(i.id, i.nome));
      linhas.forEach((l) => { if (l.item_id) itensLista.set(l.item_id, l.item_nome || itensLista.get(l.item_id)); });
      linhas.forEach((l) => {
        const attn = l.status !== 'ok';
        const usados = new Set(linhas.filter((x) => x !== l).map((x) => x.item_id));
        const sel = h('select', { class: 'input', 'aria-label': `Item da lista para “${l.nome}”`, onchange: (e) => { l.item_id = e.target.value || null; l.item_nome = l.item_id ? itensLista.get(l.item_id) : null; l.status = l.item_id ? 'ok' : 'sem'; draw(); } },
          h('option', { value: '' }, 'Ignorar esta linha'), [...itensLista].filter(([id]) => !usados.has(id)).map(([id, n]) => h('option', { value: id, selected: id === l.item_id }, n)));
        const d = l.item_id && l.est_unit ? l.preco_unit - l.est_unit : null;
        lista$.append(h('div', { class: 'line' + (attn ? ' attn' : '') },
          attn ? h('div', { style: { fontSize: '14px', fontWeight: 800, color: 'var(--amber-ink)' } }, l.status === 'confirmar' ? `“${l.nome}” ${brl(l.total)} é o item ${l.item_nome}?` : `“${l.nome}” ${brl(l.total)} não achou um item da lista`) : null,
          attn ? h('div', { class: 'row' }, l.status === 'confirmar' ? h('button', { class: 'btn btn-primary', style: { flex: 1, minHeight: '44px', fontSize: '15px' }, onclick: () => { l.status = 'ok'; draw(); } }, 'Sim, é esse') : null, h('div', { style: { flex: 1.4 } }, sel)) :
          h('div', { class: 'row', style: { width: '100%' } },
            h('div', { class: 'grow' }, h('div', { class: 'nm' }, l.item_nome), h('div', { class: 'sm' }, `cupom: ${l.nome}`)),
            h('div', { style: { textAlign: 'right' } }, h('div', { style: { fontSize: '16px', fontWeight: 800 } }, brl(l.total)),
              d !== null && Math.abs(d) >= 0.005 ? h('div', { class: 'sm ' + (d > 0 ? 'up' : 'down'), style: { fontWeight: 800 } }, `${d > 0 ? '↑' : '↓'} ${brl(Math.abs(d))}/un`) : null))));
      });
      if (res.itens_sem_linha.some((i) => !linhas.some((l) => l.item_id === i.id))) {
        lista$.append(h('div', { class: 'sub' }, 'Itens da lista que não apareceram no cupom: ' + res.itens_sem_linha.filter((i) => !linhas.some((l) => l.item_id === i.id)).map((i) => i.nome).join(', ') + '.'));
      }
    }
    draw();

    const salvar = h('button', { class: 'btn btn-primary', style: { width: '100%', minHeight: '56px', borderRadius: '16px', fontSize: '17px' }, onclick: () => guarded(salvar, async () => {
      await call('cupom.confirmar', { lista_id: listaId, linhas, total: res.total || pagoLinhas(), data: res.data });
      toast('Preços salvos no histórico'); await load(); location.hash = '#/historico'; }) }, 'Salvar no histórico');

    pagina(h('div', { class: 'view', style: { paddingTop: '8px' } },
      h('div', { class: 'card', style: { borderRadius: '20px', display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' } },
        h('div', { class: 'row' },
          h('div', { class: 'grow' }, h('div', { class: 'label' }, 'ESTIMADO'), h('div', { style: { fontSize: '24px', fontWeight: 800 } }, est ? brl(est) : '—')),
          h('div', { class: 'grow' }, h('div', { class: 'label' }, 'PAGO (CUPOM)'), h('div', { style: { fontSize: '24px', fontWeight: 800, color: 'var(--green-dark)' } }, brl(pago)))),
        est ? h('div', { class: 'pill' + (diff > 0 ? ' warn' : '') }, diff <= 0 ? `Você gastou ${brl(-diff)} a menos que o estimado (${pct(diff / est * 100)})` : `Você gastou ${brl(diff)} a mais que o estimado (${pct(diff / est * 100)})`) : null),
      h('div', { class: 'sub' }, `${linhas.filter((l) => l.item_id).length} de ${linhas.length} linhas ligadas a itens da lista${res.data ? ' · ' + fmtData(res.data) : ''}`),
      precisa.length ? h('div', { class: 'pill warn' }, `${precisa.length} ${precisa.length === 1 ? 'linha precisa' : 'linhas precisam'} de confirmação`) : null,
      lista$), h('div', { class: 'footbar' }, salvar));
  }

  entrada();
  return root;
}

/** Reduz a foto (lado maior 1600px, JPEG) antes de enviar: mais rápido e dentro do limite do Apps Script. */
function reduz(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve({ base64: c.toDataURL('image/jpeg', 0.82).split(',')[1], mime: 'image/jpeg' });
    };
    img.onerror = () => reject(new Error('Não foi possível abrir a foto'));
    img.src = URL.createObjectURL(file);
  });
}
