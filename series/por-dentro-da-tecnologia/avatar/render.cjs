const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const ROOT = __dirname; const S = process.argv[2] || 2048; const out = process.argv[3] || 'avatar.png';
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
srv.listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: +S, height: +S } });
  pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 400)); });
  pg.on('pageerror', (e) => console.log('pageerror', e.message));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html?s=${S}`);
  await pg.waitForFunction(() => window.__ready, null, { timeout: 300000 });
  const d = await pg.evaluate(() => window.__png);
  fs.writeFileSync(path.join(ROOT, out), Buffer.from(d.split(',')[1], 'base64'));
  console.log('ok', out); await b.close(); srv.close();
});
