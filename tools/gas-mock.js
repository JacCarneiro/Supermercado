/**
 * Simulador mínimo do ambiente Apps Script (SpreadsheetApp em memória etc.).
 * Permite rodar os arquivos .gs reais no Node: testes automáticos e servidor de desenvolvimento.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function createGas({ dir = path.join(__dirname, '..', 'apps-script'), props = {}, fetchImpl } = {}) {
  const store = { ...props };
  const book = { sheets: [] };

  class Range {
    constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr: nr || 1, nc: nc || 1 }); }
    getValues() {
      const out = [];
      for (let i = 0; i < this.nr; i++) {
        const row = [];
        for (let j = 0; j < this.nc; j++) { const v = (this.sh.data[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : v); }
        out.push(row);
      }
      return out;
    }
    setValues(vals) { vals.forEach((row, i) => row.forEach((v, j) => this._set(this.r - 1 + i, this.c - 1 + j, v))); return this; }
    setValue(v) { this._set(this.r - 1, this.c - 1, v); return this; }
    _set(i, j, v) { while (this.sh.data.length <= i) this.sh.data.push([]); this.sh.data[i][j] = v; }
    setFontWeight() { return this; }
    setBackground() { return this; }
  }
  class Sheet {
    constructor(name) { this.name = name; this.data = []; }
    getLastRow() { let n = this.data.length; while (n > 0 && this.data[n - 1].every((v) => v === '' || v === undefined)) n--; return n; }
    getLastColumn() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
    getRange(r, c, nr, nc) { return new Range(this, r, c, nr, nc); }
    deleteRow(i) { this.data.splice(i - 1, 1); }
    setFrozenRows() {}
  }
  const ss = {
    getId: () => 'mock', getUrl: () => 'mock://sheet',
    getSheetByName: (n) => book.sheets.find((s) => s.name === n) || null,
    insertSheet: (n) => { const s = new Sheet(n); book.sheets.push(s); return s; },
    getSheets: () => book.sheets,
    deleteSheet: (s) => { book.sheets = book.sheets.filter((x) => x !== s); },
  };
  const pad = (n) => String(n).padStart(2, '0');
  const sandbox = {
    console, Date, JSON, Math, String, Number, Object, Array, RegExp, Error, parseFloat, isNaN,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, create: () => ss },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in store ? store[k] : null), setProperty: (k, v) => { store[k] = v; } }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, tz, f) => f.startsWith('yyyy-MM-dd\'T')
        ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
        : f === 'yyyy-MM' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    },
    Session: { getScriptTimeZone: () => 'America/Sao_Paulo' },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; }, getContent: () => t }) },
    Logger: { log: (m) => console.log('[gas]', m) },
    UrlFetchApp: { fetch: (...a) => { if (!fetchImpl) throw new Error('UrlFetchApp indisponível no mock'); return fetchImpl(...a); } },
  };
  vm.createContext(sandbox);
  ['Config', 'Util', 'SheetDB', 'Setup', 'Catalogo', 'Mercados', 'Listas', 'Cupom', 'Historico', 'Api'].forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(dir, f + '.gs'), 'utf8'), sandbox, { filename: f + '.gs' });
  });
  return {
    sandbox, store, book,
    setup: () => vm.runInContext('setup()', sandbox),
    call(action, payload = {}, token) {
      const out = vm.runInContext('doPost', sandbox)({ postData: { contents: JSON.stringify({ action, payload, token: token === undefined ? store.API_TOKEN : token }) } });
      return JSON.parse(out.text);
    },
  };
}
module.exports = { createGas };
