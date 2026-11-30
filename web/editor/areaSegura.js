// Área segura por plataforma: desenha por cima da prévia o "esqueleto" da interface de cada app
// (barra de cima, coluna de botões à direita, nome/legenda embaixo, barra de navegação) e o retângulo
// onde o texto e o rosto não ficam cobertos. Medidas em fração da tela 9:16 (aproximadas das apps em 2026).
export const PLATAFORMAS = [
  ['', 'Área segura: desligada'],
  ['tiktok', 'Área segura: TikTok'],
  ['youtube', 'Área segura: YouTube Shorts'],
  ['instagram', 'Área segura: Instagram Reels'],
  ['todas', 'Área segura: as três juntas'],
];

const P = {
  tiktok: {
    nome: 'TikTok', cor: '#25F4EE', seguro: { x: 0.055, y: 0.075, w: 0.78, h: 0.695 },
    topo: [{ tipo: 'texto', x: 0.30, y: 0.035, w: 0.15 }, { tipo: 'texto', x: 0.52, y: 0.035, w: 0.18, forte: true }, { tipo: 'icone', x: 0.93, y: 0.035, r: 0.022 }],
    coluna: { x: 0.915, ys: [0.47, 0.555, 0.63, 0.705, 0.78], avatar: true, disco: 0.865 },
    baixo: [{ x: 0.04, y: 0.805, w: 0.25, forte: true }, { x: 0.04, y: 0.835, w: 0.62 }, { x: 0.04, y: 0.858, w: 0.48 }, { x: 0.04, y: 0.888, w: 0.40, musica: true }],
  },
  youtube: {
    nome: 'YouTube Shorts', cor: '#FF3B30', seguro: { x: 0.05, y: 0.07, w: 0.79, h: 0.72 },
    topo: [{ tipo: 'icone', x: 0.80, y: 0.035, r: 0.02 }, { tipo: 'icone', x: 0.88, y: 0.035, r: 0.02 }, { tipo: 'icone', x: 0.95, y: 0.035, r: 0.015 }],
    coluna: { x: 0.92, ys: [0.52, 0.60, 0.68, 0.76, 0.835], disco: 0.905, quadrado: true },
    baixo: [{ x: 0.04, y: 0.835, w: 0.30, forte: true, avatar: true, botao: true }, { x: 0.04, y: 0.875, w: 0.70 }, { x: 0.04, y: 0.898, w: 0.45, musica: true }],
  },
  instagram: {
    nome: 'Instagram Reels', cor: '#E1306C', seguro: { x: 0.05, y: 0.08, w: 0.79, h: 0.68 },
    topo: [{ tipo: 'texto', x: 0.05, y: 0.04, w: 0.14, forte: true }, { tipo: 'icone', x: 0.93, y: 0.04, r: 0.022 }],
    coluna: { x: 0.92, ys: [0.585, 0.66, 0.735, 0.80], disco: 0.87, quadrado: true },
    baixo: [{ x: 0.04, y: 0.80, w: 0.30, forte: true, avatar: true, botao: true }, { x: 0.04, y: 0.84, w: 0.66 }, { x: 0.04, y: 0.865, w: 0.38, musica: true }],
  },
};

function barra(ctx, x, y, w, h, cor) { ctx.fillStyle = cor; ctx.beginPath(); ctx.roundRect(x, y - h / 2, w, h, h / 2); ctx.fill(); }
function circulo(ctx, x, y, r, cor, so = false) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (so) { ctx.strokeStyle = cor; ctx.stroke(); } else { ctx.fillStyle = cor; ctx.fill(); } }

function esqueleto(ctx, W, H, p) {
  const claro = 'rgba(255,255,255,.34)', fraco = 'rgba(255,255,255,.2)';
  const u = W / 1080;
  // faixas escuras onde a interface fica (como a sombra que os apps põem em cima e embaixo)
  const gC = ctx.createLinearGradient(0, 0, 0, H * 0.1); gC.addColorStop(0, 'rgba(0,0,0,.45)'); gC.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gC; ctx.fillRect(0, 0, W, H * 0.1);
  const gB = ctx.createLinearGradient(0, H * 0.72, 0, H); gB.addColorStop(0, 'rgba(0,0,0,0)'); gB.addColorStop(1, 'rgba(0,0,0,.6)');
  ctx.fillStyle = gB; ctx.fillRect(0, H * 0.72, W, H * 0.28);
  // topo
  for (const t of p.topo) {
    if (t.tipo === 'texto') barra(ctx, t.x * W, t.y * H, t.w * W, 26 * u, t.forte ? claro : fraco);
    else circulo(ctx, t.x * W, t.y * H, t.r * W, claro);
  }
  // coluna de botões à direita (curtir, comentar, salvar, compartilhar…) com o número embaixo
  const c = p.coluna;
  if (c.avatar) { circulo(ctx, c.x * W, (c.ys[0] - 0.075) * H, 46 * u, claro); circulo(ctx, c.x * W, (c.ys[0] - 0.05) * H, 14 * u, p.cor); }
  for (const y of c.ys) {
    if (c.quadrado) { ctx.fillStyle = claro; ctx.beginPath(); ctx.roundRect(c.x * W - 36 * u, y * H - 36 * u, 72 * u, 64 * u, 18 * u); ctx.fill(); }
    else circulo(ctx, c.x * W, y * H - 6 * u, 38 * u, claro);
    barra(ctx, c.x * W - 26 * u, y * H + 46 * u, 52 * u, 14 * u, fraco);
  }
  if (c.disco) { ctx.lineWidth = 8 * u; circulo(ctx, c.x * W, c.disco * H, 40 * u, claro, true); circulo(ctx, c.x * W, c.disco * H, 16 * u, claro); }
  // nome, legenda e música embaixo
  for (const b of p.baixo) {
    let x = b.x * W;
    if (b.avatar) { circulo(ctx, x + 30 * u, b.y * H, 30 * u, claro); x += 76 * u; }
    if (b.musica) { circulo(ctx, x + 12 * u, b.y * H, 12 * u, claro); x += 34 * u; }
    barra(ctx, x, b.y * H, b.w * W, (b.forte ? 30 : 22) * u, b.forte ? claro : fraco);
    if (b.botao) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.roundRect(x + b.w * W + 20 * u, b.y * H - 26 * u, 170 * u, 52 * u, 26 * u); ctx.fill(); }
  }
  // barra de navegação do app
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H * 0.935, W, H * 0.065);
  for (let i = 0; i < 5; i++) {
    const x = W * (0.1 + i * 0.2), y = H * 0.962;
    if (i === 2) { ctx.fillStyle = claro; ctx.beginPath(); ctx.roundRect(x - 52 * u, y - 30 * u, 104 * u, 60 * u, 16 * u); ctx.fill(); }
    else circulo(ctx, x, y, 22 * u, claro);
  }
}

function retangulo(ctx, W, H, p, rotulo) {
  const s = p.seguro;
  ctx.save();
  ctx.strokeStyle = p.cor; ctx.lineWidth = Math.max(3, W / 300); ctx.setLineDash([W / 60, W / 90]);
  ctx.strokeRect(s.x * W, s.y * H, s.w * W, s.h * H);
  if (rotulo) {
    ctx.setLineDash([]);
    const f = Math.round(W / 36);
    ctx.font = `700 ${f}px Inter, system-ui, sans-serif`;
    const tw = ctx.measureText(rotulo).width;
    ctx.fillStyle = p.cor; ctx.beginPath(); ctx.roundRect(s.x * W, s.y * H + 8, tw + f * 1.1, f * 1.6, f * 0.4); ctx.fill();
    ctx.fillStyle = '#0b0b0c'; ctx.fillText(rotulo, s.x * W + f * 0.55, s.y * H + 8 + f * 1.15);
  }
  ctx.restore();
}

/** Desenha a área segura escolhida (só na prévia; a exportação não passa por aqui). */
export function desenharAreaSegura(ctx, W, H, qual) {
  if (!qual) return;
  ctx.save(); ctx.globalAlpha = 1; ctx.filter = 'none';
  if (qual === 'todas') {
    for (const k of ['tiktok', 'youtube', 'instagram']) retangulo(ctx, W, H, P[k], null);
    // a parte que vale para as três ao mesmo tempo
    const ss = ['tiktok', 'youtube', 'instagram'].map((k) => P[k].seguro);
    const x = Math.max(...ss.map((s) => s.x)), y = Math.max(...ss.map((s) => s.y));
    const x2 = Math.min(...ss.map((s) => s.x + s.w)), y2 = Math.min(...ss.map((s) => s.y + s.h));
    ctx.fillStyle = 'rgba(88,204,2,.10)'; ctx.fillRect(x * W, y * H, (x2 - x) * W, (y2 - y) * H);
    retangulo(ctx, W, H, { cor: '#58CC02', seguro: { x, y, w: x2 - x, h: y2 - y } }, 'Seguro nas três');
  } else if (P[qual]) {
    esqueleto(ctx, W, H, P[qual]);
    retangulo(ctx, W, H, P[qual], 'Área segura · ' + P[qual].nome);
  }
  ctx.restore();
}
