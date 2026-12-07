/**
 * Rode setup() UMA vez (menu Executar). Cria as abas, os dados iniciais e o token da API.
 * O token aparece no log (Ver > Registros de execução) — cole-o no app na primeira abertura.
 */
function setup() {
  var id = prop_('SPREADSHEET_ID', '');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    ss = SpreadsheetApp.create('Compras de Supermercado');
    PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
    Logger.log('Planilha criada: ' + ss.getUrl());
  }
  SheetDB.reset();

  Object.keys(SHEETS).forEach(function (k) { ensureSheet_(ss, SHEETS[k]); });
  var padrao = ss.getSheetByName('Sheet1') || ss.getSheetByName('Página1');
  if (padrao && ss.getSheets().length > 1) ss.deleteSheet(padrao);

  seed_();

  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('API_TOKEN');
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    props.setProperty('API_TOKEN', token);
  }
  Logger.log('SETUP OK. Token da API (cole no app): ' + token);
  return token;
}

function ensureSheet_(ss, def) {
  var sh = ss.getSheetByName(def.name) || ss.insertSheet(def.name);
  var width = Math.max(sh.getLastColumn(), 1);
  var header = sh.getLastRow() ? sh.getRange(1, 1, 1, width).getValues()[0] : [];
  def.cols.forEach(function (c, i) {
    if (header[i] !== c) sh.getRange(1, i + 1).setValue(c);
  });
  sh.getRange(1, 1, 1, def.cols.length).setFontWeight('bold').setBackground('#e3f3e6');
  sh.setFrozenRows(1);
  return sh;
}

function seed_() {
  if (SheetDB.all(SHEETS.SETORES).length) return;

  var setores = SheetDB.insertMany(SHEETS.SETORES, DEFAULT_SETORES.map(function (n, i) {
    return { nome: n, ordem_padrao: i + 1 };
  }));
  var porNome = {};
  setores.forEach(function (s) { porNome[s.nome] = s; });

  var cats = SheetDB.insertMany(SHEETS.CATEGORIAS, DEFAULT_SETORES.map(function (n) {
    return { nome: n, setor_id: porNome[n].id };
  }));
  var catPorNome = {};
  cats.forEach(function (c) { catPorNome[c.nome] = c; });

  var base = {
    'Hortifruti': [['Banana prata', 'kg'], ['Tomate', 'kg'], ['Alface crespa', 'un'], ['Cebola', 'kg'], ['Batata', 'kg'], ['Cenoura', 'kg'], ['Maçã', 'kg'], ['Laranja', 'kg'], ['Limão', 'kg'], ['Alho', 'un']],
    'Padaria': [['Pão francês', 'un'], ['Pão de forma', 'pct'], ['Bolo', 'un']],
    'Açougue': [['Peito de frango', 'kg'], ['Carne moída', 'kg'], ['Linguiça', 'kg'], ['Bife', 'kg'], ['Ovos', 'cx']],
    'Laticínios': [['Leite integral', 'L'], ['Queijo mussarela', 'g'], ['Iogurte natural', 'un'], ['Manteiga', 'un'], ['Requeijão', 'un']],
    'Mercearia/Cereais': [['Arroz', 'kg'], ['Feijão carioca', 'kg'], ['Macarrão espaguete', 'pct'], ['Açúcar', 'kg'], ['Café', 'pct'], ['Óleo de soja', 'un'], ['Sal', 'kg'], ['Farinha de trigo', 'kg'], ['Molho de tomate', 'un'], ['Aveia', 'pct']],
    'Bebidas': [['Água mineral', 'L'], ['Suco', 'L'], ['Refrigerante', 'L']],
    'Limpeza': [['Detergente', 'un'], ['Sabão em pó', 'kg'], ['Papel higiênico', 'pct'], ['Água sanitária', 'L'], ['Desinfetante', 'un'], ['Amaciante', 'L']],
    'Higiene': [['Sabonete', 'un'], ['Creme dental', 'un'], ['Shampoo', 'un'], ['Desodorante', 'un']],
    'Outros': []
  };
  var prods = [];
  Object.keys(base).forEach(function (setor) {
    base[setor].forEach(function (p) {
      prods.push({ nome: p[0], categoria_id: catPorNome[setor].id, unidade_padrao: p[1], preco_ref: '', apelidos: '', atualizado_em: nowIso_() });
    });
  });
  SheetDB.insertMany(SHEETS.PRODUTOS, prods);

  var mercado = SheetDB.insert(SHEETS.SUPERMERCADOS, { nome: 'Meu supermercado', ativo: true, criado_em: nowIso_() });
  SheetDB.insertMany(SHEETS.ROTAS, setores.map(function (s, i) {
    return { supermercado_id: mercado.id, setor_id: s.id, ordem: i + 1 };
  }));
}
