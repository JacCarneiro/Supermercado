/** Histórico de compras, variação de preços e resumo do dashboard. */
var Historico = (function () {
  function nomeMercado_(id) {
    var m = SheetDB.get(SHEETS.SUPERMERCADOS, id);
    return m ? m.nome : '—';
  }

  function pctDelta_(de, para) { return de ? round2_((para / de - 1) * 100) : 0; }

  function compras() {
    return SheetDB.where(SHEETS.LISTAS, function (l) { return l.status === STATUS_FINALIZADA; })
      .sort(function (a, b) { return String(b.finalizada_em) < String(a.finalizada_em) ? -1 : 1; })
      .map(function (l) {
        var itens = Listas.itensDe(l.id).length;
        var pago = l.total_pago === '' ? null : Number(l.total_pago);
        var est = Number(l.total_estimado) || 0;
        return { id: l.id, data: l.data, supermercado: nomeMercado_(l.supermercado_id), itens: itens,
                 estimado: est, pago: pago, delta_pct: pago !== null && est ? pctDelta_(est, pago) : null };
      });
  }

  function precos() {
    var porProduto = {};
    SheetDB.all(SHEETS.HISTORICO).forEach(function (h) {
      if (!h.produto_id || !Number(h.preco_unit)) return;
      (porProduto[h.produto_id] = porProduto[h.produto_id] || []).push(h);
    });
    var out = Object.keys(porProduto).map(function (pid) {
      var rows = porProduto[pid].sort(function (a, b) { return String(a.data) < String(b.data) ? -1 : String(a.data) > String(b.data) ? 1 : 0; });
      var serie = rows.slice(-6).map(function (r) { return { data: r.data, preco: Number(r.preco_unit), mercado: nomeMercado_(r.supermercado_id) }; });
      var melhor = serie.reduce(function (m, s) { return !m || s.preco < m.preco ? s : m; }, null);
      return { produto_id: pid, nome: rows[0].nome, serie: serie, de: serie[0].preco, para: serie[serie.length - 1].preco,
               delta_pct: pctDelta_(serie[0].preco, serie[serie.length - 1].preco), melhor: melhor };
    });
    out.sort(function (a, b) { return b.serie.length - a.serie.length || (a.nome < b.nome ? -1 : 1); });
    return out;
  }

  var MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  function dashboard() {
    var tz = Session.getScriptTimeZone();
    var hoje = new Date();
    var chave = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); };
    var listas = SheetDB.where(SHEETS.LISTAS, function (l) { return l.status === STATUS_FINALIZADA && l.total_pago !== ''; });
    var mesAtual = chave(hoje);
    var doMes = listas.filter(function (l) { return String(l.data).slice(0, 7) === mesAtual; });
    var gasto = round2_(doMes.reduce(function (a, l) { return a + Number(l.total_pago); }, 0));
    var economia = round2_(doMes.reduce(function (a, l) { return a + ((Number(l.total_estimado) || 0) - Number(l.total_pago)); }, 0));
    var meses = [];
    for (var i = 5; i >= 0; i--) {
      var d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      var k = chave(d);
      meses.push({ mes: MESES[d.getMonth()], valor: round2_(listas.filter(function (l) { return String(l.data).slice(0, 7) === k; })
        .reduce(function (a, l) { return a + Number(l.total_pago); }, 0)) });
    }
    return { gasto_mes: gasto, compras_mes: doMes.length, media: doMes.length ? round2_(gasto / doMes.length) : 0,
             economia: economia, meses: meses };
  }

  return { compras: compras, precos: precos, dashboard: dashboard };
})();
