import { h, icon, clear } from '../util.js';
import { getConfig, saveConfig, clearConfig } from '../config.js';
import { call } from '../api.js';
import { load, state, addSetor, renameSetor, moveSetor, removeSetor } from '../store.js';
import { backBar, toast, guarded, sheet, confirmar } from '../ui.js';

export function config(primeiraVez) {
  const c = getConfig();
  const url = h('input', { class: 'input', id: 'u', type: 'url', value: c.apiUrl, placeholder: 'https://script.google.com/macros/s/…/exec', autocapitalize: 'off' });
  const tok = h('input', { class: 'input', id: 't', type: 'password', value: c.token, placeholder: 'Token mostrado ao rodar setup()', autocapitalize: 'off' });
  const ok = h('button', { class: 'btn btn-primary', style: { width: '100%' }, onclick: () => guarded(ok, async () => {
    saveConfig({ apiUrl: url.value, token: tok.value });
    await call('ping');
    toast('Conectado!'); await load(); location.hash = '#/inicio'; }) }, 'Salvar e conectar');
  return h('div', { style: { display: 'flex', flexDirection: 'column', height: '100%' } },
    primeiraVez ? null : backBar('Configurações', '#/inicio'),
    h('div', { class: 'view', style: { paddingTop: primeiraVez ? undefined : '8px' } },
      primeiraVez || !state.ready ? null : categorias(),
      primeiraVez ? null : h('h2', { style: { margin: '16px 0 0' } }, 'Conexão'),
      primeiraVez ? h('div', null, h('h1', { class: 'title' }, 'Compras de Supermercado'), h('div', { class: 'sub' }, 'Conecte o app à sua planilha para começar.')) : null,
      h('div', { class: 'card', style: { fontSize: '14px', lineHeight: 1.5, color: 'var(--muted)' } },
        '1) No Apps Script, rode ', h('b', null, 'setup()'), ' e copie o token do log.', h('br'),
        '2) Implante como Web App e copie a URL terminada em ', h('b', null, '/exec'), '.', h('br'), '3) Cole os dois abaixo. Ficam salvos só neste aparelho.'),
      h('div', { class: 'field' }, h('label', { for: 'u' }, 'URL do Web App'), url),
      h('div', { class: 'field' }, h('label', { for: 't' }, 'Token'), tok), ok,
      primeiraVez ? null : h('button', { class: 'btn btn-danger', onclick: async () => { if (await confirmar('Você vai precisar colar a URL e o token de novo.', { titulo: 'Desconectar este aparelho?', ok: 'Desconectar', perigo: true })) { clearConfig(); location.hash = '#/config'; location.reload(); } } }, 'Desconectar')));
}

// ---- Cadastro de categorias (os setores do mercado) ----
function categorias() {
  const lista$ = h('div', { class: 'cat-list' });
  const draw = () => {
    const nProd = (id) => state.produtos.filter((p) => p.setor_id === id).length;
    clear(lista$).append(...state.setores.map((s, i) => h('div', { class: 'cat-row' },
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, s.nome), h('div', { class: 'sub' }, `${nProd(s.id)} produto${nProd(s.id) === 1 ? '' : 's'}`)),
      h('button', { class: 'icon-btn', 'aria-label': `Subir ${s.nome}`, disabled: i === 0, onclick: () => mover(s, -1) }, icon('up', 20, 2.5)),
      h('button', { class: 'icon-btn', 'aria-label': `Descer ${s.nome}`, disabled: i === state.setores.length - 1, onclick: () => mover(s, 1) }, icon('down', 20, 2.5)),
      h('button', { class: 'icon-btn', 'aria-label': `Editar ${s.nome}`, onclick: () => form(s) }, icon('edit', 22)))));
  };
  const mover = async (s, dir) => { try { await moveSetor(s.id, dir); draw(); } catch (e) { toast(e.message, true); } };
  const form = (setor) => sheet((close) => {
    const nome = h('input', { class: 'input', id: 'nc', type: 'text', autocomplete: 'off', placeholder: 'Ex.: Pet shop', value: setor ? setor.nome : '', style: { borderColor: 'var(--green)' } });
    const ok = h('button', { class: 'btn btn-primary', style: { flex: 1.4 }, onclick: () => guarded(ok, async () => {
      const n = nome.value.trim();
      if (!n) { nome.focus(); throw new Error('Informe o nome da categoria'); }
      if (setor) await renameSetor(setor.id, n); else await addSetor(n);
      close(); draw(); toast(setor ? '✓ Categoria atualizada' : '✓ Categoria criada');
    }) }, setor ? 'Salvar' : 'Criar');
    const protegida = setor && setor.nome === 'Outros';
    const del = setor && !protegida ? h('button', { class: 'btn btn-danger', style: { flex: 1 }, onclick: async () => {
      const n = state.produtos.filter((p) => p.setor_id === setor.id).length;
      if (!await confirmar(n ? `Os ${n} produto(s) dela vão para “Outros”.` : 'Essa categoria está vazia.', { titulo: `Excluir “${setor.nome}”?`, ok: 'Excluir', perigo: true })) return;
      guarded(del, async () => { await removeSetor(setor.id); close(); draw(); toast('Categoria excluída'); });
    } }, 'Excluir') : h('button', { class: 'btn btn-outline', style: { flex: 1 }, onclick: close }, 'Cancelar');
    return [h('h2', null, setor ? 'Editar categoria' : 'Nova categoria'),
      h('div', { class: 'field' }, h('label', { for: 'nc' }, 'Nome'), nome),
      protegida ? h('div', { class: 'sub' }, 'A categoria “Outros” recebe os produtos sem categoria e não pode ser excluída.') : null,
      h('div', { class: 'row' }, del, ok)];
  });
  draw();
  return h('div', null,
    h('div', { class: 'row' }, h('h2', { class: 'grow', style: { margin: 0 } }, 'Categorias'),
      h('button', { class: 'btn btn-primary', style: { minHeight: '44px', padding: '0 16px', borderRadius: '12px', fontSize: '15px' }, onclick: () => form(null) }, icon('plus', 20, 3), ' Nova')),
    h('div', { class: 'sub', style: { margin: '4px 0 8px' } }, 'Use as setas para definir a ordem padrão. Cada mercado pode ter a própria ordem em Mercados.'),
    lista$);
}
