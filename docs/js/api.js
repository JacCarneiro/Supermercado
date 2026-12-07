/** Cliente da API (Apps Script) + fila offline para marcações feitas sem sinal. */
import { getConfig } from './config.js';

export class ApiError extends Error {}
export class NetworkError extends Error {}

export async function call(action, payload = {}) {
  const { apiUrl, token } = getConfig();
  if (!apiUrl || !token) throw new ApiError('Configure a conexão com a planilha.');
  let res;
  try {
    // text/plain evita o preflight CORS, que o Apps Script não responde
    res = await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token, payload }), redirect: 'follow' });
  } catch (e) { throw new NetworkError('Sem conexão com o servidor.'); }
  let body;
  try { body = await res.json(); } catch { throw new ApiError('Resposta inválida do servidor. Confira a URL do Web App.'); }
  if (!body.ok) throw new ApiError(body.error || 'Erro no servidor');
  return body.data;
}

// ---- fila offline ----
// Cada entrada tem um uid; ids "tmp_…" são itens criados no aparelho que ainda não existem na planilha.
const QKEY = 'sm_outbox_v1';
const read = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } };
const write = (q) => localStorage.setItem(QKEY, JSON.stringify(q));
const subs = new Set();
export const onOutbox = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach((f) => f(read().length));
const SUBSTITUI = ['item.marcar', 'item.update']; // só vale a última marcação/edição do item

let seq = Date.now();
let inFlight = null;     // uid da entrada que está sendo enviada agora
let lastDetalhe = null;  // última lista devolvida por item.add (para trocar tmp_ pelo id real)

export const pending = () => read().length;
export const queued = () => read();
export function enqueue(action, payload) {
  const q = read().filter((x) => !(SUBSTITUI.includes(action) && x.action === action && x.payload.id === payload.id && x.uid !== inFlight));
  q.push({ uid: ++seq, action, payload });
  write(q); emit();
}
/** Cancela um item "tmp_" que ainda não foi enviado. Retorna false se já está sendo enviado/foi enviado. */
export function cancelTmp(tmp) {
  const q = read();
  const add = q.find((x) => x.action === 'item.add' && x.payload.id === tmp);
  if (!add || add.uid === inFlight) return false;
  write(q.filter((x) => x.payload.id !== tmp || x.uid === inFlight)); emit();
  return true;
}

let flushing = null;
async function drain() {
  for (;;) {
    const e = read()[0];
    if (!e) break;
    let payload = e.payload;
    if (e.action !== 'item.add' && String(payload.id || '').startsWith('tmp_')) {
      const real = lastDetalhe && lastDetalhe.itens.filter((i) => i.produto_id === payload.produto_id).pop();
      if (!real) { write(read().filter((x) => x.uid !== e.uid)); emit(); continue; } // item nunca chegou à planilha: nada a fazer
      payload = { ...payload, id: real.id };
    }
    inFlight = e.uid;
    try {
      const r = await call(e.action, payload);
      if (e.action === 'item.add' && r && r.itens) lastDetalhe = r;
    } catch (err) { inFlight = null; if (err instanceof NetworkError) break; /* erro de dados: descarta */ }
    inFlight = null;
    write(read().filter((x) => x.uid !== e.uid)); emit();
  }
  return pending();
}
export function flush() {
  if (flushing) return flushing;
  const p = drain().finally(() => { flushing = null; }); // finally roda depois da atribuição abaixo
  flushing = p;
  return p;
}
