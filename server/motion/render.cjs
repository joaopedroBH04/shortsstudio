// Renderiza cenas do palco Motion Design quadro a quadro (Playwright headless) direto num MP4 por cena (ffmpeg).
// uso: node render.cjs <job.json>
// job: { playwright, palco, dados, fps, paginas, cenas: [{ k, saida }], soEventos }
// Saída no stdout, uma linha JSON por evento: {eventos:[...]}, {k, n, de}, {feito:k}, {erro}
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const diz = (o) => process.stdout.write(JSON.stringify(o) + '\n');
let chromium;
try { ({ chromium } = require(job.playwright)); } catch (e) { diz({ erro: 'Playwright não encontrado: ' + e.message }); process.exit(2); }

const { W, H } = job.dados;
const FPS = job.fps || 30;

async function abrir(br) {
  const p = await br.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => diz({ aviso: 'erro na página: ' + e.message }));
  await p.goto(job.palco);
  const r = await p.evaluate((d) => window.montar(d), job.dados);
  return { p, r };
}

function codificador(saida) {
  const tmp = saida + '.tmp.mp4';
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS), '-movflags', '+faststart', tmp], { windowsHide: true });
  let erro = '';
  ff.stderr.on('data', (d) => { erro += d; });
  const fim = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? (fs.renameSync(tmp, saida), res()) : rej(new Error('ffmpeg: ' + erro.slice(-300))))));
  const escrever = (buf) => new Promise((res) => { if (ff.stdin.write(buf)) res(); else ff.stdin.once('drain', res); });
  return { escrever, fechar: () => { ff.stdin.end(); return fim; }, matar: () => ff.kill() };
}

(async () => {
  const br = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files', '--disable-web-security'] });
  try {
    const primeira = await abrir(br);
    diz({ eventos: primeira.r.eventos });
    if (job.soEventos || !job.cenas.length) return;
    const fila = job.cenas.slice();
    const n = Math.max(1, Math.min(job.paginas || 3, fila.length));
    const paginas = [primeira.p];
    for (let i = 1; i < n; i++) paginas.push((await abrir(br)).p);
    await Promise.all(paginas.map(async (p) => {
      for (;;) {
        const item = fila.shift(); if (!item) return;
        const c = job.dados.cenas[item.k];
        const quadros = Math.round(c.dur * FPS);
        const enc = codificador(item.saida);
        try {
          for (let q = 0; q < quadros; q++) {
            await p.evaluate((t) => window.render(t), c.ini + q / FPS);
            const buf = await p.screenshot({ type: 'jpeg', quality: 92 });
            await enc.escrever(buf);
            if (q % 6 === 0 || q === quadros - 1) diz({ k: item.k, n: q + 1, de: quadros });
          }
          await enc.fechar();
          diz({ feito: item.k });
        } catch (e) { enc.matar(); throw e; }
      }
    }));
  } catch (e) {
    diz({ erro: e.message });
    process.exitCode = 1;
  } finally {
    await br.close();
  }
})();
