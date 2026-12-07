/** Supermercados e a ordem dos setores de cada um (aba Rotas). */
var Mercados = (function () {
  /** IDs de setor na ordem de caminhada do mercado; setores sem rota vão ao fim. */
  function rotaDe(supId) {
    var rotas = SheetDB.where(SHEETS.ROTAS, function (r) { return r.supermercado_id === supId; })
      .sort(function (a, b) { return a.ordem - b.ordem; })
      .map(function (r) { return r.setor_id; });
    Catalogo.setores().forEach(function (s) { if (rotas.indexOf(s.id) < 0) rotas.push(s.id); });
    return rotas;
  }

  function listar() {
    return SheetDB.all(SHEETS.SUPERMERCADOS).map(function (m) {
      return { id: m.id, nome: m.nome, ativo: Util.bool(m.ativo), rota: rotaDe(m.id), criado_em: m.criado_em };
    });
  }

  function ativo() {
    var l = SheetDB.all(SHEETS.SUPERMERCADOS);
    for (var i = 0; i < l.length; i++) if (Util.bool(l[i].ativo)) return l[i];
    return l[0] || null;
  }

  function ativar(p) {
    if (!SheetDB.get(SHEETS.SUPERMERCADOS, p.id)) throw new Error('Supermercado não encontrado');
    SheetDB.all(SHEETS.SUPERMERCADOS).forEach(function (m) {
      var on = m.id === p.id;
      if (Util.bool(m.ativo) !== on) SheetDB.update(SHEETS.SUPERMERCADOS, m.id, { ativo: on });
    });
    var lista = Listas.abertaOuNova();
    SheetDB.update(SHEETS.LISTAS, lista.id, { supermercado_id: p.id });
    return listar();
  }

  function adicionar(p) {
    var nome = String(p.nome || '').trim();
    if (!nome) throw new Error('Informe o nome do supermercado');
    var m = SheetDB.insert(SHEETS.SUPERMERCADOS, { nome: nome, ativo: false, criado_em: nowIso_() });
    var base = p.copiar_de && SheetDB.get(SHEETS.SUPERMERCADOS, p.copiar_de) ? rotaDe(p.copiar_de)
      : Catalogo.setores().map(function (s) { return s.id; });
    gravarRota_(m.id, base);
    return listar();
  }

  function renomear(p) {
    SheetDB.update(SHEETS.SUPERMERCADOS, p.id, { nome: String(p.nome).trim() });
    return listar();
  }

  function remover(p) {
    if (SheetDB.all(SHEETS.SUPERMERCADOS).length <= 1) throw new Error('Mantenha ao menos um supermercado');
    var eraAtivo = Util.bool((SheetDB.get(SHEETS.SUPERMERCADOS, p.id) || {}).ativo);
    SheetDB.remove(SHEETS.SUPERMERCADOS, p.id);
    SheetDB.removeWhere(SHEETS.ROTAS, function (r) { return r.supermercado_id === p.id; });
    if (eraAtivo) ativar({ id: SheetDB.all(SHEETS.SUPERMERCADOS)[0].id });
    return listar();
  }

  function gravarRota_(supId, setorIds) {
    SheetDB.removeWhere(SHEETS.ROTAS, function (r) { return r.supermercado_id === supId; });
    SheetDB.insertMany(SHEETS.ROTAS, setorIds.map(function (sid, i) {
      return { supermercado_id: supId, setor_id: sid, ordem: i + 1 };
    }));
  }

  /** payload: { supermercado_id, setores: [setor_id,...] } */
  function definirRota(p) {
    gravarRota_(p.supermercado_id, p.setores);
    return listar();
  }

  return { rotaDe: rotaDe, listar: listar, ativo: ativo, ativar: ativar, adicionar: adicionar,
           renomear: renomear, remover: remover, definirRota: definirRota };
})();
