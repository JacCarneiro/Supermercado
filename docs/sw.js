/* Service worker: guarda o "casco" do app para abrir offline e instalar.
   Dados (Apps Script) nunca são cacheados aqui — o app usa localStorage + fila offline.
   Ao publicar mudanças, aumente VERSION para os aparelhos atualizarem. */
const VERSION = 'v10';
const CACHE = `compras-${VERSION}`;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/api.js', 'js/config.js', 'js/install.js', 'js/store.js', 'js/theme.js', 'js/ui.js', 'js/util.js',
  'js/views/adicionar.js', 'js/views/config.js', 'js/views/cupom.js',
  'js/views/historico.js', 'js/views/inicio.js', 'js/views/lista.js', 'js/views/mercados.js', 'js/views/produtos.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // API e fontes externas: direto na rede
  e.respondWith(
    fetch(req).then((res) => { // rede primeiro (pega versão nova); cai para o cache offline
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
