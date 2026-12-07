/** Modo claro/escuro: segue o aparelho até o usuário escolher; a escolha fica salva no aparelho. */
const KEY = 'sm_theme';
const COR = { light: '#15803d', dark: '#0e1812' };

export function getTheme() {
  return localStorage.getItem(KEY) || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
export function applyTheme(t = getTheme()) {
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', COR[t]);
}
export function toggleTheme() {
  const n = getTheme() === 'dark' ? 'light' : 'dark';
  localStorage.setItem(KEY, n);
  applyTheme(n);
  return n;
}
