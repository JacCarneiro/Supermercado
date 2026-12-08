/**
 * Ponto de entrada do Web App. O app (GitHub Pages) chama via POST (text/plain, evita preflight CORS):
 *   { action: "item.add", token: "...", payload: {...} }  ->  { ok: true, data: ... } | { ok: false, error: "..." }
 */
function doGet() {
  return json_({ ok: true, data: { app: 'Compras de Supermercado', versao: VERSION } });
}

function doPost(e) {
  var lock = null;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!tokenValido_(req.token)) return json_({ ok: false, error: 'Token inválido', codigo: 'AUTH' });
    SheetDB.reset();
    var escreve = ACOES_LEITURA.indexOf(req.action) < 0;
    if (escreve) { lock = LockService.getScriptLock(); lock.waitLock(25000); }
    var data = despachar_(req.action, req.payload || {});
    return json_({ ok: true, data: data });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    if (lock) lock.releaseLock();
  }
}

var ACOES_LEITURA = ['ping', 'bootstrap', 'historico.compras', 'historico.precos', 'cupom.url', 'cupom.texto', 'cupom.foto'];

function tokenValido_(t) {
  var esperado = prop_('API_TOKEN', '');
  return !!esperado && !!t && String(t) === esperado;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function bootstrap_() {
  var atual = Listas.atual();
  return {
    setores: Catalogo.setores(),
    produtos: Catalogo.produtos(),
    supermercados: Mercados.listar(),
    atual: atual,
    dashboard: Historico.dashboard(),
    servidor: { versao: VERSION, ia: !!prop_('ANTHROPIC_API_KEY', '') }
  };
}

function despachar_(action, p) {
  switch (action) {
    case 'ping': return { pong: true };
    case 'bootstrap': return bootstrap_();

    case 'setor.add': return Catalogo.criarSetor(p);
    case 'setor.rename': return Catalogo.renomearSetor(p);
    case 'setor.remove': return Catalogo.excluirSetor(p);
    case 'setor.move': return Catalogo.moverSetor(p);
    case 'produto.add': return Catalogo.criarProduto(p);
    case 'produto.update': return Catalogo.atualizarProduto(p);
    case 'produto.remove': return Catalogo.excluirProduto(p);

    case 'item.add': return Listas.adicionarItem(p);
    case 'item.update': return Listas.atualizarItem(p);
    case 'item.marcar': return Listas.marcar(p);
    case 'item.remove': return Listas.removerItem(p);
    case 'lista.mercado': return Listas.definirMercado(p);
    case 'lista.finalizar': return Listas.finalizar(p);

    case 'mercado.add': return Mercados.adicionar(p);
    case 'mercado.rename': return Mercados.renomear(p);
    case 'mercado.remove': return Mercados.remover(p);
    case 'mercado.ativar': return { supermercados: Mercados.ativar(p), atual: Listas.atual() };
    case 'mercado.rota': return Mercados.definirRota(p);

    // leitura do cupom: só lê/extrai (não grava); a gravação é cupom.confirmar
    case 'cupom.url': return Cupom.ligar(p.lista_id, Cupom.extrairDeUrl(p.url));
    case 'cupom.texto': return Cupom.ligar(p.lista_id, Cupom.extrairDeTexto(p.texto));
    case 'cupom.foto': return Cupom.ligar(p.lista_id, Cupom.extrairDeFoto(p));
    case 'cupom.confirmar': return Cupom.confirmar(p);

    case 'historico.compras': return Historico.compras();
    case 'historico.precos': return Historico.precos();
    case 'dashboard': return Historico.dashboard();
  }
  throw new Error('Ação desconhecida: ' + action);
}
