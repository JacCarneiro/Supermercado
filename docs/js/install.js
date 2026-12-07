/** Instalação na tela inicial (PWA): Android/Chrome via beforeinstallprompt; iOS por instrução. */
let deferred = null;
const subs = new Set();
export const onInstallChange = (f) => subs.add(f);

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function installState() {
  if (standalone()) return { mode: 'none' };
  if (deferred) return { mode: 'prompt' };
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return { mode: 'ios' };
  return { mode: 'none' };
}
export async function promptInstall() {
  if (!deferred) return;
  deferred.prompt();
  await deferred.userChoice;
  deferred = null; subs.forEach((f) => f());
}
