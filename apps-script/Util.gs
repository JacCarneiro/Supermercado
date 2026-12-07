/** Utilidades de texto/número compartilhadas. */
var Util = (function () {
  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  /** minúsculas, sem acento, sem pontuação, espaços colapsados */
  function norm(s) {
    return semAcento(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /** "1.234,56" -> 1234.56 ; "5.99" -> 5.99 */
  function toNum(s) {
    if (typeof s === 'number') return s;
    s = String(s === undefined || s === null ? '' : s).trim();
    if (!s) return 0;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }
  function bool(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1; }
  return { semAcento: semAcento, norm: norm, toNum: toNum, bool: bool };
})();
