/** Lista de compras: itens, marcação, finalização. */
var Listas = (function () {
  function abertaOuNova() {
    var abertas = SheetDB.where(SHEETS.LISTAS, function (l) { return l.status === STATUS_ABERTA; });
    if (abertas.length) return abertas[abertas.length - 1];
    var m = Mercados.ativo();
    return SheetDB.insert(SHEETS.LISTAS, {
      nome: 'Compra de ' + today_(), data: today_(), supermercado_id: m ? m.id : '', status: STATUS_ABERTA,
      total_estimado: 0, total_pago: '', criado_em: nowIso_(), finalizada_em: ''
    });
  }

  function itensDe(listaId) {
    return SheetDB.where(SHEETS.ITENS, function (i) { return i.lista_id === listaId; });
  }

  function totalEstimado_(listaId) {
    return round2_(itensDe(listaId).reduce(function (a, i) {
      return a + (Number(i.qtd) || 0) * (Number(i.preco_estimado) || 0);
    }, 0));
  }

  function recalcular_(listaId) {
    return SheetDB.update(SHEETS.LISTAS, listaId, { total_estimado: totalEstimado_(listaId) });
  }

  /** Lista + itens ordenados pela rota do supermercado (setor, depois nome). */
  function detalhe(listaId) {
    var lista = SheetDB.get(SHEETS.LISTAS, listaId);
    if (!lista) throw new Error('Lista não encontrada');
    var rota = Mercados.rotaDe(lista.supermercado_id);
    var itens = itensDe(listaId).map(function (i) {
      return { id: i.id, produto_id: i.produto_id, nome: i.nome, setor_id: i.setor_id, qtd: Number(i.qtd) || 0, unidade: i.unidade,
               preco_estimado: i.preco_estimado === '' ? null : Number(i.preco_estimado),
               preco_pago: i.preco_pago === '' ? null : Number(i.preco_pago), comprado: Util.bool(i.comprado) };
    });
    itens.sort(function (a, b) {
      var d = rota.indexOf(a.setor_id) - rota.indexOf(b.setor_id);
      return d !== 0 ? d : Util.norm(a.nome) < Util.norm(b.nome) ? -1 : 1;
    });
    return { lista: lista, itens: itens, rota: rota };
  }

  function atual() { return detalhe(abertaOuNova().id); }

  /** payload: { nome, qtd, unidade, setor_id?, lista_id? } */
  function adicionarItem(p) {
    var nome = String(p.nome || '').trim();
    if (!nome) throw new Error('Informe o produto');
    var lista = p.lista_id ? SheetDB.get(SHEETS.LISTAS, p.lista_id) : abertaOuNova();
    var existente = Catalogo.acharProduto(nome);
    var setorId = p.setor_id || Catalogo.setorDoProduto(existente);
    var unidade = p.unidade || (existente && existente.unidade_padrao) || 'un';
    var prod = Catalogo.obterOuCriarProduto(nome, setorId, unidade);
    if (!setorId) setorId = Catalogo.setorDoProduto(prod);
    // se o usuário escolheu outro setor para um produto existente, lembra a escolha
    if (existente && p.setor_id && Catalogo.setorDoProduto(existente) !== p.setor_id) {
      var cat = Catalogo.categoriaDoSetor(p.setor_id);
      if (cat) SheetDB.update(SHEETS.PRODUTOS, prod.id, { categoria_id: cat.id });
    }
    var item = SheetDB.insert(SHEETS.ITENS, {
      lista_id: lista.id, produto_id: prod.id, nome: prod.nome, setor_id: setorId, qtd: Util.toNum(p.qtd) || 1, unidade: unidade,
      preco_estimado: prod.preco_ref, preco_pago: '', comprado: false, atualizado_em: nowIso_()
    });
    recalcular_(lista.id);
    return detalhe(lista.id);
  }

  function atualizarItem(p) {
    var item = SheetDB.get(SHEETS.ITENS, p.id);
    if (!item) throw new Error('Item não encontrado');
    var patch = { atualizado_em: nowIso_() };
    ['qtd', 'unidade', 'setor_id'].forEach(function (k) { if (p[k] !== undefined) patch[k] = k === 'qtd' ? Util.toNum(p[k]) : p[k]; });
    SheetDB.update(SHEETS.ITENS, p.id, patch);
    recalcular_(item.lista_id);
    return detalhe(item.lista_id);
  }

  function marcar(p) {
    var item = SheetDB.get(SHEETS.ITENS, p.id);
    if (!item) return { ok: true, ignorado: true }; // item já removido: ignora (fila offline)
    SheetDB.update(SHEETS.ITENS, p.id, { comprado: !!p.comprado, atualizado_em: nowIso_() });
    return { ok: true };
  }

  function removerItem(p) {
    var item = SheetDB.get(SHEETS.ITENS, p.id);
    if (!item) return { ok: true };
    SheetDB.remove(SHEETS.ITENS, p.id);
    recalcular_(item.lista_id);
    return detalhe(item.lista_id);
  }

  function definirMercado(p) {
    SheetDB.update(SHEETS.LISTAS, p.lista_id, { supermercado_id: p.supermercado_id });
    return detalhe(p.lista_id);
  }

  /**
   * Fecha a lista: o que não foi comprado passa para uma lista nova.
   * Retorna { finalizada_id, atual }.
   */
  function finalizar(p) {
    var id = p.lista_id;
    var itens = itensDe(id);
    var naoComprados = itens.filter(function (i) { return !Util.bool(i.comprado); });
    var estimado = round2_(itens.filter(function (i) { return Util.bool(i.comprado); }).reduce(function (a, i) {
      return a + (Number(i.qtd) || 0) * (Number(i.preco_estimado) || 0);
    }, 0));
    var lista = SheetDB.get(SHEETS.LISTAS, id);
    SheetDB.update(SHEETS.LISTAS, id, { status: STATUS_FINALIZADA, finalizada_em: nowIso_(), data: today_(), total_estimado: estimado });
    // não comprados migram para a nova lista
    var nova = abertaOuNova();
    SheetDB.update(SHEETS.LISTAS, nova.id, { supermercado_id: lista.supermercado_id });
    naoComprados.forEach(function (i) {
      SheetDB.update(SHEETS.ITENS, i.id, { lista_id: nova.id });
    });
    recalcular_(nova.id);
    return { finalizada_id: id, atual: detalhe(nova.id) };
  }

  return { abertaOuNova: abertaOuNova, itensDe: itensDe, detalhe: detalhe, atual: atual, adicionarItem: adicionarItem,
           atualizarItem: atualizarItem, marcar: marcar, removerItem: removerItem, definirMercado: definirMercado,
           finalizar: finalizar, recalcular: recalcular_ };
})();
