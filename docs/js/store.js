/** Estado da aplicação, cache local (abre rápido/offline) e ações que falam com a API. */
import { call, enqueue, flush, pending, queued, cancelTmp, NetworkError } from './api.js';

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
    apply(d); reaplicaFila(); state.offline = false;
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
  enqueue('item.marcar', { id, produto_id: it.produto_id, comprado: it.comprado });
  flush().then(() => notify());
}
async function aplicaLista(p) { const d = await p; state.atual = d; persist(); notify(); load(); return d; }
export const addItem = (p) => aplicaLista(call('item.add', { ...p, lista_id: state.atual.lista.id }));
const semTmp = (id) => { if (String(id).startsWith('tmp_')) throw new Error('Aguarde um instante: o item ainda está sendo salvo.'); };
export const updateItem = (p) => { semTmp(p.id); return aplicaLista(call('item.update', p)); };
export const removeItem = (id) => { semTmp(id); return aplicaLista(call('item.remove', { id })); };

/** Cadastra um produto novo no catálogo (planilha) e atualiza a lista local de produtos. */
export async function addProduto({ nome, unidade, setor_id }) {
  const r = await call('produto.add', { nome, unidade, setor_id });
  state.produtos = r.produtos; persist(); notify();
  return r.produto;
}

/** Edição/exclusão exigem a fila vazia (itens "tmp_" ainda não existem na planilha). */
async function catalogo(acao, payload) {
  if (await flush()) throw new NetworkError('Sem conexão: aguarde sincronizar os itens antes de alterar produtos.');
  const r = await call(acao, payload);
  state.produtos = r.produtos; state.atual = r.atual; persist(); notify();
  return r;
}
/** Categorias (setores): criar, renomear, mover e excluir. */
async function setoresAcao(acao, payload) {
  if (await flush()) throw new NetworkError('Sem conexão: aguarde sincronizar os itens antes de alterar categorias.');
  const r = await call(acao, payload);
  state.setores = r.setores; state.produtos = r.produtos; state.atual = r.atual; persist(); notify();
  return r;
}
export const addSetor = (nome) => setoresAcao('setor.add', { nome });
export const renameSetor = (id, nome) => setoresAcao('setor.rename', { id, nome });
export const moveSetor = (id, dir) => setoresAcao('setor.move', { id, dir });
export const removeSetor = (id) => setoresAcao('setor.remove', { id });
export const updateProduto = (p) => catalogo('produto.update', p);
export const removeProduto = (id) => catalogo('produto.remove', { id });

// ---- seleção rápida pela aba Produtos: aparece na hora e sincroniza em segundo plano ----
let tmpSeq = 0, timer = null;
export const itemDoProduto = (pid) => state.atual.itens.find((i) => i.produto_id === pid);
function ordena() {
  const rota = state.atual.rota || [];
  state.atual.itens.sort((a, b) => (rota.indexOf(a.setor_id) - rota.indexOf(b.setor_id)) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
function syncSoon() { // junta vários toques e só então confere com a planilha
  flush().then(() => notify());
  clearTimeout(timer);
  timer = setTimeout(() => { if (!pending()) load(); else syncSoon(); }, 1200);
}
export function toggleProduto(p) {
  const it = itemDoProduto(p.id);
  if (!it) {
    const tmp = 'tmp_' + Date.now().toString(36) + (++tmpSeq);
    const unidade = p.unidade_padrao || 'un';
    state.atual.itens.push({ id: tmp, produto_id: p.id, nome: p.nome, setor_id: p.setor_id, qtd: 1, unidade, preco_estimado: p.preco_ref, preco_pago: null, comprado: false });
    ordena();
    enqueue('item.add', { id: tmp, nome: p.nome, qtd: 1, unidade, setor_id: p.setor_id || undefined, lista_id: state.atual.lista.id });
  } else {
    state.atual.itens = state.atual.itens.filter((i) => i.id !== it.id);
    if (!(String(it.id).startsWith('tmp_') && cancelTmp(it.id))) enqueue('item.remove', { id: it.id, produto_id: it.produto_id });
  }
  persist(); notify(); syncSoon();
}
export function mudarQtd(it, delta) {
  const passo = it.unidade === 'kg' ? 0.5 : 1;
  it.qtd = Math.max(passo, +(it.qtd + delta * passo).toFixed(3));
  enqueue('item.update', { id: it.id, produto_id: it.produto_id, qtd: it.qtd });
  persist(); notify(); syncSoon();
}
/** Depois de recarregar do servidor, reaplica o que ainda está na fila (toques feitos durante a requisição). */
function reaplicaFila() {
  if (!state.atual) return;
  const itens = state.atual.itens;
  for (const e of queued()) {
    const p = e.payload;
    if (e.action === 'item.add' && !itens.some((i) => i.id === p.id || i.produto_id === (state.produtos.find((x) => x.nome === p.nome) || {}).id)) {
      const pr = state.produtos.find((x) => x.nome === p.nome);
      itens.push({ id: p.id, produto_id: pr ? pr.id : null, nome: p.nome, setor_id: p.setor_id || null, qtd: p.qtd, unidade: p.unidade, preco_estimado: pr ? pr.preco_ref : null, preco_pago: null, comprado: false });
    } else if (e.action === 'item.marcar') { const it = itens.find((i) => i.id === p.id); if (it) it.comprado = p.comprado; }
    else if (e.action === 'item.update') { const it = itens.find((i) => i.id === p.id); if (it) it.qtd = p.qtd; }
    else if (e.action === 'item.remove') { const k = itens.findIndex((i) => i.id === p.id); if (k >= 0) itens.splice(k, 1); }
  }
  ordena();
}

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
