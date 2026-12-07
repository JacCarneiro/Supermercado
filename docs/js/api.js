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
const QKEY = 'sm_outbox_v1';
const read = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } };
const write = (q) => localStorage.setItem(QKEY, JSON.stringify(q));
const subs = new Set();
export const onOutbox = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach((f) => f(read().length));

export const pending = () => read().length;
export function enqueue(action, payload) {
  const q = read().filter((x) => !(x.action === action && x.payload.id === payload.id)); // só vale a última marcação do item
  q.push({ action, payload });
  write(q); emit();
}
let flushing = null;
async function drain() {
  let q = read();
  while (q.length) {
    const [first] = q;
    try { await call(first.action, first.payload); }
    catch (e) { if (e instanceof NetworkError) break; /* erro de dados: descarta a marcação */ }
    q = read().slice(1); write(q); emit();
  }
  return pending();
}
export function flush() {
  if (flushing) return flushing;
  const p = drain().finally(() => { flushing = null; }); // finally roda depois da atribuição abaixo
  flushing = p;
  return p;
}
