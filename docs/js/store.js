/** Estado da aplicação, cache local (abre rápido/offline) e ações que falam com a API. */
import { call, enqueue, flush, pending, NetworkError } from './api.js';

const CACHE = 'sm_cache_v1';
export const state = { ready: false, loading: false, error: null, offline: false,
  setores: [], produtos: [], mercados: [], atual: null, dash: null, ia: false };
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const notify = () => subs.forEach((f) => f());

function apply(d) {
  state.setores = d.setores; state.produtos = d.produtos; state.mercados = d.supermercados;
  state.atual = d.atual; state.dash = d.dashboard; state.ia = !!(d.servidor && d.servidor.ia);
  state.ready = true;
}
export function restoreCache() {
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c) apply(c); } catch { /* ignora */ }
}
export async function load() {
  state.loading = true; state.error = null; notify();
  try {
    await flush();
    const d = await call('bootstrap');
    apply(d); state.offline = false;
    localStorage.setItem(CACHE, JSON.stringify(d));
  } catch (e) {
    if (e instanceof NetworkError && state.ready) state.offline = true; else state.error = e.message;
  } finally { state.loading = false; notify(); }
}
const persist = () => localStorage.setItem(CACHE, JSON.stringify({ setores: state.setores, produtos: state.produtos,
  supermercados: state.mercados, atual: state.atual, dashboard: state.dash, servidor: { ia: state.ia } }));

export const setorNome = (id) => (state.setores.find((s) => s.id === id) || {}).nome || 'Outros';
export const mercadoAtivo = () => state.mercados.find((m) => m.ativo) || state.mercados[0];

// ---- itens ----
export function toggleItem(id) {
  const it = state.atual.itens.find((i) => i.id === id);
  if (!it) return;
  it.comprado = !it.comprado; persist(); notify();
  enqueue('item.marcar', { id, comprado: it.comprado });
  flush().then(() => notify());
}
async function aplicaLista(p) { const d = await p; state.atual = d; persist(); notify(); load(); return d; }
export const addItem = (p) => aplicaLista(call('item.add', { ...p, lista_id: state.atual.lista.id }));
export const updateItem = (p) => aplicaLista(call('item.update', p));
export const removeItem = (id) => aplicaLista(call('item.remove', { id }));

export async function finalizar() {
  const rest = await flush();
  if (rest) throw new NetworkError('Sem conexão: as marcações ainda não foram sincronizadas. Tente de novo com sinal.');
  const r = await call('lista.finalizar', { lista_id: state.atual.lista.id });
  state.atual = r.atual; persist(); notify(); load();
  return r.finalizada_id;
}

// ---- mercados ----
async function mercados(p) { state.mercados = await p; persist(); notify(); }
export const addMercado = (nome, copiar_de) => mercados(call('mercado.add', { nome, copiar_de }));
export const renameMercado = (id, nome) => mercados(call('mercado.rename', { id, nome }));
export const removeMercado = (id) => mercados(call('mercado.remove', { id }));
export const setRota = (supermercado_id, setores) => mercados(call('mercado.rota', { supermercado_id, setores })).then(() => load());
export async function ativarMercado(id) {
  const r = await call('mercado.ativar', { id });
  state.mercados = r.supermercados; state.atual = r.atual; persist(); notify();
}
export { pending };
