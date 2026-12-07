// Gera os PNGs do PWA a partir de docs/icons/icon.svg (usa o Chromium do Playwright).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'docs', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const shot = async (file, size, html) => { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<body style="margin:0">${html}</body>`); await p.screenshot({ path: path.join(dir, file), omitBackground: true }); };
  const img = (s, pad = 0) => `<div style="width:${s}px;height:${s}px;background:#15803d;display:flex;align-items:center;justify-content:center"><div style="width:${s - pad * 2}px;height:${s - pad * 2}px">${svg.replace('<svg ', `<svg width="100%" height="100%" `)}</div></div>`;
  await shot('icon-192.png', 192, `<div style="width:192px;height:192px">${svg.replace('<svg ', '<svg width="192" height="192" ')}</div>`);
  await shot('icon-512.png', 512, `<div style="width:512px;height:512px">${svg.replace('<svg ', '<svg width="512" height="512" ')}</div>`);
  await shot('apple-touch-icon.png', 180, img(180)); // iOS arredonda sozinho: fundo cheio
  await shot('icon-maskable-512.png', 512, img(512, 64)); // zona segura para máscaras
  await b.close();
})();
