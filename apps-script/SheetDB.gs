/**
 * Camada de acesso ao Google Sheets: cada aba é uma "tabela" com cabeçalho na linha 1.
 * Mantém um cache por requisição (cada execução do Apps Script começa vazia).
 */
var SheetDB = (function () {
  var _ss = null;
  var _cache = {};

  function ss() {
    if (_ss) return _ss;
    var id = prop_('SPREADSHEET_ID', '');
    _ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
    if (!_ss) throw new Error('Planilha não encontrada. Rode setup() ou defina SPREADSHEET_ID.');
    return _ss;
  }

  function sheet(def) {
    var sh = ss().getSheetByName(def.name);
    if (!sh) throw new Error('Aba "' + def.name + '" não existe. Rode setup().');
    return sh;
  }

  function fromCell(v, col) {
    if (v instanceof Date) {
      return Utilities.formatDate(v, Session.getScriptTimeZone(), col === 'data' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss");
    }
    return v;
  }

  function rowToObj(def, row) {
    var o = {};
    for (var i = 0; i < def.cols.length; i++) o[def.cols[i]] = fromCell(row[i], def.cols[i]);
    return o;
  }

  function objToRow(def, o) {
    return def.cols.map(function (c) { return o[c] === undefined || o[c] === null ? '' : o[c]; });
  }

  function all(def) {
    if (_cache[def.name]) return _cache[def.name];
    var sh = sheet(def);
    var last = sh.getLastRow();
    var list = [];
    if (last >= 2) {
      var vals = sh.getRange(2, 1, last - 1, def.cols.length).getValues();
      list = vals.map(function (r) { return rowToObj(def, r); });
    }
    _cache[def.name] = list;
    return list;
  }

  function newId() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

  function insert(def, obj) {
    return insertMany(def, [obj])[0];
  }

  function insertMany(def, objs) {
    if (!objs.length) return [];
    var list = all(def);
    var rows = objs.map(function (o) { if (!o.id) o.id = newId(); return objToRow(def, o); });
    var sh = sheet(def);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, def.cols.length).setValues(rows);
    objs.forEach(function (o) { list.push(rowToObj(def, objToRow(def, o))); });
    return objs;
  }

  function indexOf(def, id) {
    var list = all(def);
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return i;
    return -1;
  }

  function get(def, id) {
    var i = indexOf(def, id);
    return i < 0 ? null : all(def)[i];
  }

  function update(def, id, patch) {
    var i = indexOf(def, id);
    if (i < 0) throw new Error('Registro não encontrado em ' + def.name + ': ' + id);
    var cur = all(def)[i];
    Object.keys(patch).forEach(function (k) { if (def.cols.indexOf(k) >= 0 && k !== 'id') cur[k] = patch[k]; });
    sheet(def).getRange(i + 2, 1, 1, def.cols.length).setValues([objToRow(def, cur)]);
    return cur;
  }

  function remove(def, id) {
    var i = indexOf(def, id);
    if (i < 0) return false;
    sheet(def).deleteRow(i + 2);
    all(def).splice(i, 1);
    return true;
  }

  function removeWhere(def, pred) {
    var list = all(def);
    for (var i = list.length - 1; i >= 0; i--) {
      if (pred(list[i])) { sheet(def).deleteRow(i + 2); list.splice(i, 1); }
    }
  }

  function where(def, pred) { return all(def).filter(pred); }

  function reset() { _ss = null; _cache = {}; }

  return { ss: ss, sheet: sheet, all: all, get: get, where: where, insert: insert, insertMany: insertMany,
           update: update, remove: remove, removeWhere: removeWhere, newId: newId, reset: reset };
})();
