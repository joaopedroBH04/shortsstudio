// Exportação em um Worker: não sofre a lentidão que o navegador impõe a abas em segundo plano
// e deixa a tela livre. Usa o mesmo compositor da prévia.
import { desenhar } from './compositor.js';

const FONTES = [['Luckiest Guy', 'luckiestguy', '400'], ['Anton', 'anton', '400'], ['Montserrat', 'montserrat', '100 900'], ['Nunito', 'nunito900', '900'], ['Cinzel', 'cinzel', '400 900']];
let cancelado = false;

async function pedir(caminho, opcoes) {
  const r = await fetch('/api' + caminho, opcoes);
  let j = null; try { j = await r.json(); } catch { /* sem JSON */ }
  if (!r.ok) throw new Error(j?.erro || `Erro ${r.status}`);
  return j;
}

async function exportar({ projeto: p, total, largura, altura, audio, qualidade }) {
  await Promise.all(FONTES.map(async ([nome, arq, peso]) => {
    try { const f = new FontFace(nome, `url(/fonts/${arq}.woff2)`, { weight: peso }); await f.load(); self.fonts.add(f); } catch { /* fonte do sistema */ }
  }));
  const ehAudio = (tr) => tr.tipo === 'audio';
  const midia = (c) => p.midia.find((m) => m.id === c.midia);

  // Imagens: carregadas uma vez.
  const imagens = new Map();
  const clipesVideo = [];
  for (const tr of p.trilhas) {
    if (ehAudio(tr) || tr.oculto) continue;
    for (const c of tr.clipes) {
      const m = midia(c); if (!m) continue;
      if (c.tipo === 'imagem' && !imagens.has(m.url)) imagens.set(m.url, null);
      if (c.tipo === 'video') clipesVideo.push({ c, m });
      c._url = m.url;
    }
  }
  await Promise.all([...imagens.keys()].map(async (url) => {
    try { const b = await createImageBitmap(await (await fetch(url)).blob()); imagens.set(url, { el: b, w: b.width, h: b.height }); } catch { /* imagem que não abre fica vazia */ }
  }));

  self.postMessage({ tipo: 'progresso', f: 0, msg: clipesVideo.length ? 'Lendo os quadros dos vídeos…' : 'Preparando…' });
  const { job, videos: contagens } = await pedir(`/projetos/${p.id}/exportar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fps: p.fps, duracao: total / p.fps, largura, altura, audio, nome: p.nome, qualidade,
      videos: clipesVideo.map(({ c, m }) => ({ arquivo: m.arquivo, corte: c.corte || 0, velocidade: c.velocidade || 1, fonte: c.duracao * (c.velocidade || 1) + 0.2 })) }),
  });

  const quadroDe = new Map();
  const recursos = { pegar: (clip) => (clip.tipo === 'video' ? quadroDe.get(clip.id) || null : imagens.get(clip._url) || null) };
  const carregarQuadros = (t) => Promise.all(clipesVideo.map(async ({ c }, i) => {
    const tl = t - c.inicio; const antigo = quadroDe.get(c.id);
    if (tl < 0 || tl >= c.duracao || !contagens[i]) { if (antigo) { antigo.el.close(); quadroDe.delete(c.id); } return; }
    const n = Math.min(contagens[i], Math.round(tl * p.fps) + 1);
    if (antigo?.n === n) return;
    const r = await fetch(`/api/exportar/${job}/v/${i}/${n}`);
    if (!r.ok) return;
    const el = await createImageBitmap(await r.blob());
    antigo?.el.close(); quadroDe.set(c.id, { el, w: el.width, h: el.height, n });
  }));

  const tela = new OffscreenCanvas(p.largura, p.altura);
  const ctx = tela.getContext('2d');
  const t0 = performance.now();
  try {
    // Desenha e codifica em sequência; o envio do quadro anterior corre junto com o desenho do próximo.
    let envio = Promise.resolve();
    for (let i = 0; i < total; i++) {
      if (cancelado) throw new Error('Exportação cancelada');
      const t = i / p.fps;
      await carregarQuadros(t);
      desenhar(ctx, p, t, recursos, { exportando: true });
      const blob = await tela.convertToBlob({ type: 'image/jpeg', quality: 0.93 });
      await envio;
      envio = pedir(`/exportar/${job}/quadro`, { method: 'POST', body: blob });
      if (i % 5 === 0) self.postMessage({ tipo: 'progresso', f: i / total, s: (performance.now() - t0) / 1000 });
    }
    await envio;
    const r = await pedir(`/exportar/${job}/fim`, { method: 'POST' });
    self.postMessage({ tipo: 'pronto', resultado: r, s: (performance.now() - t0) / 1000 });
  } catch (e) {
    await pedir(`/exportar/${job}/cancelar`, { method: 'POST' }).catch(() => {});
    throw e;
  }
}

self.onmessage = (ev) => {
  if (ev.data.tipo === 'cancelar') { cancelado = true; return; }
  if (ev.data.tipo === 'iniciar') exportar(ev.data).catch((e) => self.postMessage({ tipo: 'erro', erro: e?.message || String(e) }));
};
