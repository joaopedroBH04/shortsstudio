// Renderiza quadro a quadro com o Playwright (headless) usando o relógio determinístico da página.
// Uso: node render.js --out frames [--start 0 --end 1102] [--frames 0,10,20] [--scale 1] [--workers 2]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = __dirname;
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const FPS = 30;
const tempos = JSON.parse(fs.readFileSync(path.join(ROOT, 'tempos.json'), 'utf8'));
const TOTAL = Math.round(tempos.duracao * FPS); // 1102 quadros (0..1101)
const out = path.resolve(ROOT, arg('out', 'frames'));
const scale = parseFloat(arg('scale', '1'));
const workers = parseInt(arg('workers', '1'), 10);
let list;
if (arg('frames')) list = arg('frames').split(',').map(Number);
else { const s = parseInt(arg('start', '0'), 10), e = parseInt(arg('end', String(TOTAL)), 10); list = []; for (let i = s; i < e; i++) list.push(i); }
fs.mkdirSync(out, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

async function worker(port, frames, id) {
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync'] });
  const page = await browser.newPage({ viewport: { width: Math.round(1080 * scale), height: Math.round(1920 * scale) } });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[w${id} ${m.type()}]`, m.text().slice(0, 300)); });
  page.on('pageerror', e => console.log(`[w${id} pageerror]`, e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html?scale=${scale}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
  const t0 = Date.now();
  for (let k = 0; k < frames.length; k++) {
    const i = frames[k];
    const data = await page.evaluate(i => window.renderFrame(i), i);
    fs.writeFileSync(path.join(out, `f_${String(i).padStart(5, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    if (k % 25 === 0 || k === frames.length - 1) {
      const el = (Date.now() - t0) / 1000;
      console.log(`[w${id}] ${k + 1}/${frames.length} (quadro ${i}) ${(el / (k + 1)).toFixed(2)} s/quadro`);
    }
  }
  await browser.close();
}

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const chunks = [];
  const n = Math.min(workers, list.length);
  const size = Math.ceil(list.length / n);
  for (let w = 0; w < n; w++) chunks.push(list.slice(w * size, (w + 1) * size));
  try { await Promise.all(chunks.map((c, w) => worker(port, c, w))); }
  catch (e) { console.error(e); process.exitCode = 1; }
  server.close();
});
