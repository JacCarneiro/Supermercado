/** Setores, categorias e produtos (catálogo que alimenta o autocompletar). */
var Catalogo = (function () {
  function setores() {
    return SheetDB.all(SHEETS.SETORES).slice().sort(function (a, b) { return a.ordem_padrao - b.ordem_padrao; });
  }

  function categoriaDoSetor(setorId) {
    var c = SheetDB.where(SHEETS.CATEGORIAS, function (x) { return x.setor_id === setorId; })[0];
    return c || null;
  }

  function setorDoProduto(prod) {
    if (!prod) return null;
    var cat = SheetDB.get(SHEETS.CATEGORIAS, prod.categoria_id);
    return cat ? cat.setor_id : null;
  }

  function produtos() {
    return SheetDB.all(SHEETS.PRODUTOS).map(function (p) {
      return { id: p.id, nome: p.nome, setor_id: setorDoProduto(p), unidade_padrao: p.unidade_padrao, preco_ref: p.preco_ref === '' ? null : Number(p.preco_ref) };
    });
  }

  function acharProduto(nome) {
    var n = Util.norm(nome);
    var lista = SheetDB.all(SHEETS.PRODUTOS);
    for (var i = 0; i < lista.length; i++) if (Util.norm(lista[i].nome) === n) return lista[i];
    return null;
  }

  /** Acha o produto pelo nome ou cria um novo, já com categoria/unidade escolhidas. */
  function obterOuCriarProduto(nome, setorId, unidade) {
    var p = acharProduto(nome);
    if (p) return p;
    var cat = categoriaDoSetor(setorId) || categoriaDoSetor(setoresOutros_());
    return SheetDB.insert(SHEETS.PRODUTOS, {
      nome: String(nome).trim(), categoria_id: cat ? cat.id : '', unidade_padrao: unidade || 'un',
      preco_ref: '', apelidos: '', atualizado_em: nowIso_()
    });
  }

  function setoresOutros_() {
    var o = SheetDB.where(SHEETS.SETORES, function (s) { return s.nome === 'Outros'; })[0];
    return o ? o.id : null;
  }

  /** Cadastra um produto no catálogo (sem colocá-lo em nenhuma lista). payload: { nome, unidade?, setor_id? } */
  function criarProduto(p) {
    var nome = String(p.nome || '').trim();
    if (!nome) throw new Error('Informe o nome do produto');
    if (acharProduto(nome)) throw new Error('Esse produto já está cadastrado');
    nome = nome.charAt(0).toUpperCase() + nome.slice(1);
    var prod = obterOuCriarProduto(nome, p.setor_id, p.unidade || 'un');
    return { produto: produtos().filter(function (x) { return x.id === prod.id; })[0], produtos: produtos() };
  }

  return { criarProduto: criarProduto, setores: setores, produtos: produtos, acharProduto: acharProduto, setorDoProduto: setorDoProduto,
           obterOuCriarProduto: obterOuCriarProduto, categoriaDoSetor: categoriaDoSetor };
})();
