/**
 * Importação de cupom fiscal (NFC-e): extrai as linhas (nome, qtd, preço), liga cada linha
 * a um item da lista e, ao confirmar, grava os preços pagos + histórico.
 *
 * Três entradas: link/QR Code da nota (url), texto colado (texto) e foto (foto, via IA).
 */
var Cupom = (function () {
  var UNIDADES_RUIDO = { un: 1, und: 1, kg: 1, g: 1, gr: 1, ml: 1, l: 1, lt: 1, pct: 1, cx: 1, pc: 1, c: 1 };

  // ---------- extração ----------

  /**
   * Parsers de HTML por layout de página da SEFAZ. Cada um devolve linhas ou [].
   * As páginas de consulta de NFC-e variam entre estados: para um novo layout,
   * acrescente um parser aqui (ou deixe a IA ler a página, se ANTHROPIC_API_KEY existir).
   */
  var PARSERS_HTML = [
    function layoutQtdeUnVlUnit(html) {
      var re = /<span class="txtTit[^"]*">([^<]+)<\/span>[\s\S]*?Qtde\.?:?\s*<\/strong>\s*([\d.,]+)[\s\S]*?UN:?\s*<\/strong>\s*([^<\s]*)[\s\S]*?Vl\.?\s*Unit\.?:?\s*<\/strong>\s*([\d.,]+)[\s\S]*?class="valor">\s*([\d.,]+)/gi;
      var out = [], m;
      while ((m = re.exec(html))) {
        out.push({ nome: decodeHtml_(m[1]).trim(), qtd: Util.toNum(m[2]), unidade: (m[3] || 'un').toLowerCase(),
                   preco_unit: Util.toNum(m[4]), total: Util.toNum(m[5]) });
      }
      return out;
    }
  ];

  function decodeHtml_(s) {
    return String(s).replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  }

  function htmlParaTexto_(html) {
    return decodeHtml_(String(html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(tr|div|p|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  }

  var LINHA_RUIDO = /total|troco|dinheiro|cart[aã]o|desconto|cnpj|cpf|subtotal|valor|pagar|tributos|nfc|consumidor|protocolo|chave/i;

  /** Texto colado: "ARROZ 5KG  1 UN x 29,90  29,90"  ou  "ARROZ 5KG 29,90" */
  function parseTexto(texto) {
    var linhas = [];
    String(texto || '').split(/\r?\n/).forEach(function (raw) {
      var l = raw.replace(/\s+/g, ' ').trim();
      if (!l || LINHA_RUIDO.test(l)) return;
      var m = l.match(/^(?:\d{1,3}\s+)?(?:\d{4,14}\s+)?(.+?)\s+([\d.,]+)\s*(UN|UND|KG|L|LT|PCT|CX|G|ML)?\s*[xX]\s*([\d.,]+)\s+([\d.,]+)$/i);
      if (m) {
        linhas.push({ nome: m[1].trim(), qtd: Util.toNum(m[2]), unidade: (m[3] || 'un').toLowerCase(), preco_unit: Util.toNum(m[4]), total: Util.toNum(m[5]) });
        return;
      }
      m = l.match(/^(?:\d{1,3}\s+)?(?:\d{4,14}\s+)?(.+?)\s+(\d+(?:\.\d{3})*,\d{2})$/);
      if (m) {
        var v = Util.toNum(m[2]);
        linhas.push({ nome: m[1].trim(), qtd: 1, unidade: 'un', preco_unit: v, total: v });
      }
    });
    return linhas;
  }

  function acharTotal_(texto) {
    var m = String(texto).match(/(?:valor a pagar|valor total|total r\$|total)[^0-9]{0,40}(\d+(?:\.\d{3})*,\d{2})/i);
    return m ? Util.toNum(m[1]) : 0;
  }

  function extrairDeHtml_(html) {
    for (var i = 0; i < PARSERS_HTML.length; i++) {
      var linhas = PARSERS_HTML[i](html);
      if (linhas.length) return { linhas: linhas, total: acharTotal_(htmlParaTexto_(html)) };
    }
    var texto = htmlParaTexto_(html);
    var l2 = parseTexto(texto);
    if (l2.length) return { linhas: l2, total: acharTotal_(texto) };
    if (prop_('ANTHROPIC_API_KEY', '')) return extrairComIA_({ texto: texto.slice(0, 14000) });
    throw new Error('Não consegui ler esta nota. Cole o texto do cupom ou configure ANTHROPIC_API_KEY para leitura por IA.');
  }

  function extrairDeUrl(url) {
    if (!/^https?:\/\//i.test(url)) throw new Error('Link inválido');
    var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ComprasApp/1.0)' } });
    if (resp.getResponseCode() >= 400) throw new Error('A página da nota respondeu ' + resp.getResponseCode());
    return extrairDeHtml_(resp.getContentText());
  }

  function extrairDeTexto(texto) {
    var linhas = parseTexto(texto);
    if (!linhas.length && prop_('ANTHROPIC_API_KEY', '')) return extrairComIA_({ texto: String(texto).slice(0, 14000) });
    if (!linhas.length) throw new Error('Nenhuma linha de item reconhecida no texto');
    return { linhas: linhas, total: acharTotal_(texto) };
  }

  /** IA (Claude): usada para foto do cupom e como reserva para páginas/textos não reconhecidos. */
  function extrairComIA_(entrada) {
    var key = prop_('ANTHROPIC_API_KEY', '');
    if (!key) throw new Error('Para ler foto do cupom, defina ANTHROPIC_API_KEY nas propriedades do script.');
    var instrucao = 'Extraia os itens deste cupom fiscal de supermercado brasileiro. Responda SOMENTE com JSON válido no formato ' +
      '{"itens":[{"nome":"","qtd":1,"unidade":"un","preco_unit":0,"total":0}],"total":0,"data":"yyyy-mm-dd"}. ' +
      'Use ponto decimal. "total" é o valor final pago. Não inclua linhas de desconto, troco ou formas de pagamento como itens.';
    var content = [];
    if (entrada.imagem) content.push({ type: 'image', source: { type: 'base64', media_type: entrada.mime || 'image/jpeg', data: entrada.imagem } });
    if (entrada.texto) content.push({ type: 'text', text: 'Conteúdo do cupom:\n' + entrada.texto });
    content.push({ type: 'text', text: instrucao });
    var resp = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({ model: prop_('CLAUDE_MODEL', 'claude-sonnet-5-5'), max_tokens: 4000, messages: [{ role: 'user', content: content }] })
    });
    var body = JSON.parse(resp.getContentText());
    if (resp.getResponseCode() >= 400) throw new Error('IA: ' + ((body.error && body.error.message) || resp.getResponseCode()));
    var txt = (body.content || []).map(function (c) { return c.text || ''; }).join('');
    var json = txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1);
    var data = JSON.parse(json);
    var linhas = (data.itens || []).map(function (i) {
      var qtd = Number(i.qtd) || 1, pu = Number(i.preco_unit) || 0, tot = Number(i.total) || round2_(qtd * pu);
      return { nome: String(i.nome || '').trim(), qtd: qtd, unidade: String(i.unidade || 'un').toLowerCase(), preco_unit: pu || round2_(tot / qtd), total: tot };
    }).filter(function (l) { return l.nome; });
    if (!linhas.length) throw new Error('A leitura não encontrou itens no cupom');
    return { linhas: linhas, total: Number(data.total) || 0, data: data.data || '' };
  }

  // ---------- ligação linha do cupom -> item da lista ----------

  function tokens_(s) {
    return Util.norm(s).split(' ').filter(function (t) { return t.length >= 2 && !/^\d/.test(t) && !UNIDADES_RUIDO[t]; });
  }

  function tokenCasa_(a, b) {
    return a === b || (a.length >= 2 && b.indexOf(a) === 0) || (b.length >= 4 && a.indexOf(b) === 0);
  }

  function score_(cupomNome, item, apelidos) {
    var nc = Util.norm(cupomNome);
    if (apelidos.indexOf(nc) >= 0) return 1;
    var tc = tokens_(cupomNome), ti = tokens_(item.nome);
    if (!tc.length || !ti.length) return 0;
    var ci = ti.filter(function (t) { return tc.some(function (c) { return tokenCasa_(c, t); }); }).length;
    var cc = tc.filter(function (c) { return ti.some(function (t) { return tokenCasa_(c, t); }); }).length;
    return (ci / ti.length + cc / tc.length) / 2;
  }

  function ligar(listaId, extraido) {
    var itens = Listas.itensDe(listaId);
    var apelidosPorProduto = {};
    itens.forEach(function (i) {
      var p = SheetDB.get(SHEETS.PRODUTOS, i.produto_id);
      apelidosPorProduto[i.id] = p && p.apelidos ? String(p.apelidos).split('|') : [];
    });
    var pares = [];
    extraido.linhas.forEach(function (l, li) {
      itens.forEach(function (it) {
        var s = score_(l.nome, it, apelidosPorProduto[it.id]);
        if (s >= 0.25) pares.push({ li: li, item: it, s: s });
      });
    });
    pares.sort(function (a, b) { return b.s - a.s; });
    var linhaUsada = {}, itemUsado = {}, ligacao = {};
    pares.forEach(function (p) {
      if (linhaUsada[p.li] || itemUsado[p.item.id]) return;
      linhaUsada[p.li] = true; itemUsado[p.item.id] = true; ligacao[p.li] = p;
    });
    var linhas = extraido.linhas.map(function (l, li) {
      var p = ligacao[li];
      return { nome: l.nome, qtd: l.qtd, unidade: l.unidade, preco_unit: l.preco_unit, total: l.total,
               item_id: p ? p.item.id : null, item_nome: p ? p.item.nome : null,
               est_unit: p && p.item.preco_estimado !== '' ? Number(p.item.preco_estimado) : null, item_qtd: p ? Number(p.item.qtd) : null,
               status: !p ? 'sem' : p.s >= 0.6 ? 'ok' : 'confirmar' };
    });
    var semLinha = itens.filter(function (i) { return !itemUsado[i.id]; }).map(function (i) {
      return { id: i.id, nome: i.nome, qtd: Number(i.qtd), unidade: i.unidade, comprado: Util.bool(i.comprado) };
    });
    var totalLinhas = round2_(extraido.linhas.reduce(function (a, l) { return a + (Number(l.total) || 0); }, 0));
    var lista = SheetDB.get(SHEETS.LISTAS, listaId);
    return { lista_id: listaId, estimado: lista ? Number(lista.total_estimado) || 0 : 0, linhas: linhas, itens_sem_linha: semLinha, total: extraido.total || totalLinhas, data: extraido.data || '' };
  }

  // ---------- confirmação ----------

  /** payload: { lista_id, linhas:[{item_id,nome,qtd,preco_unit,total}], total, data } */
  function confirmar(p) {
    var lista = SheetDB.get(SHEETS.LISTAS, p.lista_id);
    if (!lista) throw new Error('Lista não encontrada');
    var data = /^\d{4}-\d{2}-\d{2}$/.test(p.data || '') ? p.data : (lista.data || today_());
    SheetDB.removeWhere(SHEETS.HISTORICO, function (h) { return h.lista_id === lista.id; }); // reimportar substitui
    var hist = [], soma = 0;
    (p.linhas || []).forEach(function (l) {
      soma += Number(l.total) || 0;
      if (!l.item_id) return;
      var item = SheetDB.get(SHEETS.ITENS, l.item_id);
      if (!item) return;
      var pu = Number(l.preco_unit) || 0;
      SheetDB.update(SHEETS.ITENS, item.id, { preco_pago: pu, comprado: true, atualizado_em: nowIso_() });
      var prod = SheetDB.get(SHEETS.PRODUTOS, item.produto_id);
      if (prod) {
        var ap = prod.apelidos ? String(prod.apelidos).split('|') : [];
        var nc = Util.norm(l.nome);
        if (nc && ap.indexOf(nc) < 0 && nc !== Util.norm(prod.nome)) ap.push(nc);
        SheetDB.update(SHEETS.PRODUTOS, prod.id, { preco_ref: pu, apelidos: ap.join('|'), atualizado_em: nowIso_() });
      }
      hist.push({ lista_id: lista.id, produto_id: item.produto_id, nome: item.nome, supermercado_id: lista.supermercado_id,
                  data: data, qtd: Number(l.qtd) || Number(item.qtd), preco_unit: pu, total: round2_(Number(l.total) || pu * (Number(l.qtd) || 1)) });
    });
    SheetDB.insertMany(SHEETS.HISTORICO, hist);
    var pago = round2_(Number(p.total) || soma);
    SheetDB.update(SHEETS.LISTAS, lista.id, { total_pago: pago, data: data });
    return { ok: true, total_pago: pago, itens_gravados: hist.length };
  }

  return { extrairDeUrl: extrairDeUrl, extrairDeTexto: extrairDeTexto, extrairDeFoto: function (p) { return extrairComIA_({ imagem: p.imagem, mime: p.mime }); },
           ligar: ligar, confirmar: confirmar, parseTexto: parseTexto };
})();
