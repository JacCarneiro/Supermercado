/**
 * Configuração central: nomes das abas (tabelas) e colunas.
 * Para mudar o modelo de dados, altere aqui e rode setup() de novo
 * (colunas novas são acrescentadas ao fim do cabeçalho).
 */
var VERSION = '1.0.0';

var SHEETS = {
  SETORES:       { name: 'Setores',       cols: ['id', 'nome', 'ordem_padrao'] },
  CATEGORIAS:    { name: 'Categorias',    cols: ['id', 'nome', 'setor_id'] },
  PRODUTOS:      { name: 'Produtos',      cols: ['id', 'nome', 'categoria_id', 'unidade_padrao', 'preco_ref', 'apelidos', 'atualizado_em'] },
  SUPERMERCADOS: { name: 'Supermercados', cols: ['id', 'nome', 'ativo', 'criado_em'] },
  ROTAS:         { name: 'Rotas',         cols: ['id', 'supermercado_id', 'setor_id', 'ordem'] },
  LISTAS:        { name: 'Listas',        cols: ['id', 'nome', 'data', 'supermercado_id', 'status', 'total_estimado', 'total_pago', 'criado_em', 'finalizada_em'] },
  ITENS:         { name: 'Itens',         cols: ['id', 'lista_id', 'produto_id', 'nome', 'setor_id', 'qtd', 'unidade', 'preco_estimado', 'preco_pago', 'comprado', 'atualizado_em'] },
  HISTORICO:     { name: 'Histórico',     cols: ['id', 'lista_id', 'produto_id', 'nome', 'supermercado_id', 'data', 'qtd', 'preco_unit', 'total'] }
};

var STATUS_ABERTA = 'aberta';
var STATUS_FINALIZADA = 'finalizada';

var DEFAULT_SETORES = ['Hortifruti', 'Padaria', 'Açougue', 'Laticínios', 'Mercearia/Cereais', 'Bebidas', 'Limpeza', 'Higiene', 'Outros'];

function prop_(key, fallback) {
  var v = PropertiesService.getScriptProperties().getProperty(key);
  return v === null || v === undefined || v === '' ? fallback : v;
}

function nowIso_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss"); }
function today_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function round2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }
