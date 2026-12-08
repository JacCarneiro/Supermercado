import { h, icon, norm, clear, fmtQtd } from '../util.js';
import { state, subscribe, setorNome, itemDoProduto, toggleProduto, mudarQtd, addProduto, updateProduto, removeProduto } from '../store.js';
import { sheet, toast, guarded, confirmar } from '../ui.js';

const fechados = new Set();
const UNIDADES = ['un', 'kg', 'g', 'L', 'pct', 'cx'];

/**
 * Folha de produto: cadastro (produto = null) ou edição/exclusão (produto existente).
 * Na edição, o setor/nome novos valem também para o item que já está na lista aberta.
 */
function formProduto(produto, nomeInicial, aoSalvar) {
  sheet((close) => {
    const editando = !!produto;
    const nome = h('input', { class: 'input', id: 'np', type: 'text', autocomplete: 'off', placeholder: 'Ex.: Açúcar demerara', value: editando ? produto.nome : (nomeInicial || ''), style: { borderColor: 'var(--green)' } });
    const outros = state.setores.find((x) => x.nome === 'Outros') || state.setores[0];
    let un = editando ? (produto.unidade_padrao || 'un') : 'un';
    let sid = editando ? (produto.setor_id || (outros && outros.id)) : (outros ? outros.id : null);
    let naLista = true;
    const un$ = h('div', { class: 'chips' }), s$ = h('div', { class: 'chips' }), l$ = h('div', { class: 'chips' });
    const chips = () => {
      clear(un$).append(...UNIDADES.map((u) => h('button', { class: 'chip', 'aria-pressed': String(u === un), onclick: () => { un = u; chips(); } }, u)));
      clear(s$).append(...state.setores.map((x) => h('button', { class: 'chip', 'aria-pressed': String(x.id === sid), onclick: () => { sid = x.id; chips(); } }, x.nome)));
      clear(l$);
      if (!editando) l$.append(h('button', { class: 'chip', 'aria-pressed': String(naLista), onclick: () => { naLista = !naLista; chips(); } }, naLista ? '✓ Já adicionar à lista de compras' : 'Só cadastrar (não adicionar à lista)'));
    };
    chips();
    const valida = () => {
      const n = nome.value.trim();
      if (!n) { nome.focus(); throw new Error('Informe o nome do produto'); }
      if (state.produtos.some((x) => norm(x.nome) === norm(n) && (!editando || x.id !== produto.id))) throw new Error(editando ? 'Já existe outro produto com esse nome' : 'Esse produto já está cadastrado');
      return n;
    };
    const ok = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => guarded(ok, async () => {
      const n = valida();
      if (editando) {
        await updateProduto({ id: produto.id, nome: n, unidade: un, setor_id: sid });
        close(); toast('✓ Produto atualizado');
      } else {
        const novo = await addProduto({ nome: n, unidade: un, setor_id: sid });
        close();
        if (naLista) toggleProduto(novo);
        toast(`✓ ${novo.nome} cadastrado${naLista ? ' e adicionado à lista' : ''}`);
      }
      aoSalvar();
    }) }, editando ? 'Salvar' : 'Cadastrar');
    const del = editando ? h('button', { class: 'btn btn-danger', style: { flex: 1 }, onclick: async () => {
      if (!await confirmar('Ele sai do catálogo e da lista de compras atual. O histórico de preços é mantido.', { titulo: `Excluir “${produto.nome}”?`, ok: 'Excluir', perigo: true })) return;
      guarded(del, async () => { await removeProduto(produto.id); close(); toast('Produto excluído'); aoSalvar(); });
    } }, 'Excluir') : h('button', { class: 'btn btn-outline', style: { flex: 1 }, onclick: close }, 'Cancelar');
    return [h('h2', null, editando ? 'Editar produto' : 'Novo produto'),
      h('div', { class: 'field' }, h('label', { for: 'np' }, 'Nome'), nome),
      h('div', null, h('div', { class: 'label' }, 'Unidade padrão'), un$),
      h('div', null, h('div', { class: 'label' }, 'Setor'), s$),
      l$,
      h('div', { class: 'row' }, del, ok)];
  });
}

/** Catálogo de produtos cadastrados: tocar adiciona (ou tira) da lista de compras. */
export function produtos() {
  let q = '';
  const sub$ = h('div', { class: 'sub' });
  const lista$ = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });
  const foot$ = h('div');

  const busca = h('input', { type: 'search', placeholder: 'Buscar produto', 'aria-label': 'Buscar produto', oninput: (e) => { q = e.target.value; draw(); } });
  const abrirNovo = (nome) => formProduto(null, nome, () => { q = ''; busca.value = ''; draw(); });
  const abrirEdicao = (p) => formProduto(p, '', () => draw());

  function draw() {
    const noLista = state.atual.itens.length;
    clear(sub$).append(`${noLista} ${noLista === 1 ? 'item' : 'itens'} na lista de compras`);

    clear(lista$);
    const rota = state.atual.rota || [];
    const grupos = new Map();
    state.produtos.filter((p) => !q || norm(p.nome).includes(norm(q))).forEach((p) => {
      const k = p.setor_id || 'outros';
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(p);
    });
    if (!grupos.size) lista$.append(h('div', { class: 'empty' }, q ? 'Nenhum produto encontrado.' : 'Nenhum produto cadastrado ainda.',
      h('div', { style: { marginTop: '12px' } }, h('button', { class: 'btn btn-primary', style: { margin: '0 auto' }, onclick: () => abrirNovo(q) }, q ? `Cadastrar “${q}”` : 'Novo produto'))));
    const ordem = [...grupos.keys()].sort((a, b) => (rota.indexOf(a) < 0 ? 99 : rota.indexOf(a)) - (rota.indexOf(b) < 0 ? 99 : rota.indexOf(b)));
    ordem.forEach((sid) => {
      const arr = grupos.get(sid).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const aberto = q || !fechados.has(sid);
      const sel = arr.filter((p) => itemDoProduto(p.id)).length;
      lista$.append(h('button', { class: 'sec-title btn-like', 'aria-expanded': String(!!aberto), onclick: () => { fechados.has(sid) ? fechados.delete(sid) : fechados.add(sid); draw(); } },
        h('h2', null, sid === 'outros' ? 'Outros' : setorNome(sid)),
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, `${sel} de ${arr.length}`,
          h('span', { style: { transform: aberto ? 'rotate(180deg)' : 'none' } }, icon('chevron', 18, 2.5)))));
      if (!aberto) return;
      arr.forEach((p) => {
        const it = itemDoProduto(p.id);
        // tudo na mesma linha: [caixa] nome  [− qtd +]  [lápis]
        lista$.append(h('div', { class: 'pick-card' + (it ? ' on' : '') },
          h('button', { class: 'pick-row', 'aria-pressed': String(!!it), onclick: async () => {
            if (it && it.comprado && !await confirmar(`${p.nome} já está marcado como comprado.`, { titulo: 'Tirar da lista?', ok: 'Tirar', perigo: true })) return;
            toggleProduto(p); } },
            h('span', { class: 'box' }, it ? icon('check', 22, 3.5) : null),
            h('span', { class: 'nm' }, p.nome),
            it ? null : h('span', { class: 'un' }, p.unidade_padrao || 'un')),
          it ? h('div', { class: 'pick-qty' },
            h('button', { 'aria-label': `Diminuir ${p.nome}`, onclick: () => mudarQtd(it, -1) }, '−'),
            h('span', { class: 'v' }, fmtQtd(it.qtd, it.unidade)),
            h('button', { class: 'plus', 'aria-label': `Aumentar ${p.nome}`, onclick: () => mudarQtd(it, 1) }, '+')) : null,
          h('button', { class: 'icon-btn pick-edit', 'aria-label': `Editar ${p.nome}`, onclick: () => abrirEdicao(p) }, icon('edit', 22))));
      });
    });

    clear(foot$);
    if (noLista) foot$.append(h('div', { class: 'footbar' }, h('a', { class: 'btn btn-primary', href: '#/lista', style: { width: '100%', minHeight: '56px', borderRadius: '16px', fontSize: '17px' } },
      `Ver lista de compras (${noLista})`, icon('arrow', 20, 2.5))));
  }

  const root = h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    h('div', { class: 'view', style: { gap: '12px' } },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('h1', { class: 'title' }, 'Produtos'), sub$),
        h('button', { class: 'btn btn-primary', style: { minHeight: '48px', borderRadius: '24px', padding: '0 16px', fontSize: '15px', whiteSpace: 'nowrap' }, onclick: () => abrirNovo(q) }, icon('plus', 20, 2.5), 'Novo produto')),
      h('div', { class: 'sub', style: { marginTop: '-6px' } }, 'Toque no que precisa comprar: ele vai direto para a lista.'),
      h('label', { class: 'search' }, icon('search', 20), busca),
      lista$),
    foot$);
  draw();
  const unsub = subscribe(() => { if (!root.isConnected) { unsub(); return; } draw(); }); // mudanças de estado redesenham só a lista
  return root;
}
