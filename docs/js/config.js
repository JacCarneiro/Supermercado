// Valores padrão (opcional). O normal é informar URL e token na tela "Conexão" do app,
// que guarda no aparelho (localStorage) — assim nada sensível fica no repositório público.
export const DEFAULTS = { apiUrl: '', token: '' };

const KEY = 'sm_config_v1';

export function getConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { apiUrl: saved.apiUrl || DEFAULTS.apiUrl, token: saved.token || DEFAULTS.token };
  } catch { return { ...DEFAULTS }; }
}
export function saveConfig(c) { localStorage.setItem(KEY, JSON.stringify({ apiUrl: c.apiUrl.trim(), token: c.token.trim() })); }
export function clearConfig() { localStorage.removeItem(KEY); }
export function isConfigured() { const c = getConfig(); return !!(c.apiUrl && c.token); }
