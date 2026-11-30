// Motion Design: modelos de cena dirigidos por dados, com relógio determinístico.
// A página expõe três funções:
//   await window.montar(dados)  monta todas as cenas (fontes e imagens carregadas) e devolve { eventos }
//   window.render(t)            desenha o quadro do tempo t (segundos, relógio global da propaganda)
//   window.eventos()            efeitos sonoros que acompanham a animação: [{ t, som, k }]
// Cada cena depende só do próprio tempo local (t - ini): dá para renderizar uma cena sozinha (Refazer cena X).
(() => {
'use strict';
// ------------------------------------------------------------ matemática e easing
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const pr = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : cl((t - a) / (b - a)));
const lerp = (a, b, p) => a + (b - a) * p;
const eo = (p) => 1 - Math.pow(1 - p, 3);
const ei = (p) => p * p * p;
const eio = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const expo = (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
const backIn = (p, s = 1.7) => p * p * ((s + 1) * p - s); // antecipação: recua antes de ir
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; };
let MOLA = { k: 10, w: 16 };
// mola com assentamento: passa do ponto e volta (0 → 1)
const mola = (x, k = MOLA.k, w = MOLA.w) => (x <= 0 ? 0 : 1 - Math.exp(-x * k) * Math.cos(x * w));

// ------------------------------------------------------------ cores
const hexRgb = (h) => { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbHex = (r) => '#' + r.map((v) => Math.round(cl(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, p) => { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => lerp(v, y[i], p))); };
const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
const lum = (h) => { const c = hexRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// ------------------------------------------------------------ DOM
const palco = document.getElementById('palco');
function el(tag, cls, pai, css, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (css) Object.assign(e.style, css);
  if (html != null) e.innerHTML = html;
  (pai || palco).append(e);
  return e;
}
// posiciona pelo centro
function pos(e, x, y, o = {}) {
  const s = o.s ?? 1, sx = (o.sx ?? 1) * s, sy = (o.sy ?? 1) * s;
  e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) translate(-50%,-50%) rotate(${(o.r || 0).toFixed(2)}deg) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
  e.style.opacity = o.a ?? 1;
  if (o.b !== undefined) e.style.filter = o.b > 0.4 ? `blur(${o.b.toFixed(1)}px)` : 'none';
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%]+/g, '');

// ------------------------------------------------------------ ícones desenhados em código (24x24, traço)
const IC = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  estrela: '<path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17l-5.38 2.85 1.03-6L3.3 9.6l6-.9z"/>',
  raio: '<path d="M13.5 2.5L4.5 14h6.5l-1 7.5 9-11.5h-6.5z"/>',
  coracao: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  escudo: '<path d="M12 3l7.5 3v5.5c0 4.8-3.3 8-7.5 9.5-4.2-1.5-7.5-4.7-7.5-9.5V6z"/><path d="M8.6 12.2l2.4 2.4 4.4-4.6"/>',
  folha: '<path d="M5 19.5C5 10.5 10.5 5 19.5 4.5 19.5 13.5 14 19 5 19.5z"/><path d="M5 19.5l8.5-8.5"/>',
  xicara: '<path d="M4.5 9.5h11.5v4.5a5 5 0 0 1-5 5H9.5a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.6a2.6 2.6 0 0 1 0 5.2H16"/><path d="M8.5 3.2c-.9 1.1.9 2.1 0 3.3M12.3 3.2c-.9 1.1.9 2.1 0 3.3"/>',
  caminhao: '<path d="M2.5 6.5h10.5v9H2.5zM13 9.5h4l3.5 3.2v2.8H13"/><circle cx="6.5" cy="17.2" r="1.9"/><circle cx="16.8" cy="17.2" r="1.9"/>',
  chat: '<path d="M4 5.5h16v10H10l-4.5 3.5V15.5H4z"/><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01"/>',
  dinheiro: '<rect x="2.8" y="6.5" width="18.4" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  presente: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v8h14v-8M12 8.5v12M12 8.5c-1.5-4-6-4-5.5-1.5.4 1.6 5.5 1.5 5.5 1.5zM12 8.5c1.5-4 6-4 5.5-1.5-.4 1.6-5.5 1.5-5.5 1.5z"/>',
  foguete: '<path d="M12 2.8c3.6 2.4 5.2 6.4 4.4 11.2H7.6C6.8 9.2 8.4 5.2 12 2.8z"/><circle cx="12" cy="9.2" r="1.7"/><path d="M7.6 14L5 17.2l3.2.6M16.4 14l2.6 3.2-3.2.6M10 17.5c.3 2 1 3 2 3.7 1-.7 1.7-1.7 2-3.7"/>',
  grafico: '<path d="M4 20V4M4 20h16"/><path d="M7.5 15.5l3.5-4 3 2.5 5-6.5"/><path d="M15.5 7.5H19V11"/>',
  brilho: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  pessoa: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.6-4.2 3.6-6.5 7.5-6.5s6.9 2.3 7.5 6.5"/>',
  celular: '<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4"/><path d="M10.5 17.8h3"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.2"/>',
  mundo: '<circle cx="12" cy="12" r="8.6"/><path d="M3.6 12h16.8M12 3.4c2.6 2.4 3.8 5.2 3.8 8.6s-1.2 6.2-3.8 8.6c-2.6-2.4-3.8-5.2-3.8-8.6S9.4 5.8 12 3.4z"/>',
  fogo: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.4-8.4 1.4 1.2 2 2.6 2 4 1.6-1.4 2.6-4 2.2-7.4 3.4 2.2 5.4 6.4 5.4 10.6 0 4.2-2.6 7.4-6.5 7.4z"/>',
  sorriso: '<circle cx="12" cy="12" r="8.6"/><path d="M8.3 13.8c1 1.7 2.2 2.5 3.7 2.5s2.7-.8 3.7-2.5M9 9.5v.01M15 9.5v.01"/>',
  alvo: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.2"/>',
  casa: '<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5v10.5h12V9.5M10 20v-5.5h4V20"/>',
  carrinho: '<path d="M2.5 4h3l2.2 10.5h10.6L20.5 7H7"/><circle cx="9.5" cy="18.6" r="1.6"/><circle cx="17" cy="18.6" r="1.6"/>',
  gota: '<path d="M12 3c3.6 4.6 6 8 6 11a6 6 0 0 1-12 0c0-3 2.4-6.4 6-11z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  musica: '<path d="M9 18V5.5l11-2.2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  camera: '<path d="M3.5 8h4l1.6-2.5h5.8L16.5 8h4v11.5h-17z"/><circle cx="12" cy="13.3" r="3.6"/>',
  livro: '<path d="M4 5.5c2.6-1 5.3-1 8 .8 2.7-1.8 5.4-1.8 8-.8V19c-2.6-1-5.3-1-8 .8-2.7-1.8-5.4-1.8-8-.8z"/><path d="M12 6.3v13.5"/>',
  ferramenta: '<path d="M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.5-8.5a4 4 0 0 0-2-2z"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13.5h2M14 13.5h2M8 16.8h2"/>',
  porcento: '<path d="M18.5 5.5l-13 13"/><circle cx="7" cy="7" r="2.4"/><circle cx="17" cy="17" r="2.4"/>',
  seta: '<path d="M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5"/>',
  mao: '<path d="M8 11V5.5a1.6 1.6 0 0 1 3.2 0V10M11.2 9.5V4a1.6 1.6 0 0 1 3.2 0v6M14.4 10V6a1.6 1.6 0 0 1 3.2 0v7.5c0 4.2-2.6 7-6.4 7-2.8 0-4.4-1.4-5.8-3.6l-2.2-3.6a1.5 1.5 0 0 1 2.4-1.8L8 13.5"/>',
};
const ICONES = Object.keys(IC);
const svgIcone = (nome, cor, esp = 2.2) => `<svg viewBox="0 0 24 24" fill="none" stroke="${cor}" stroke-width="${esp}" stroke-linecap="round" stroke-linejoin="round">${IC[nome] || IC.brilho}</svg>`;
const CURSOR = '<svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M5 2.5l21 12.6-9.6 2.4L11.6 28z" fill="#fff" stroke="#0A0B0C" stroke-width="2.2" stroke-linejoin="round"/></svg>';

// ------------------------------------------------------------ estado global
let D = null, X = null;
const CENAS = [];
let atual = -1;
let FUNDO = null, CAP = null, CORT = null, FLASH = null, MQ = null;
const EVENTOS = [];

// Texto em palavras (spans .w) com tamanho ajustado para caber em largura × linhas.
function texto(pai, str, { larg, max, min = 28, linhas = 3, fonte, peso = 800, cor, alt = 1.04, esp = 0, caixa = false, centro = true } = {}) {
  const e = el('div', 'a txt', pai, { width: larg + 'px', fontFamily: fonte, fontWeight: peso, color: cor, lineHeight: alt, letterSpacing: esp + 'em', textAlign: centro ? 'center' : 'left', textTransform: caixa ? 'uppercase' : 'none' });
  const pal = String(str || '').trim().split(/\s+/).filter(Boolean);
  e.innerHTML = pal.map((w) => `<span class="w">${esc(w)}</span>`).join(' ');
  let fs = max;
  e.style.fontSize = fs + 'px';
  const cabe = () => e.scrollHeight <= fs * alt * linhas * 1.08 + 2 && [...e.children].every((s) => s.offsetWidth <= larg + 1);
  while (fs > min && !cabe()) { fs -= 2; e.style.fontSize = fs + 'px'; }
  e.fs = fs;
  e.ws = [...e.children];
  return e;
}

// Tempo (local) em que cada palavra-alvo é falada; o que não for achado é interpolado.
// passo: espaço máximo entre um alvo e o próximo (títulos entram em rajada; cartões podem seguir a fala)
function alinhar(alvos, c, ini = 0.3, fim = null, passo = 0.3) {
  const P = c.palavras || [];
  const fala0 = P.length ? P[0].t : c.lead;
  const fala1 = P.length ? P.at(-1).t + P.at(-1).d : c.lead + Math.max(1, c.dur - 0.8);
  fim = fim ?? fala1;
  const res = new Array(alvos.length).fill(null);
  let j = 0;
  alvos.forEach((a, i) => {
    const toks = String(a).split(/\s+/).map(norm).filter((x) => x.length >= 3);
    const chave = toks[0] || norm(a);
    if (!chave) return;
    for (let k = j; k < P.length; k++) { const w = norm(P[k].w); if (w && (w === chave || (chave.length >= 4 && w.startsWith(chave.slice(0, 4))))) { res[i] = P[k].t; j = k + 1; return; } }
  });
  // interpola os que faltaram entre vizinhos conhecidos
  const n = alvos.length;
  for (let i = 0; i < n; i++) {
    if (res[i] != null) continue;
    let a = i - 1; while (a >= 0 && res[a] == null) a--;
    let b = i + 1; while (b < n && res[b] == null) b++;
    const ta = a >= 0 ? res[a] : Math.max(ini, fala0 - 0.1), tb = b < n ? res[b] : fim;
    const ia = a >= 0 ? a : -1, ib = b < n ? b : n;
    res[i] = lerp(ta, tb, (i - ia) / (ib - ia));
  }
  // garante ordem e espaço mínimo
  const lim = Math.min(Math.max(ini + 0.4, c.dur * 0.55), (P.length ? Math.min(...P.map((w) => w.t)) : ini) + 0.2 + passo * n);
  for (let i = 0; i < n; i++) res[i] = Math.min(res[i], ini + (lim - ini) * (i + 1) / n);
  for (let i = 1; i < n; i++) res[i] = Math.max(res[i], res[i - 1] + 0.12);
  return res.map((t) => Math.min(t, c.dur - 0.5));
}

function som(c, t, nome) { if (t >= -0.6 && t < c.dur) EVENTOS.push({ t: c.ini + t, som: nome, k: c.k }); }

// Anel de impacto e estilhaços (desenhados em código)
function anel(pai, cor, esp) { const d = el('div', 'a', pai, { borderRadius: '50%', border: `${esp}px solid ${cor}`, opacity: 0 }); return d; }
function quadroAnel(d, lt, t0, x, y, R, esp) { const p = (lt - t0) / 0.6; if (p < 0 || p > 1) { d.style.opacity = 0; return; } const r = R * eo(p); Object.assign(d.style, { width: r + 'px', height: r + 'px', borderWidth: Math.max(1, esp * (1 - p)) + 'px' }); pos(d, x, y, { a: 1 - p }); }
function estilhacos(pai, n, cores, tam) {
  return Array.from({ length: n }, (_, i) => {
    const forma = i % 3;
    const d = el('div', 'a', pai, { width: tam + 'px', height: tam + 'px', background: forma === 1 ? 'transparent' : cores[i % cores.length], border: forma === 1 ? `${tam * 0.22}px solid ${cores[i % cores.length]}` : 'none', borderRadius: forma === 2 ? '3px' : '50%', opacity: 0 });
    d.ang = (i / n) * Math.PI * 2 + hash(i * 3.1) * 0.6; d.vel = 0.7 + hash(i * 7.7) * 0.6; d.rot = (hash(i) - 0.5) * 540;
    return d;
  });
}
function quadroEstilhacos(ps, lt, t0, x, y, R) {
  for (const d of ps) {
    const p = (lt - t0) / 0.8;
    if (p < 0 || p > 1) { d.style.opacity = 0; continue; }
    const r = R * d.vel * eo(p);
    pos(d, x + Math.cos(d.ang) * r, y + Math.sin(d.ang) * r + p * p * R * 0.25, { s: 1 - p * 0.6, r: d.rot * p, a: p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3 });
  }
}
function cursor(pai, u) { const d = el('div', 'a', pai, { width: 70 * u + 'px', height: 70 * u + 'px', zIndex: 50, filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.55))' }, CURSOR); d.style.opacity = 0; return d; }
function ripple(pai, cor, u) { return el('div', 'a', pai, { borderRadius: '50%', border: `${6 * u}px solid ${cor}`, opacity: 0, zIndex: 49 }); }
// caminho do cursor: chega em arco, aperta no clique
function quadroCursor(cur, lt, ki, de, para, tClique, u) {
  if (lt < ki) { cur.style.opacity = 0; return; }
  const p = eio(pr(lt, ki, tClique - 0.06));
  const x = lerp(de[0], para[0], p), y = lerp(de[1], para[1], p) - Math.sin(p * Math.PI) * 60 * u;
  const press = lt >= tClique && lt < tClique + 0.22 ? 1 - 0.2 * Math.sin(pr(lt, tClique, tClique + 0.22) * Math.PI) : 1;
  cur.style.transform = `translate(${x - 14 * u}px,${y - 8 * u}px) scale(${press})`;
  cur.style.transformOrigin = `${14 * u}px ${8 * u}px`;
  cur.style.opacity = cl((lt - ki) * 5);
}
function quadroRipple(d, lt, t0, x, y, u) { const p = (lt - t0) / 0.45; if (p < 0 || p > 1) { d.style.opacity = 0; return; } const r = (24 + 150 * eo(p)) * u; Object.assign(d.style, { width: r + 'px', height: r + 'px' }); pos(d, x, y, { a: 1 - p }); }

// Logo do usuário, ou monograma desenhado em código quando não há logo
function logoEl(pai, tam) {
  const d = el('div', 'a', pai, { width: tam + 'px', height: tam + 'px' });
  if (D.logo) {
    el('img', null, d, { width: '100%', height: '100%', objectFit: 'contain', filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.35))' }).src = D.logo;
  } else {
    const ini = String(D.marca || 'M').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    d.style.borderRadius = '50%';
    d.style.background = `linear-gradient(135deg, ${X.pal.a}, ${X.pal.b})`;
    d.style.boxShadow = `0 24px 50px ${rgba(X.pal.a, 0.45)}, inset 0 0 0 ${tam * 0.035}px ${rgba('#ffffff', 0.35)}`;
    el('div', null, d, { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: X.fTit, fontWeight: 800, fontSize: tam * (ini.length > 1 ? 0.4 : 0.52) + 'px', color: X.pal.sobreA, letterSpacing: '-0.02em' }, esc(ini));
  }
  return d;
}

// Cartão com estilo do tom (vidro escuro, adesivo claro, etc.)
function estiloCartao(e, destaque = false) {
  Object.assign(e.style, {
    background: X.pal.cartao,
    border: `${X.tom === 'divertido' ? 4 * X.u : 2 * X.u}px solid ${destaque ? X.pal.destaque : X.pal.borda}`,
    borderRadius: (X.tom === 'luxo' ? 14 : X.tom === 'serio' ? 20 : 30) * X.u + 'px',
    boxShadow: X.tom === 'divertido' ? `${8 * X.u}px ${10 * X.u}px 0 ${X.pal.texto}` : `0 ${24 * X.u}px ${60 * X.u}px rgba(0,0,0,.35)`,
  });
}

// ============================================================ MODELOS DE CENA
const M = {};

// ---------- gancho: texto grande batendo palavra por palavra
M.gancho = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    S.ic = d.icone && IC[d.icone] ? el('div', 'a icone', raiz, { width: 220 * u + 'px', height: 220 * u + 'px', background: X.pal.a, boxShadow: `0 20px 50px ${rgba(X.pal.a, 0.45)}` }, svgIcone(d.icone, X.pal.sobreA, 2.4)) : null;
    S.tx = texto(raiz, d.titulo || c.fala, { larg: A.w * 0.92, max: (X.fmt === 'h' ? 150 : 140) * u, min: 60 * u, linhas: 4, fonte: X.fTit, peso: X.pesoTit, cor: X.pal.texto, caixa: X.caixaTit, esp: X.espTit });
    const alvo = norm(d.destaque || '');
    S.tx.ws.forEach((w, i) => { if ((alvo && norm(w.textContent) === alvo) || (!alvo && i === S.tx.ws.length - 1)) { w.style.color = X.pal.destaque; Object.assign(w.style, { backgroundImage: `linear-gradient(${rgba(X.pal.destaque, 0.3)}, ${rgba(X.pal.destaque, 0.3)})`, backgroundRepeat: 'no-repeat', backgroundPosition: '0 88%', backgroundSize: '0% 30%', borderRadius: '6px' }); w.marca = true; } });
    S.tw = alinhar(S.tx.ws.map((w) => w.textContent), c);
    S.tIc = Math.max(0.08, S.tw[0] - 0.3);
    S.anel = anel(raiz, X.pal.destaque, 10 * u);
    const hT = S.tx.offsetHeight;
    S.y = A.cy + (S.ic ? 120 * u : 0);
    S.yIc = S.y - hT / 2 - 160 * u;
    if (S.ic) som(c, S.tIc, 'pop');
    const iD = S.tx.ws.findIndex((w) => w.marca);
    S.iD = iD;
    S.tx.ws.forEach((w, i) => som(c, S.tw[i], i === iD ? 'impacto' : 'tique'));
    return S;
  },
  quadro(S, lt, c) {
    const u = X.u, A = X.area;
    S.tx.ws.forEach((w, i) => {
      const p = mola(lt - S.tw[i] + 0.04);
      const vis = lt >= S.tw[i] - 0.04;
      w.style.opacity = vis ? cl(p * 2) : 0;
      w.style.transform = `translateY(${(1 - p) * 70 * u}px) scale(${lerp(1.8, 1, cl(p, 0, 1.2))}) rotate(${(1 - cl(p)) * -8}deg)`;
      if (w.marca) w.style.backgroundSize = `${(100 * eo(pr(lt, S.tw[i] + 0.12, S.tw[i] + 0.45))).toFixed(1)}% 30%`;
    });
    pos(S.tx, A.cx + noise(lt * 0.7) * 6 * u, S.y + Math.sin(lt * 1.7) * 7 * u, { r: Math.sin(lt * 0.9) * 0.8 });
    if (S.ic) {
      const p = mola(lt - S.tIc, 9, 15);
      pos(S.ic, A.cx, S.yIc + Math.sin(lt * 2.2) * 10 * u, { s: cl(p, 0, 1.3), r: Math.sin(lt * 3) * 7 + (1 - cl(p)) * -40 });
    }
    if (S.iD >= 0) { const w = S.tx.ws[S.iD]; const r = w.getBoundingClientRect(); quadroAnel(S.anel, lt, S.tw[S.iD], r.left + r.width / 2, r.top + r.height / 2, 700 * u, 10 * u); }
  },
};

// ---------- abertura: logo/nome batendo
M.abertura = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    // mede o texto antes do logo: o logo encolhe para tudo caber na área
    S.nome = texto(raiz, d.titulo || D.marca, { larg: A.w * 0.94, max: Math.min(150 * u, A.h * 0.17), min: 56 * u, linhas: 2, fonte: X.fTit, peso: X.pesoTit, cor: X.pal.texto, caixa: X.caixaTit, esp: X.espTit });
    // letra por letra
    S.letras = [];
    for (const w of S.nome.ws) { const t = w.textContent; w.innerHTML = [...t].map((ch) => `<span style="display:inline-block">${esc(ch)}</span>`).join(''); S.letras.push(...w.children); }
    S.sub = d.sub ? texto(raiz, d.sub, { larg: A.w * 0.86, max: 54 * u, min: 30 * u, linhas: 2, fonte: X.fCorpo, peso: X.pesoCorpo, cor: X.pal.texto2 }) : null;
    const hN0 = S.nome.offsetHeight, hS0 = S.sub ? S.sub.offsetHeight + 30 * u : 0;
    const L = Math.max(90 * u, Math.min(A.w * 0.52, A.h * 0.36, A.h * 0.92 - hN0 - hS0 - 50 * u));
    S.L = L;
    S.orb = Array.from({ length: 12 }, (_, i) => el('div', 'a', raiz, { width: 14 * u + 'px', height: 14 * u + 'px', borderRadius: '50%', background: [X.pal.a, X.pal.b, X.pal.c][i % 3], opacity: 0 }));
    S.logo = logoEl(raiz, L);
    S.hit = c.k === 0 ? 0.5 : 0.62;
    S.tN = S.hit + 0.14;
    S.tS = S.tN + Math.min(0.6, S.letras.length * 0.035) + 0.12;
    S.anel = anel(raiz, X.pal.destaque, 12 * u); S.anel2 = anel(raiz, X.pal.b, 8 * u);
    S.est = estilhacos(raiz, 14, [X.pal.a, X.pal.b, X.pal.c], 22 * u);
    const hN = S.nome.offsetHeight, hS = S.sub ? S.sub.offsetHeight : 0;
    const total = L + 50 * u + hN + (S.sub ? 30 * u + hS : 0);
    S.yL = A.cy - total / 2 + L / 2;
    S.yN = S.yL + L / 2 + 50 * u + hN / 2;
    S.yS = S.yN + hN / 2 + 30 * u + hS / 2;
    som(c, S.hit - 0.32, 'whoosh'); som(c, S.hit, 'slam'); som(c, S.tN, 'brilho'); if (S.sub) som(c, S.tS, 'pop');
    return S;
  },
  quadro(S, lt, c) {
    const A = X.area, u = X.u, h = S.hit;
    // aparece pequeno, recua (antecipação) e bate
    let s = 0, r = 0, sx = 1, sy = 1, y = S.yL;
    if (lt < h - 0.42) s = 0;
    else if (lt < h - 0.22) s = 0.62 * eo(pr(lt, h - 0.42, h - 0.22));
    else if (lt < h - 0.07) { const p = pr(lt, h - 0.22, h - 0.07); s = lerp(0.62, 0.5, eo(p)); r = -10 * eo(p); y -= 30 * u * eo(p); }
    else if (lt < h) { const p = pr(lt, h - 0.07, h); s = lerp(0.5, 1.22, ei(p)); r = lerp(-10, 0, p); y -= 30 * u * (1 - p); }
    else { const q = lt - h; s = 1 + 0.22 * Math.exp(-q * 8) * Math.cos(q * 18); const sq = Math.exp(-q * 9) * Math.cos(q * 22) * 0.14; sx = 1 + sq; sy = 1 - sq; y += Math.sin(lt * 1.8) * 8 * u; r = Math.sin(lt * 1.1) * 1.5; }
    pos(S.logo, A.cx, y, { s, sx, sy, r });
    // órbita de pontos depois da batida
    S.orb.forEach((d, i) => { const p = eo(pr(lt, h + 0.05 + i * 0.03, h + 0.6 + i * 0.03)); const ang = (i / 12) * Math.PI * 2 + lt * 0.6; const R = S.L * 0.5 + 60 * u * p + 14 * u * Math.sin(lt * 2 + i); pos(d, A.cx + Math.cos(ang) * R, S.yL + Math.sin(ang) * R, { s: p * (0.7 + 0.3 * Math.sin(lt * 3 + i)), a: p * 0.9 }); });
    quadroAnel(S.anel, lt, h, A.cx, S.yL, S.L * 2.6, 12 * u); quadroAnel(S.anel2, lt, h + 0.1, A.cx, S.yL, S.L * 1.8, 8 * u);
    quadroEstilhacos(S.est, lt, h, A.cx, S.yL, S.L * 1.1);
    S.letras.forEach((l, i) => { const p = mola(lt - S.tN - i * 0.035); l.style.opacity = lt >= S.tN + i * 0.035 ? cl(p * 2) : 0; l.style.transform = `translateY(${(1 - p) * 60 * u}px) rotate(${(1 - cl(p)) * 12}deg)`; });
    pos(S.nome, A.cx, S.yN + Math.sin(lt * 1.5 + 1) * 5 * u);
    if (S.sub) { const p = mola(lt - S.tS, 12, 12); pos(S.sub, A.cx, S.yS + (1 - p) * 40 * u, { a: cl(p * 1.6) }); }
  },
};

// ---------- benefícios: cartões em sequência
M.beneficios = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    const itens = (d.itens || []).slice(0, 5);
    const n = Math.max(1, itens.length);
    S.tit = d.titulo ? texto(raiz, d.titulo, { larg: A.w * 0.92, max: 76 * u, min: 40 * u, linhas: 2, fonte: X.fTit, peso: X.pesoTit, cor: X.pal.texto, caixa: X.caixaTit, esp: X.espTit }) : null;
    const hT = S.tit ? S.tit.offsetHeight + 40 * u : 0;
    const cols = X.fmt === 'h' ? Math.min(n, n === 4 ? 2 : 3) : 1;
    const rows = Math.ceil(n / cols);
    const gap = 26 * u;
    const cw = cols === 1 ? A.w * 0.92 : (A.w * 0.96 - gap * (cols - 1)) / cols;
    const ch = Math.min(cols === 1 ? 180 * u : 300 * u, (A.h - hT - gap * (rows - 1)) / rows);
    const blocoH = rows * ch + (rows - 1) * gap;
    const y0 = A.cy - (blocoH + hT) / 2 + hT;
    S.yT = y0 - hT / 2 + 0 * u;
    const cores = [X.pal.a, X.pal.b, X.pal.c];
    S.cs = itens.map((it, i) => {
      const cart = el('div', 'cartao', raiz, { width: cw + 'px', height: ch + 'px', padding: `0 ${30 * u}px`, gap: 26 * u + 'px', flexDirection: cols === 1 ? 'row' : 'column', justifyContent: cols === 1 ? 'flex-start' : 'center' });
      estiloCartao(cart);
      const tamI = Math.min(ch * 0.62, 118 * u);
      const cor = cores[i % 3];
      const ic = el('div', 'icone', cart, { width: tamI + 'px', height: tamI + 'px', background: cor }, svgIcone(IC[it.icone] ? it.icone : 'check', lum(cor) > 0.45 ? '#15151c' : '#ffffff', 2.4));
      const larg = cols === 1 ? cw - tamI - 90 * u : cw - 60 * u;
      const tx = texto(cart, it.texto, { larg, max: (cols === 1 ? 54 : 50) * u, min: 28 * u, linhas: 2, fonte: X.fCorpo, peso: X.pesoCorpo, cor: X.pal.texto, alt: 1.12, centro: cols !== 1 });
      tx.style.position = 'relative'; tx.style.transform = 'none';
      const col = i % cols, row = Math.floor(i / cols);
      const nLinha = Math.min(cols, n - row * cols);
      const xL = A.cx - ((nLinha - 1) * (cw + gap)) / 2 + col * (cw + gap);
      return { cart, ic, x: xL, y: y0 + ch / 2 + row * (ch + gap), lado: i % 2 ? 1 : -1 };
    });
    S.ti = alinhar(itens.map((it) => it.texto), c, 0.35, null, 0.9);
    if (S.tit) S.tT = 0.12;
    S.cs.forEach((x, i) => { som(c, S.ti[i] - 0.06, 'whooshLeve'); som(c, S.ti[i] + 0.12, 'pop'); });
    return S;
  },
  quadro(S, lt, c) {
    const A = X.area, u = X.u;
    if (S.tit) { const p = mola(lt - S.tT, 12, 13); pos(S.tit, A.cx, S.yT + (1 - p) * -40 * u + Math.sin(lt * 1.4) * 4 * u, { a: cl(p * 1.5) }); }
    let ultimo = -1; S.ti.forEach((t, i) => { if (lt >= t) ultimo = i; });
    S.cs.forEach((x, i) => {
      const t = S.ti[i]; const p = mola(lt - t);
      const ativo = i === ultimo;
      const fl = Math.sin(lt * 1.4 + i * 1.3) * 5 * u;
      const real = lt >= t;
      const k = ativo ? 1 + 0.035 * eo(pr(lt, t, t + 0.3)) : 1;
      x.cart.style.borderColor = ativo ? X.pal.destaque : X.pal.borda;
      pos(x.cart, x.x + (1 - p) * x.lado * W * 0.7, x.y + fl, { s: lerp(0.86, 1, cl(p)) * k, r: (1 - cl(p, 0, 1.2)) * x.lado * 7, a: real ? (ativo || ultimo < 0 ? 1 : 0.82) : 0 });
      const pi = mola(lt - t - 0.12, 9, 16);
      x.ic.style.transform = `scale(${cl(pi, 0, 1.3)}) rotate(${(1 - cl(pi)) * -60 + Math.sin(lt * 2.4 + i) * 6}deg)`;
    });
  },
};

// ---------- tela/print flutuando, com zoom e cursor
M.tela = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    const img = d.imagem && D.imagens?.[d.imagem];
    S.chip = d.titulo ? el('div', 'a', raiz, { display: 'flex', alignItems: 'center', gap: 14 * u + 'px', padding: `${14 * u}px ${30 * u}px`, borderRadius: '999px', background: X.pal.cartao, border: `2px solid ${X.pal.borda}`, fontFamily: X.fCorpo, fontWeight: X.pesoCorpo, fontSize: 40 * u + 'px', color: X.pal.texto, whiteSpace: 'nowrap', maxWidth: A.w * 0.95 + 'px' }, `<i style="width:${16 * u}px;height:${16 * u}px;border-radius:50%;background:${X.pal.destaque};box-shadow:0 0 14px ${X.pal.destaque}"></i>${esc(d.titulo)}`) : null;
    const hC = S.chip ? 150 * u : 0;
    let ar = img ? (D.dims?.[d.imagem]?.[0] || 9) / (D.dims?.[d.imagem]?.[1] || 16) : (X.fmt === 'h' ? 16 / 10 : 9 / 16);
    const fone = ar < 0.85;
    const altMax = (A.h - hC) * 0.94, largMax = A.w * 0.94;
    let fw, fh;
    if (fone) { ar = cl(ar, 0.42, 0.75); fh = altMax; fw = fh * ar; if (fw > largMax) { fw = largMax; fh = fw / ar; } }
    else { fw = largMax; fh = fw / ar + 50 * u; if (fh > altMax) { fh = altMax; fw = (fh - 50 * u) * ar; } }
    S.fw = fw; S.fh = fh; S.fone = fone;
    const borda = fone ? 14 * u : 3 * u;
    S.dev = el('div', 'a', raiz, { width: fw + 'px', height: fh + 'px', borderRadius: (fone ? 56 : 22) * u + 'px', background: fone ? '#050506' : X.pal.cartao, border: `${borda}px solid ${fone ? '#1D1F23' : X.pal.borda}`, overflow: 'hidden', boxShadow: `0 ${40 * u}px ${100 * u}px rgba(0,0,0,.55)` });
    const barra = fone ? 0 : 50 * u;
    if (!fone) el('div', null, S.dev, { position: 'absolute', left: 0, top: 0, right: 0, height: barra + 'px', background: X.pal.cartao2, borderBottom: `1px solid ${X.pal.borda}`, display: 'flex', alignItems: 'center', gap: 10 * u + 'px', paddingLeft: 20 * u + 'px' }, ['#FF5F57', '#FEBC2E', '#28C840'].map((k) => `<i style="width:${14 * u}px;height:${14 * u}px;border-radius:50%;background:${k}"></i>`).join(''));
    S.vw = fw - borda * 2; S.vh = fh - borda * 2 - barra; S.barra = barra; S.bordaDev = borda;
    const vis = el('div', null, S.dev, { position: 'absolute', left: 0, top: barra + 'px', width: S.vw + 'px', height: S.vh + 'px', overflow: 'hidden' });
    S.cam = el('div', null, vis, { position: 'absolute', left: 0, top: 0, width: S.vw + 'px', height: S.vh + 'px', transformOrigin: '0 0' });
    if (img) el('img', null, S.cam, { width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 0%' }).src = img;
    else M.tela.maquete(S.cam, S.vw, S.vh, fone);
    if (fone) el('div', null, S.dev, { position: 'absolute', top: 14 * u + 'px', left: '50%', width: 110 * u + 'px', height: 30 * u + 'px', marginLeft: -55 * u + 'px', borderRadius: 20 * u + 'px', background: '#000' });
    S.foco = [cl(d.foco?.x ?? 0.5, 0.1, 0.9), cl(d.foco?.y ?? (img ? 0.35 : 0.62), 0.1, 0.9)];
    S.cur = cursor(raiz, u); S.rip = ripple(raiz, X.pal.destaque, u);
    S.yD = A.y0 + hC + (A.h - hC) / 2; S.yC = A.y0 + 45 * u;
    S.tIn = 0.12;
    S.tClique = cl(c.dur * 0.42, 1.0, c.dur - 1.1);
    S.tZoom = S.tClique + 0.12;
    S.z = fone ? 1.6 : 1.45; // print largo: zoom menor para não cortar o título da página
    som(c, S.tIn, 'whoosh'); som(c, S.tClique, 'clique'); som(c, S.tZoom, 'swoosh'); if (S.chip) som(c, 0.2, 'pop');
    return S;
  },
  // interface genérica desenhada em código (quando o usuário não mandou print)
  maquete(pai, w, h, fone) {
    const u = X.u;
    pai.style.background = X.pal.fundo2;
    el('div', null, pai, { position: 'absolute', left: 0, top: 0, width: w + 'px', height: (fone ? 150 : 90) * u + 'px', background: X.pal.a });
    el('div', null, pai, { position: 'absolute', left: 30 * u + 'px', top: (fone ? 70 : 24) * u + 'px', fontFamily: X.fTit, fontWeight: 800, fontSize: 40 * u + 'px', color: X.pal.sobreA, whiteSpace: 'nowrap' }, esc(D.marca));
    const cores = [X.pal.b, X.pal.c, X.pal.a];
    const y0 = (fone ? 190 : 120) * u;
    for (let i = 0; i < 3; i++) {
      const y = y0 + i * (fone ? 170 : 110) * u;
      const b = el('div', null, pai, { position: 'absolute', left: 30 * u + 'px', top: y + 'px', width: w - 60 * u + 'px', height: (fone ? 140 : 90) * u + 'px', borderRadius: 18 * u + 'px', background: X.pal.cartao, border: `1px solid ${X.pal.borda}` });
      el('i', null, b, { position: 'absolute', left: 20 * u + 'px', top: '50%', width: 60 * u + 'px', height: 60 * u + 'px', marginTop: -30 * u + 'px', borderRadius: '50%', background: cores[i] });
      el('i', null, b, { position: 'absolute', left: 100 * u + 'px', top: '34%', width: '50%', height: 14 * u + 'px', borderRadius: 7 * u + 'px', background: rgba(X.pal.texto, 0.5) });
      el('i', null, b, { position: 'absolute', left: 100 * u + 'px', top: '58%', width: '32%', height: 12 * u + 'px', borderRadius: 6 * u + 'px', background: rgba(X.pal.texto, 0.25) });
    }
    el('div', null, pai, { position: 'absolute', left: '50%', top: h * 0.62 + 'px', transform: 'translate(-50%,-50%)', padding: `${22 * u}px ${48 * u}px`, borderRadius: '999px', background: X.pal.destaque, color: X.pal.sobreDestaque, fontFamily: X.fTit, fontWeight: 800, fontSize: 36 * u + 'px', whiteSpace: 'nowrap', boxShadow: `0 10px 30px ${rgba(X.pal.destaque, 0.4)}` }, esc(cortaPal(CENAS.find((x) => x.modelo === 'cta')?.dados?.botao || 'Começar', 3)));
  },
  quadro(S, lt, c) {
    const A = X.area, u = X.u;
    if (S.chip) { const p = mola(lt - 0.2, 11, 14); pos(S.chip, A.cx, S.yC + Math.sin(lt * 1.6) * 5 * u, { s: cl(p, 0, 1.2), a: cl(p * 2) }); }
    const p = mola(lt - S.tIn, 7, 11);
    const ry = (1 - cl(p)) * -18 + Math.sin(lt * 0.8) * 4, rx = (1 - cl(p)) * 22 + Math.cos(lt * 0.7) * 2.5;
    const dy = (1 - p) * H * 0.5 + Math.sin(lt * 1.3) * 10 * u;
    S.dev.style.transform = `translate(${A.cx}px,${S.yD + dy}px) translate(-50%,-50%) perspective(${1600 * u}px) rotateX(${rx}deg) rotateY(${ry}deg)`;
    S.dev.style.opacity = cl(p * 3);
    // zoom no ponto de foco, com leve deriva depois
    const z = lerp(1, S.z, eio(pr(lt, S.tZoom, S.tZoom + 0.7)));
    const fx = S.foco[0] * S.vw, fy = S.foco[1] * S.vh;
    const dr = pr(lt, S.tZoom + 0.7, c.dur) * 20 * u;
    const tx = S.vw / 2 - fx * z, ty = S.vh / 2 - fy * z;
    const k = eio(pr(lt, S.tZoom, S.tZoom + 0.7));
    S.cam.style.transform = `translate(${lerp(0, tx, k) - dr}px,${lerp(0, ty, k)}px) scale(${z})`;
    // ponto de foco na tela (aproximado, sem a rotação 3D que já assentou no clique)
    const ox = A.cx - S.fw / 2 + S.bordaDev, oy = S.yD + dy - S.fh / 2 + S.bordaDev + S.barra;
    const px = ox + lerp(fx, S.vw / 2, k) - (k > 0 ? dr * 0 : 0), py = oy + lerp(fy, S.vh / 2, k);
    quadroCursor(S.cur, lt, S.tClique - 0.75, [A.x1 + 40 * u, A.y1], [px, py], S.tClique, u);
    if (lt > S.tClique + 1.0) S.cur.style.opacity = cl(1 - (lt - S.tClique - 1.0) * 4);
    quadroRipple(S.rip, lt, S.tClique, px, py, u);
  },
};
const cortaPal = (s, n) => String(s || '').split(/\s+/).slice(0, n).join(' ');

// ---------- número/estatística que sobe
M.numero = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    S.valor = Number(String(d.valor ?? 0).replace(/\./g, '').replace(',', '.')) || 0;
    S.casas = Math.max(0, Math.min(2, Number(d.casas) || (String(d.valor).includes(',') ? 1 : 0)));
    S.pre = d.prefixo || ''; S.suf = d.sufixo || '';
    const R = Math.min(A.w, A.h) * 0.36;
    S.R = R;
    const ehPct = /%/.test(S.suf);
    S.frac = ehPct ? cl(S.valor / 100) : 1;
    const esp = 22 * u, circ = 2 * Math.PI * (R - esp);
    S.circ = circ;
    S.svg = el('div', 'a', raiz, { width: R * 2 + 'px', height: R * 2 + 'px' }, `<svg width="${R * 2}" height="${R * 2}" viewBox="0 0 ${R * 2} ${R * 2}" style="overflow:visible"><circle cx="${R}" cy="${R}" r="${R - esp}" fill="none" stroke="${rgba(X.pal.texto, 0.1)}" stroke-width="${esp}"/><circle class="arco" cx="${R}" cy="${R}" r="${R - esp}" fill="none" stroke="${X.pal.destaque}" stroke-width="${esp}" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ}" transform="rotate(-90 ${R} ${R})"/></svg>`);
    S.arco = S.svg.querySelector('.arco');
    S.num = el('div', 'a', raiz, { fontFamily: X.fTit, fontWeight: X.pesoTit, color: X.pal.texto, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.03em' });
    S.fmt = (v) => S.pre + v.toLocaleString('pt-BR', { minimumFractionDigits: S.casas, maximumFractionDigits: S.casas }) + S.suf;
    S.num.textContent = S.fmt(S.valor);
    let fs = 220 * u; S.num.style.fontSize = fs + 'px';
    while (S.num.offsetWidth > R * 1.62 && fs > 60 * u) { fs -= 4; S.num.style.fontSize = fs + 'px'; }
    S.rot = d.rotulo ? texto(raiz, d.rotulo, { larg: A.w * 0.9, max: 56 * u, min: 30 * u, linhas: 2, fonte: X.fCorpo, peso: X.pesoCorpo, cor: X.pal.texto2 }) : null;
    const hR = S.rot ? S.rot.offsetHeight + 40 * u : 0;
    S.y = A.cy - hR / 2; S.yR = S.y + R + 40 * u + (S.rot ? S.rot.offsetHeight / 2 : 0);
    S.t0 = 0.3; S.t1 = Math.min(c.dur - 0.9, S.t0 + Math.max(1.0, (c.dur - 0.8) * 0.55));
    S.anel = anel(raiz, X.pal.destaque, 12 * u); S.est = estilhacos(raiz, 16, [X.pal.a, X.pal.b, X.pal.c], 20 * u);
    // tiques ficam mais espaçados quando a contagem desacelera
    for (let i = 1; i <= 12; i++) { const f = i / 13; const p = -Math.log2(1 - f) / 10; som(c, S.t0 + p * (S.t1 - S.t0), 'tick'); }
    som(c, S.t1, 'impacto'); som(c, S.t1 + 0.03, 'ding');
    return S;
  },
  quadro(S, lt, c) {
    const A = X.area, u = X.u;
    const p = expo(pr(lt, S.t0, S.t1));
    const vin = mola(lt - 0.05, 9, 12);
    const v = S.valor * p;
    S.num.textContent = S.fmt(S.casas ? v : Math.round(v));
    const bump = lt > S.t1 ? 1 + 0.18 * Math.exp(-(lt - S.t1) * 8) * Math.cos((lt - S.t1) * 16) : 1 + (lt > S.t0 ? 0.015 * Math.sin(lt * 40) * (1 - p) : 0);
    pos(S.num, A.cx + (lt < S.t1 ? noise(lt * 30) * 3 * u * (1 - p) : 0), S.y + Math.sin(lt * 1.6) * 5 * u, { s: cl(vin, 0, 1.2) * bump, a: cl(vin * 2) });
    pos(S.svg, A.cx, S.y, { s: cl(vin, 0, 1.15), r: Math.sin(lt * 0.6) * 4, a: cl(vin * 2) });
    S.arco.setAttribute('stroke-dashoffset', String(S.circ * (1 - S.frac * p)));
    quadroAnel(S.anel, lt, S.t1, A.cx, S.y, S.R * 3.2, 12 * u);
    quadroEstilhacos(S.est, lt, S.t1, A.cx, S.y, S.R * 1.35);
    if (S.rot) { const q = mola(lt - S.t0 - 0.25, 12, 12); pos(S.rot, A.cx, S.yR + (1 - q) * 40 * u + Math.sin(lt * 1.3) * 4 * u, { a: cl(q * 1.6) }); }
  },
};

// ---------- comparação antes × depois
M.comparacao = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    const lado = X.fmt === 'h';
    const gap = 70 * u;
    const pw = lado ? (A.w - gap) / 2 : A.w * 0.92;
    const ph = lado ? A.h * 0.86 : (A.h - gap) / 2;
    const fazer = (info, bom) => {
      const p = el('div', 'cartao', raiz, { width: pw + 'px', height: ph + 'px', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', padding: `${26 * u}px ${36 * u}px`, gap: 16 * u + 'px' });
      estiloCartao(p, bom);
      if (!bom) { p.style.background = mix(X.pal.cartao, '#808080', X.escuro ? 0.08 : 0.12); p.style.boxShadow = 'none'; }
      el('div', null, p, { padding: `${8 * u}px ${24 * u}px`, borderRadius: '999px', background: bom ? X.pal.destaque : rgba(X.pal.texto, 0.14), color: bom ? X.pal.sobreDestaque : X.pal.texto2, fontFamily: X.fTit, fontWeight: X.pesoTit, fontSize: 36 * u + 'px', textTransform: X.caixaTit ? 'uppercase' : 'none', whiteSpace: 'nowrap' }, esc(info.titulo || (bom ? 'Depois' : 'Antes')));
      const its = (info.itens || []).slice(0, 4).map((t) => {
        const ln = el('div', null, p, { display: 'flex', alignItems: 'center', gap: 18 * u + 'px', width: '100%' });
        const ic = el('div', 'icone', ln, { width: 58 * u + 'px', height: 58 * u + 'px', background: bom ? rgba(X.pal.destaque, 0.18) : rgba('#FF5E57', 0.15) }, svgIcone(bom ? 'check' : 'x', bom ? X.pal.destaque : '#FF6B5E', 3));
        const tx = texto(ln, t, { larg: pw - 160 * u, max: 44 * u, min: 26 * u, linhas: 2, fonte: X.fCorpo, peso: X.pesoCorpo, cor: bom ? X.pal.texto : X.pal.texto2, alt: 1.1, centro: false });
        tx.style.position = 'relative'; tx.style.transform = 'none';
        return { ln, ic };
      });
      return { p, its };
    };
    S.an = fazer(d.antes || {}, false); S.dp = fazer(d.depois || {}, true);
    S.pA = lado ? [A.cx - pw / 2 - gap / 2, A.cy] : [A.cx, A.y0 + ph / 2];
    S.pD = lado ? [A.cx + pw / 2 + gap / 2, A.cy] : [A.cx, A.y1 - ph / 2];
    S.vs = el('div', 'a icone', raiz, { width: 120 * u + 'px', height: 120 * u + 'px', background: X.pal.b, boxShadow: `0 0 0 ${10 * u}px ${X.pal.fundo}` }, svgIcone('seta', lum(X.pal.b) > 0.45 ? '#15151c' : '#fff', 3));
    S.vsPos = [A.cx, lado ? A.cy : A.y0 + ph + gap / 2]; S.lado = lado;
    const ta = d.antes?.itens || [], tb = d.depois?.itens || [];
    const tempos = alinhar([...ta, d.depois?.titulo || 'depois', ...tb], c, 0.4, null, 0.7);
    S.tA = 0.15; S.tAi = tempos.slice(0, ta.length).map((t, i) => Math.max(t, S.tA + 0.3 + i * 0.25));
    S.tD = Math.max(tempos[ta.length], (S.tAi.at(-1) || 0.6) + 0.35);
    S.tDi = tempos.slice(ta.length + 1).map((t, i) => Math.max(t, S.tD + 0.3 + i * 0.22));
    som(c, S.tA, 'whooshLeve'); S.tAi.forEach((t) => som(c, t, 'errado'));
    som(c, S.tD - 0.15, 'whoosh'); som(c, S.tD, 'impacto'); S.tDi.forEach((t) => som(c, t, 'pop'));
    return S;
  },
  quadro(S, lt, c) {
    const u = X.u;
    const pa = mola(lt - S.tA, 11, 13); const dim = eo(pr(lt, S.tD, S.tD + 0.4));
    pos(S.an.p, S.pA[0] + (S.lado ? (1 - pa) * -W * 0.5 : 0), S.pA[1] + (S.lado ? 0 : (1 - pa) * -H * 0.4) + Math.sin(lt * 1.3) * 4 * u, { s: lerp(1, 0.95, dim), r: (1 - cl(pa)) * -4, a: (lt >= S.tA ? 1 : 0) * lerp(1, 0.6, dim) });
    S.an.its.forEach((x, i) => { const q = mola(lt - S.tAi[i], 12, 14); x.ln.style.opacity = lt >= S.tAi[i] ? cl(q * 2) : 0; x.ln.style.transform = `translateX(${(1 - q) * -40 * u}px)`; x.ic.style.transform = `scale(${cl(q, 0, 1.25)}) rotate(${Math.sin(lt * 9 + i) * (lt < S.tAi[i] + 0.4 ? 8 : 0)}deg)`; });
    const pd = mola(lt - S.tD);
    pos(S.dp.p, S.pD[0] + (S.lado ? (1 - pd) * W * 0.5 : 0), S.pD[1] + (S.lado ? 0 : (1 - pd) * H * 0.4) + Math.sin(lt * 1.3 + 2) * 4 * u, { s: lerp(0.9, 1, cl(pd)) * (1 + 0.02 * Math.sin(lt * 2.4) * dim), r: (1 - cl(pd)) * 4, a: lt >= S.tD ? 1 : 0 });
    S.dp.its.forEach((x, i) => { const q = mola(lt - S.tDi[i]); x.ln.style.opacity = lt >= S.tDi[i] ? cl(q * 2) : 0; x.ln.style.transform = `translateX(${(1 - q) * 50 * u}px)`; x.ic.style.transform = `scale(${cl(q, 0, 1.3)})`; });
    const pv = mola(lt - S.tD + 0.1, 9, 14);
    pos(S.vs, S.vsPos[0], S.vsPos[1] + Math.sin(lt * 2) * 6 * u, { s: cl(pv, 0, 1.3), r: (1 - cl(pv)) * 180 + (S.lado ? 0 : 90), a: lt >= S.tD - 0.1 ? 1 : 0 });
  },
};

// ---------- depoimento em balão
M.depoimento = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    const bw = A.w * 0.9;
    S.bal = el('div', 'a', raiz, { width: bw + 'px', padding: `${70 * u}px ${54 * u}px ${54 * u}px`, transformOrigin: '12% 100%' });
    estiloCartao(S.bal, true);
    S.bal.style.position = 'absolute';
    S.aspas = el('div', null, S.bal, { position: 'absolute', left: 34 * u + 'px', top: -36 * u + 'px', fontFamily: 'Georgia, serif', fontSize: 200 * u + 'px', lineHeight: 1, color: X.pal.destaque, fontWeight: 700 }, '“');
    S.tx = texto(S.bal, d.texto || c.fala, { larg: bw - 108 * u, max: 60 * u, min: 32 * u, linhas: 6, fonte: X.fCorpo, peso: X.pesoCorpo, cor: X.pal.texto, alt: 1.2, centro: false });
    S.tx.style.position = 'relative'; S.tx.style.transform = 'none';
    S.cauda = el('div', null, S.bal, { position: 'absolute', left: 80 * u + 'px', bottom: -34 * u + 'px', width: 60 * u + 'px', height: 60 * u + 'px', background: X.pal.cartao, transform: 'rotate(45deg)', borderRight: S.bal.style.border, borderBottom: S.bal.style.border });
    const ini = String(d.autor || 'Cliente').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    S.av = el('div', 'a icone', raiz, { width: 120 * u + 'px', height: 120 * u + 'px', background: `linear-gradient(135deg, ${X.pal.b}, ${X.pal.c})`, fontFamily: X.fTit, fontWeight: 800, fontSize: 46 * u + 'px', color: lum(X.pal.b) > 0.45 ? '#15151c' : '#fff' }, esc(ini));
    S.nome = el('div', 'a', raiz, { fontFamily: X.fCorpo, fontWeight: X.pesoCorpo, fontSize: 40 * u + 'px', color: X.pal.texto, whiteSpace: 'nowrap' }, esc(d.autor || ''));
    const nE = cl(Number(d.estrelas) || 5, 0, 5);
    S.est = Array.from({ length: nE }, () => el('div', 'a', raiz, { width: 54 * u + 'px', height: 54 * u + 'px' }, `<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="${IC.estrela.match(/d="([^"]+)"/)[1]}" fill="#FFC531" stroke="#E0A100" stroke-width="1"/></svg>`));
    const hB = S.bal.offsetHeight;
    S.yB = A.cy - 70 * u; S.yAv = S.yB + hB / 2 + 110 * u;
    S.xAv = A.x0 + A.w * 0.05 + 60 * u + 20 * u;
    S.tB = 0.2;
    S.tw = alinhar(S.tx.ws.map((w) => w.textContent), c, 0.5, null, 0.45);
    S.tE = S.tB + 0.45;
    som(c, S.tB, 'pop'); S.est.forEach((_, i) => som(c, S.tE + i * 0.12, 'estrela'));
    return S;
  },
  quadro(S, lt, c) {
    const A = X.area, u = X.u;
    const p = mola(lt - S.tB, 9, 13);
    const xB = A.cx;
    pos(S.bal, xB, S.yB + Math.sin(lt * 1.4) * 6 * u, { s: cl(p, 0, 1.2), r: (1 - cl(p)) * -6 + Math.sin(lt * 0.9) * 0.6, a: lt >= S.tB ? 1 : 0 });
    S.aspas.style.transform = `rotate(${Math.sin(lt * 2) * 5}deg) scale(${cl(mola(lt - S.tB - 0.15), 0, 1.3)})`;
    S.tx.ws.forEach((w, i) => { const dito = lt >= S.tw[i] - 0.03; w.style.opacity = dito ? 1 : 0.22; w.style.transform = dito ? `translateY(${-6 * u * Math.exp(-(lt - S.tw[i]) * 10)}px)` : 'none'; });
    const pa = mola(lt - S.tB - 0.3, 11, 14);
    pos(S.av, S.xAv, S.yAv + Math.sin(lt * 1.8) * 4 * u, { s: cl(pa, 0, 1.2) });
    const xN = S.xAv + 90 * u;
    S.nome.style.transform = `translate(${xN + (1 - pa) * 30 * u}px,${S.yAv - 28 * u}px) translate(0,-50%)`; S.nome.style.opacity = cl(pa * 1.5);
    S.est.forEach((e, i) => { const q = mola(lt - S.tE - i * 0.12, 9, 16); e.style.transform = `translate(${xN + i * 60 * u}px,${S.yAv + 18 * u}px) translate(0,-50%) rotate(${(1 - cl(q)) * 120}deg) scale(${cl(q, 0, 1.35) * (1 + 0.06 * Math.sin(lt * 3 + i))})`; e.style.opacity = lt >= S.tE + i * 0.12 ? 1 : 0; });
  },
};

// ---------- fechamento: CTA com botão pulsando
M.cta = {
  montar(c, raiz) {
    const A = X.area, u = X.u, d = c.dados;
    const S = {};
    const L = Math.min(A.w * 0.26, A.h * 0.18);
    S.L = L;
    S.raios = el('div', 'a', raiz, { width: A.w * 1.3 + 'px', height: A.w * 1.3 + 'px' }, `<svg viewBox="-100 -100 200 200" width="100%" height="100%">${Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2, b = a + 0.09; return `<path d="M0 0L${(Math.cos(a) * 100).toFixed(1)} ${(Math.sin(a) * 100).toFixed(1)}L${(Math.cos(b) * 100).toFixed(1)} ${(Math.sin(b) * 100).toFixed(1)}z" fill="${i % 2 ? X.pal.b : X.pal.a}"/>`; }).join('')}</svg>`);
    S.raios.style.opacity = 0;
    S.logo = logoEl(raiz, L);
    S.tit = texto(raiz, d.titulo || 'Experimente hoje', { larg: A.w * 0.92, max: 110 * u, min: 52 * u, linhas: 3, fonte: X.fTit, peso: X.pesoTit, cor: X.pal.texto, caixa: X.caixaTit, esp: X.espTit });
    S.bt = el('div', 'a', raiz, { padding: `${30 * u}px ${70 * u}px`, borderRadius: '999px', background: X.pal.destaque, color: X.pal.sobreDestaque, fontFamily: X.fTit, fontWeight: X.pesoTit, fontSize: 62 * u + 'px', whiteSpace: 'nowrap', textTransform: X.caixaTit ? 'uppercase' : 'none', boxShadow: `0 ${18 * u}px ${50 * u}px ${rgba(X.pal.destaque, 0.5)}`, border: X.tom === 'divertido' ? `${4 * u}px solid ${X.pal.texto}` : 'none' }, esc(d.botao || 'Saiba mais'));
    let fs = 62 * u; while (S.bt.offsetWidth > A.w * 0.9 && fs > 30 * u) { fs -= 2; S.bt.style.fontSize = fs + 'px'; }
    S.glow = el('div', 'a', raiz, { borderRadius: '999px', border: `${6 * u}px solid ${X.pal.destaque}`, opacity: 0 });
    S.site = d.site ? el('div', 'a', raiz, { fontFamily: X.fCorpo, fontWeight: X.pesoCorpo, fontSize: 46 * u + 'px', color: X.pal.texto, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 14 * u + 'px' }, `<span style="width:${50 * u}px;height:${50 * u}px;display:inline-block">${svgIcone(/^@/.test(d.site) ? 'chat' : 'mundo', X.pal.destaque, 2.4)}</span><span class="st"></span><i class="caret" style="background:${X.pal.destaque}"></i>`) : null;
    if (S.site) { S.stEl = S.site.querySelector('.st'); S.caret = S.site.querySelector('.caret'); S.stEl.textContent = d.site; S.wSite = S.site.offsetWidth; S.stEl.textContent = ''; }
    const hT = S.tit.offsetHeight, hB = S.bt.offsetHeight, hS = S.site ? 60 * u : 0;
    const tot = L + 40 * u + hT + 60 * u + hB + (S.site ? 50 * u + hS : 0);
    S.yL = A.cy - tot / 2 + L / 2; S.yT = S.yL + L / 2 + 40 * u + hT / 2; S.yB = S.yT + hT / 2 + 60 * u + hB / 2; S.yS = S.yB + hB / 2 + 50 * u + hS / 2;
    S.tw = alinhar(S.tit.ws.map((w) => w.textContent), c, 0.25);
    const tBot = alinhar([d.botao || ''], c, 0.5)[0];
    S.tL = 0.1;
    S.tB = Math.min(Math.max((S.tw.at(-1) || 0.5) + 0.25, Math.min(tBot, 0.8)), c.dur * 0.42);
    S.tC = Math.min(S.tB + 0.9, c.dur * 0.6);
    S.cur = cursor(raiz, u); S.rip = ripple(raiz, X.pal.sobreDestaque, u);
    S.est = estilhacos(raiz, 18, [X.pal.a, X.pal.b, X.pal.c, '#ffffff'], 20 * u);
    S.tS = S.tC + 0.2;
    som(c, S.tL, 'pop'); som(c, S.tB, 'slam'); som(c, S.tC, 'clique'); som(c, S.tC + 0.04, 'final');
    if (S.site) { const n = d.site.length; for (let i = 0; i < n; i += 2) som(c, S.tS + i / 16, 'tecla'); }
    return S;
  },
  quadro(S, lt, c) {
    const A = X.area, u = X.u, d = c.dados;
    const pr_ = mola(lt - S.tB + 0.1, 6, 8);
    pos(S.raios, A.cx, S.yB, { s: cl(pr_, 0, 1.1), r: lt * 12, a: 0.13 * cl(pr_) });
    const pl = mola(lt - S.tL, 10, 14);
    pos(S.logo, A.cx, S.yL + Math.sin(lt * 1.6) * 6 * u, { s: cl(pl, 0, 1.25), r: Math.sin(lt * 1.2) * 3 });
    S.tit.ws.forEach((w, i) => { const p = mola(lt - S.tw[i] + 0.04); w.style.opacity = lt >= S.tw[i] - 0.04 ? cl(p * 2) : 0; w.style.transform = `translateY(${(1 - p) * 50 * u}px) scale(${lerp(1.4, 1, cl(p, 0, 1.2))})`; });
    pos(S.tit, A.cx, S.yT + Math.sin(lt * 1.3) * 4 * u);
    // botão: entra, pulsa na batida, afunda no clique
    const pb = mola(lt - S.tB, 9, 15);
    const fase = ((lt - S.tB) % X.beat + X.beat) % X.beat;
    const pulso = lt > S.tB + 0.4 ? 0.05 * Math.exp(-fase * 7) : 0;
    const clique = lt >= S.tC && lt < S.tC + 0.5 ? -0.12 * Math.exp(-(lt - S.tC) * 9) * Math.cos((lt - S.tC) * 14) : 0;
    pos(S.bt, A.cx, S.yB, { s: cl(pb, 0, 1.3) * (1 + pulso + clique), r: (1 - cl(pb)) * -10, a: lt >= S.tB - 0.02 ? 1 : 0 });
    const gw = S.bt.offsetWidth, gh = S.bt.offsetHeight;
    if (lt > S.tB + 0.4) { const g = fase / X.beat; Object.assign(S.glow.style, { width: gw + 'px', height: gh + 'px' }); pos(S.glow, A.cx, S.yB, { s: 1 + g * 0.35, a: (1 - g) * 0.55 }); } else S.glow.style.opacity = 0;
    quadroCursor(S.cur, lt, S.tC - 0.75, [A.x1 + 40 * u, A.y1 + 100 * u], [A.cx + gw * 0.18, S.yB + gh * 0.15], S.tC, u);
    quadroRipple(S.rip, lt, S.tC, A.cx + gw * 0.18, S.yB + gh * 0.15, u);
    quadroEstilhacos(S.est, lt, S.tC, A.cx, S.yB, Math.max(gw, 300 * u) * 0.9);
    if (S.site) {
      const n = Math.floor(cl((lt - S.tS) * 16, 0, d.site.length));
      S.stEl.textContent = d.site.slice(0, n);
      S.caret.style.opacity = lt < S.tS ? 0 : (Math.floor(lt * 2.5) % 2 ? 0.2 : 1);
      const ps = mola(lt - S.tS + 0.15, 12, 12);
      S.site.style.transform = `translate(${A.cx - S.wSite / 2}px,${S.yS}px) translate(0,-50%) translateY(${(1 - ps) * 30 * u}px)`;
      S.site.style.opacity = lt >= S.tS - 0.15 ? cl(ps * 2) : 0;
    }
  },
};

// ============================================================ fundo, legenda, transições, Claquetinha
function montarFundo() {
  const f = el('div', 'a', palco, { width: W + 'px', height: H + 'px', background: X.pal.fundo, zIndex: 0 });
  const blobs = [X.pal.a, X.pal.b, X.pal.c].map((cor) => el('div', 'a', f, { width: Math.max(W, H) * 0.9 + 'px', height: Math.max(W, H) * 0.9 + 'px', borderRadius: '50%', background: `radial-gradient(closest-side, ${rgba(cor, X.escuro ? 0.34 : 0.4)}, ${rgba(cor, 0)})` }));
  const pontos = el('div', 'a', f, { width: W + 200 + 'px', height: H + 200 + 'px', left: '-100px', top: '-100px', backgroundImage: `radial-gradient(${rgba(X.pal.texto, X.escuro ? 0.08 : 0.1)} ${2 * X.u}px, transparent ${2 * X.u}px)`, backgroundSize: `${52 * X.u}px ${52 * X.u}px` });
  const FORMAS = ['<circle cx="50" cy="50" r="38" fill="none" stroke="C" stroke-width="12"/>', '<path d="M50 14v72M14 50h72" stroke="C" stroke-width="14" stroke-linecap="round"/>', '<circle cx="50" cy="50" r="30" fill="C"/>', '<path d="M50 12L88 80H12z" fill="none" stroke="C" stroke-width="11" stroke-linejoin="round"/>', '<path d="M10 55c13-20 27-20 40 0s27 20 40 0" fill="none" stroke="C" stroke-width="11" stroke-linecap="round"/>', '<rect x="18" y="18" width="64" height="64" rx="14" fill="none" stroke="C" stroke-width="11"/>'];
  const formas = Array.from({ length: 9 }, (_, i) => {
    const cor = [X.pal.a, X.pal.b, X.pal.c][i % 3];
    const tam = (60 + hash(i * 4.3) * 80) * X.u;
    const d = el('div', 'a', f, { width: tam + 'px', height: tam + 'px', opacity: X.tom === 'serio' ? 0.18 : 0.34 }, `<svg viewBox="0 0 100 100" width="100%" height="100%">${FORMAS[i % FORMAS.length].replace(/C/g, cor)}</svg>`);
    d.base = [hash(i * 9.1 + 1), hash(i * 5.7 + 2)]; d.prof = 0.4 + hash(i * 2.2) * 0.8; d.tam = tam;
    return d;
  });
  const vinheta = el('div', 'a', f, { width: W + 'px', height: H + 'px', background: X.escuro ? 'radial-gradient(ellipse at 50% 45%, transparent 45%, rgba(0,0,0,.5))' : 'radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(0,0,0,.08))' });
  vinheta.style.transform = 'none';
  return { f, blobs, pontos, formas };
}
function quadroFundo(lt, k) {
  const { blobs, pontos, formas } = FUNDO;
  blobs.forEach((b, i) => {
    const bx = (0.2 + 0.6 * hash(k * 7 + i * 3 + 1)) * W, by = (0.15 + 0.7 * hash(k * 5 + i * 11 + 2)) * H;
    pos(b, bx + noise(lt * 0.35 + i * 10 + k) * W * 0.12, by + noise(lt * 0.3 + i * 20 + k) * H * 0.08, { s: 1 + 0.08 * Math.sin(lt * 0.8 + i) });
  });
  const g = 52 * X.u;
  pontos.style.transform = `translate(${((lt * 14 + k * 17) % g).toFixed(2)}px,${((lt * 22 + k * 11) % g).toFixed(2)}px)`;
  formas.forEach((d, i) => {
    const sp = 40 * d.prof * X.u;
    const y = ((d.base[1] * (H + 300) - lt * sp - k * 90) % (H + 300) + H + 300) % (H + 300) - 150;
    const x = d.base[0] * W + Math.sin(lt * 0.7 + i) * 30 * X.u;
    pos(d, x, y, { r: lt * (i % 2 ? 22 : -18) + i * 40, s: d.prof });
  });
}

// legenda palavra por palavra, no terço de baixo, longe dos 12% da direita
function montarLegenda(c) {
  const toks = String(c.fala || '').split(/\s+/).filter(Boolean);
  const words = []; let k = 0;
  for (const p of c.palavras || []) { const n = Math.max(1, String(p.w).split(/\s+/).length); words.push({ txt: toks.slice(k, k + n).join(' ') || p.w, t: p.t, e: p.t + p.d }); k += n; }
  if (k < toks.length && words.length) words.at(-1).txt += ' ' + toks.slice(k).join(' ');
  const ch = []; let cur = [], chars = 0;
  words.forEach((w) => { if (cur.length && chars + w.txt.length > 18) { ch.push(cur); cur = []; chars = 0; } cur.push(w); chars += w.txt.length + 1; if (/[.,:!?;]$/.test(w.txt) || cur.length >= 3) { ch.push(cur); cur = []; chars = 0; } });
  if (cur.length) ch.push(cur);
  ch.forEach((x, i) => { x.t = x[0].t - 0.06; x.end = ch[i + 1] ? ch[i + 1][0].t - 0.06 : Math.min(x.at(-1).e + 0.35, c.dur - 0.05); });
  return ch;
}
let capKey = '';
function quadroLegenda(c, lt) {
  const x = c.cap.find((x) => lt >= x.t && lt < x.end);
  if (!x || D.semLegenda) { CAP.innerHTML = ''; capKey = ''; return; }
  const key = c.k + ':' + x.t;
  const u = X.u;
  if (key !== capKey) {
    const fundo = X.tom === 'divertido' ? `background:#fff;border:${4 * u}px solid #15151c;box-shadow:${6 * u}px ${7 * u}px 0 #15151c;color:#15151c` : `background:${rgba(X.escuro ? '#0A0B0C' : '#ffffff', X.escuro ? 0.78 : 0.88)};color:${X.pal.texto}`;
    CAP.innerHTML = `<span class="ln" style="padding:${14 * u}px ${28 * u}px ${18 * u}px;border-radius:${26 * u}px;font-family:${X.fCap};font-weight:${X.pesoCap};font-size:${X.tamCap}px;letter-spacing:-0.01em;${fundo}">${x.map((w) => `<span class="w" style="margin:0 ${13 * u}px">${esc(w.txt)}</span>`).join('')}</span>`;
    capKey = key;
  }
  const ln = CAP.firstChild; const p = mola(lt - x.t, 12, 18);
  ln.style.transform = `translateY(${(1 - p) * 30 * u}px) scale(${0.9 + 0.1 * p})`; ln.style.opacity = cl(p * 2);
  const ativa = X.tom === 'divertido' ? X.pal.a : X.pal.destaque;
  CAP.querySelectorAll('.w').forEach((e, i) => {
    const w = x[i]; const at = lt >= w.t - 0.03 && (i === x.length - 1 || lt < x[i + 1].t - 0.03);
    const dito = lt >= w.t - 0.03;
    e.style.color = at ? ativa : dito ? '' : (X.tom === 'divertido' ? 'rgba(21,21,28,.4)' : rgba(X.pal.texto, 0.42));
    e.style.transform = `scale(${at ? 1 + 0.09 * Math.exp(-(lt - w.t) * 9) : 1})`;
  });
}

// transição na batida: a saída da cena k e a entrada da k+1 usam o mesmo tipo
const TE = 0.42, TS = 0.3;
function quadroTransicao(c, lt) {
  let tx = 0, sc = 1, bl = 0, op = 1;
  const corte = CORT;
  corte.style.webkitMaskImage = corte.style.maskImage = 'none';
  corte.style.background = 'transparent';
  for (const b of corte.barras) b.style.opacity = 0;
  let cort = false;
  const R = Math.hypot(W, H) * 0.6;
  // entrada
  if (c.k > 0 && lt < TE) {
    const p = pr(lt, 0, TE), tipo = c.entra;
    if (tipo === 'empurrar') { tx = W * 0.5 * (1 - expo(p)); bl = 22 * (1 - p); }
    else if (tipo === 'zoom') { sc = lerp(1.35, 1, expo(p)); bl = 20 * (1 - p); }
    else if (tipo === 'circulo') { const r = R * eo(p); corte.style.background = X.pal.a; const m = `radial-gradient(circle at 50% 45%, transparent ${r}px, #000 ${r + 1}px)`; corte.style.webkitMaskImage = corte.style.maskImage = m; cort = true; sc = lerp(1.12, 1, eo(p)); }
    else if (tipo === 'faixas') { corte.barras.forEach((b, i) => { const q = eo(pr(lt, i * 0.04, TE - 0.08 + i * 0.03)); b.style.opacity = 1; b.style.transform = `translate(${-W * 0.3 + q * W * 1.6}px, ${i * H / 4 - H * 0.02}px) skewX(-14deg)`; }); cort = true; }
    else if (tipo === 'suave') { op = eo(p); sc = lerp(1.06, 1, eo(p)); bl = 10 * (1 - p); }
  }
  // saída
  const s0 = c.dur - TS;
  if (c.k < CENAS.length - 1 && lt >= s0) {
    const q = pr(lt, s0, c.dur), tipo = CENAS[c.k + 1].entra;
    if (tipo === 'empurrar') { tx = -W * 0.5 * backIn(q, 1.4); bl = 22 * q; }
    else if (tipo === 'zoom') { sc = lerp(1, 1.6, ei(q)); bl = 22 * q; }
    else if (tipo === 'circulo') { const r = R * ei(q); corte.style.background = X.pal.a; const m = `radial-gradient(circle at 50% 45%, #000 ${r}px, transparent ${r + 1}px)`; corte.style.webkitMaskImage = corte.style.maskImage = m; cort = true; sc = lerp(1, 0.94, q); }
    else if (tipo === 'faixas') { corte.barras.forEach((b, i) => { const k = ei(pr(lt, s0 + i * 0.03, c.dur - 0.06 + i * 0.015)); b.style.opacity = 1; b.style.transform = `translate(${-W * 1.6 + k * W * 1.3}px, ${i * H / 4 - H * 0.02}px) skewX(-14deg)`; }); cort = true; }
    else if (tipo === 'suave') { op = 1 - eo(q) * 0.85; bl = 8 * q; }
  }
  corte.style.opacity = cort ? 1 : 0;
  // empurrão de câmera contínuo (nada fica parado)
  const push = 1 + 0.035 * pr(lt, 0, c.dur);
  c.cam.style.transform = `translateX(${tx}px) scale(${sc * push})`;
  c.cam.style.filter = bl > 0.4 ? `blur(${bl.toFixed(1)}px)` : 'none';
  c.cam.style.opacity = op;
  // clarão curto no corte
  FLASH.style.opacity = c.k > 0 && lt < 0.08 && X.tom !== 'luxo' && X.tom !== 'serio' ? 0.09 * (1 - lt / 0.08) : 0;
}

// Claquetinha apresentadora: no canto, fala junto com a narração e bate a claquete nos cortes
const OLHOS = [{ x: 32.67, y: 54.15 }, { x: 51.08, y: 54.15 }], OL = 5.6, OA = 9.2;
function montarMascote() {
  const d = el('div', 'mq', palco);
  d.innerHTML = `<div class="mb"><img src="${D.mascote.corpo}"><div class="ey">${OLHOS.map((o) => `<i style="left:${o.x - OL / 2}%;top:${o.y - OA / 2}%;width:${OL}%;height:${OA}%"></i>`).join('')}</div><img class="tp" src="${D.mascote.tampa}"></div>`;
  return d;
}
function quadroMascote(c, lt) {
  const m = MQ; const u = X.u;
  const tam = X.mq.tam;
  // tampa: abre na antecipação antes do corte e bate; "fala" com a narração
  let tampa = 0;
  const ultimo = c.k === CENAS.length - 1;
  if (!ultimo && lt > c.dur - 0.34) { const p = pr(lt, c.dur - 0.34, c.dur - 0.06); tampa = lt < c.dur - 0.06 ? -22 * eo(p) : -22 + 37 * ei(pr(lt, c.dur - 0.06, c.dur)); }
  else if (c.k > 0 && lt < 0.7) tampa = 15 * Math.exp(-lt * 7) * Math.cos(lt * 13);
  else { const w = (c.palavras || []).find((w) => lt >= w.t && lt < w.t + w.d + 0.05); if (w) tampa = -6 - 12 * Math.abs(Math.sin((lt - w.t) / Math.max(0.12, w.d) * Math.PI)); }
  const sq = c.k > 0 && lt < 0.6 ? Math.exp(-lt * 9) * Math.cos(lt * 20) : 0;
  const fase = (lt % X.beat) / X.beat;
  const pulo = ultimo && c.S.tC ? Math.max(0, Math.sin(pr(lt, c.S.tC - 0.35, c.S.tC + 0.35) * Math.PI)) * 120 * u : 0;
  const entra = c.k === 0 ? mola(lt - 0.15, 8, 12) : 1;
  const x = X.mq.x + noise(lt * 0.6 + c.k) * 6 * u, y = X.mq.y - Math.abs(Math.sin(fase * Math.PI)) * 10 * u - pulo + (1 - cl(entra)) * -300 * u;
  Object.assign(m.style, { width: tam + 'px', height: tam + 'px', transform: `translate(${x - tam / 2}px,${y - tam / 2}px) rotate(${noise(lt * 0.5 + 3) * 4 + (pulo ? Math.sin(lt * 12) * 6 : 0)}deg) scale(${cl(entra, 0, 1.2)})`, opacity: 1 });
  m.querySelector('.mb').style.transform = `scale(${1 + 0.1 * sq},${1 - 0.1 * sq})`;
  m.querySelector('.tp').style.transform = `rotate(${tampa}deg)`;
  const pisca = [1.3, 3.4, 5.1].some((b) => lt > b && lt < b + 0.16) ? 0.15 : 1;
  m.querySelector('.ey').style.transform = `translate(${noise(lt * 1.1) * 4 + 3}%,${noise(lt + 7) * 2}%)`;
  const feliz = ultimo && c.S.tC && lt > c.S.tC;
  for (const e of m.querySelectorAll('.ey i')) { e.style.transform = `scaleY(${pisca * (feliz ? 0.55 : 1)})`; e.style.borderRadius = feliz ? '50% 50% 40% 40% / 30% 30% 70% 70%' : '50%'; }
}

// ============================================================ montagem e relógio
let W = 1080, H = 1920;
window.montar = async function montar(dados) {
  D = dados; W = D.W; H = D.H;
  palco.innerHTML = ''; CENAS.length = 0; EVENTOS.length = 0; atual = -1; capKey = '';
  Object.assign(palco.style, { width: W + 'px', height: H + 'px' });
  document.body.style.width = W + 'px'; document.body.style.height = H + 'px';
  // fontes do app
  const base = D.fontes || '../../web/fonts/';
  const FONTES = [['Inter', 'inter', '400 900'], ['Bricolage Grotesque', 'bricolage', '200 800'], ['Luckiest Guy', 'luckiestguy', '400'], ['Montserrat', 'montserrat', '100 900'], ['Nunito', 'nunito900', '900'], ['Cinzel', 'cinzel', '400 900'], ['Anton', 'anton', '400']];
  await Promise.all(FONTES.map(async ([n, a, p]) => { try { const f = new FontFace(n, `url(${base}${a}.woff2)`, { weight: p }); await f.load(); document.fonts.add(f); } catch { /* fonte do sistema */ } }));
  // tom → estilo
  const tom = ['animado', 'serio', 'divertido', 'luxo'].includes(D.tom) ? D.tom : 'animado';
  const fmt = W > H * 1.2 ? 'h' : H > W * 1.2 ? 'v' : 'q';
  const u = Math.min(W, H) / 1080;
  const [a, b, c3] = [D.paleta?.[0] || '#58CC02', D.paleta?.[1] || '#1CB0F6', D.paleta?.[2] || D.paleta?.[1] || '#FFC800'];
  const escuro = tom !== 'divertido';
  const fundo = escuro ? mix(a, tom === 'luxo' ? '#070605' : tom === 'serio' ? '#070a12' : '#07080c', tom === 'luxo' ? 0.93 : 0.87) : mix(a, '#ffffff', 0.86);
  const textoC = escuro ? '#F6F6F3' : '#16161D';
  const destaque = [a, b, c3].sort((x, y) => contraste(y, fundo) - contraste(x, fundo))[0];
  const pal = {
    a, b, c: c3, fundo, fundo2: escuro ? mix(fundo, '#ffffff', 0.05) : mix(fundo, '#ffffff', 0.6), texto: textoC, texto2: escuro ? 'rgba(246,246,243,.74)' : 'rgba(22,22,29,.72)',
    cartao: escuro ? mix(fundo, '#ffffff', 0.075) : '#ffffff', cartao2: escuro ? mix(fundo, '#ffffff', 0.11) : mix(fundo, '#ffffff', 0.5),
    borda: escuro ? mix(fundo, '#ffffff', 0.17) : '#16161D', destaque,
    sobreA: lum(a) > 0.45 ? '#15151c' : '#ffffff', sobreDestaque: lum(destaque) > 0.45 ? '#15151c' : '#ffffff',
  };
  const TIPO = {
    animado: { fTit: '"Bricolage Grotesque", Inter, sans-serif', pesoTit: 800, fCorpo: 'Inter, sans-serif', pesoCorpo: 700, mola: { k: 10, w: 16 }, caixa: false, esp: -0.02, trans: ['empurrar', 'circulo', 'zoom', 'faixas'] },
    divertido: { fTit: '"Luckiest Guy", "Nunito", sans-serif', pesoTit: 400, fCorpo: 'Nunito, sans-serif', pesoCorpo: 900, mola: { k: 8, w: 18 }, caixa: true, esp: 0.01, trans: ['circulo', 'faixas', 'empurrar', 'zoom'] },
    serio: { fTit: 'Montserrat, Inter, sans-serif', pesoTit: 800, fCorpo: 'Inter, sans-serif', pesoCorpo: 600, mola: { k: 13, w: 12 }, caixa: false, esp: -0.02, trans: ['empurrar', 'zoom', 'suave'] },
    luxo: { fTit: 'Cinzel, Georgia, serif', pesoTit: 700, fCorpo: 'Montserrat, sans-serif', pesoCorpo: 500, mola: { k: 7, w: 9 }, caixa: true, esp: 0.06, trans: ['suave', 'zoom'] },
  }[tom];
  MOLA = TIPO.mola;
  // 9:16: conteúdo dentro da faixa segura comum de Shorts/Reels/TikTok (y 14–65 %, x 8–84 %);
  // legenda no começo do terço de baixo, longe dos 12 % da direita
  const capY = fmt === 'v' ? 0.665 * H : fmt === 'q' ? 0.8 * H : 0.79 * H;
  const area = fmt === 'v' ? { x0: 0.08 * W, x1: 0.84 * W, y0: 0.14 * H, y1: 0.645 * H } : { x0: 0.05 * W, x1: 0.95 * W, y0: 0.07 * H, y1: (fmt === 'q' ? 0.75 : 0.745) * H };
  const mq = D.mascote ? { tam: (fmt === 'v' ? 180 : 170) * u } : null;
  if (mq) {
    if (fmt === 'v') { mq.x = 0.13 * W; mq.y = 0.075 * H; area.y0 = 0.16 * H; }
    else if (fmt === 'q') { mq.x = 0.1 * W; mq.y = 0.11 * H; area.y0 = 0.2 * H; }
    else { mq.x = 0.075 * W; mq.y = 0.15 * H; area.x0 = 0.16 * W; }
  }
  Object.assign(area, { w: area.x1 - area.x0, h: area.y1 - area.y0, cx: (area.x0 + area.x1) / 2, cy: (area.y0 + area.y1) / 2 });
  X = { tom, fmt, u, escuro, pal, area, mq, beat: D.beat || 0.5, ...TIPO, caixaTit: TIPO.caixa, espTit: TIPO.esp,
    fCap: TIPO.fCorpo, pesoCap: tom === 'divertido' ? 900 : 800, tamCap: (fmt === 'v' ? 66 : 54) * u,
    cap: { y: capY, x0: 0.06 * W, x1: (fmt === 'v' ? 0.84 : 0.86) * W } };
  FUNDO = montarFundo();
  // cenas
  (D.cenas || []).forEach((c, k) => {
    const raiz = el('div', 'cena', palco, { width: W + 'px', height: H + 'px', display: 'none', zIndex: 10 });
    const cam = el('div', 'cam', raiz, { width: W + 'px', height: H + 'px' });
    const cena = { ...c, k, raiz, cam, entra: k > 0 ? TIPO.trans[(k - 1) % TIPO.trans.length] : null, palavras: c.palavras || [], lead: c.lead ?? 0.3 };
    CENAS.push(cena);
  });
  // imagens antes de medir (o print define o tamanho do aparelho)
  const urls = [D.logo, ...Object.values(D.imagens || {}), D.mascote?.corpo, D.mascote?.tampa].filter(Boolean);
  D.dims = {};
  await Promise.all(urls.map((s) => new Promise((r) => { const im = new Image(); im.onload = () => { for (const [n, v] of Object.entries(D.imagens || {})) if (v === s) D.dims[n] = [im.naturalWidth, im.naturalHeight]; r(); }; im.onerror = r; im.src = s; })));
  for (const c of CENAS) {
    c.raiz.style.display = '';
    const mod = M[c.modelo] || M.gancho;
    c.S = mod.montar(c, c.cam);
    c.cap = montarLegenda(c);
    c.raiz.style.display = 'none';
    // whoosh antes do corte e batida no corte (o corte cai na batida da música)
    if (c.k > 0) { som(c, -0.3, 'whoosh'); som(c, 0, 'corte'); }
  }
  CORT = el('div', null, palco, { width: W + 'px', height: H + 'px' }); CORT.id = 'cortina';
  CORT.barras = [X.pal.a, X.pal.b, X.pal.c, X.pal.a].map((cor) => el('div', 'fx', CORT, { width: W * 1.4 + 'px', height: H / 4 + H * 0.04 + 'px', background: cor, opacity: 0 }));
  CAP = el('div', null, palco); CAP.id = 'cap';
  Object.assign(CAP.style, { left: X.cap.x0 + 'px', width: X.cap.x1 - X.cap.x0 + 'px', top: X.cap.y + 'px', zIndex: 65 });
  FLASH = el('div', null, palco, { width: W + 'px', height: H + 'px' }); FLASH.id = 'flash';
  MQ = D.mascote ? montarMascote() : null;
  await Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
  EVENTOS.sort((x, y) => x.t - y.t);
  return { eventos: EVENTOS.slice(), cenas: CENAS.length };
};

window.render = function render(t) {
  if (!CENAS.length) return;
  let k = CENAS.findIndex((c) => t >= c.ini && t < c.ini + c.dur);
  if (k < 0) k = t < CENAS[0].ini ? 0 : CENAS.length - 1;
  const c = CENAS[k];
  if (k !== atual) { if (atual >= 0) CENAS[atual].raiz.style.display = 'none'; c.raiz.style.display = ''; atual = k; }
  const lt = Math.min(t - c.ini, c.dur);
  quadroFundo(lt, k);
  (M[c.modelo] || M.gancho).quadro(c.S, lt, c);
  quadroTransicao(c, lt);
  quadroLegenda(c, lt);
  if (MQ) quadroMascote(c, lt);
};
window.eventos = () => EVENTOS.slice();
window.ICONES = ICONES;
window.MODELOS = Object.keys(M);
})();
