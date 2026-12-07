/**
 * Servidor local para desenvolver sem Google: serve docs/ e simula a API do Apps Script em /api
 * (planilha em memória). Uso: node tools/dev-server.js  ->  http://localhost:8080
 * Na tela "Conexão" use URL http://localhost:8080/api e o token DEV.
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { createGas } = require('./gas-mock');

const gas = createGas({ props: { API_TOKEN: 'DEV' } });
gas.setup();
const root = path.join(__dirname, '..', 'docs');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };

function start(port = 8080) {
  const srv = http.createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (req.url.startsWith('/api')) {
      if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const out = req.method === 'POST' ? vmPost(body) : '{"ok":true}';
        res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); res.end(out);
      });
      return;
    }
    let f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}
function vmPost(body) {
  return gas.sandbox.doPost({ postData: { contents: body } }).text;
}
module.exports = { start, gas };
if (require.main === module) start(Number(process.env.PORT) || 8080).then(() => console.log('http://localhost:8080  (API: /api, token: DEV)'));
