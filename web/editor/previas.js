// Prévias animadas (como nos editores de celular): transições, legendas, movimentos de câmera e looks de cor.
// Todas são desenhadas pelo mesmo compositor do editor, então a prévia mostra exatamente o que será aplicado.
import { h } from '../api.js';
import { desenhar } from './compositor.js';
import { aplicarModeloLegenda } from './modelos.js';
import { aplicarMovimento } from './props.js';

const LARG = 108, ALT = 168; // miniatura vertical

// ---- duas cenas de exemplo, desenhadas uma vez ----
let _cenas = null;
function cenas() {
  if (_cenas) return _cenas;
  const fazer = (pintar) => { const c = document.createElement('canvas'); c.width = 216; c.height = 336; pintar(c.getContext('2d'), 216, 336); return c; };
  const A = fazer((x, w, hh) => { // pôr do sol com montanhas
    const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#2b1b5a'); g.addColorStop(0.55, '#d83150'); g.addColorStop(1, '#ffb347'); x.fillStyle = g; x.fillRect(0, 0, w, hh);
    x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(w * 0.62, hh * 0.52, 34, 0, 7); x.fill();
    x.fillStyle = '#1a0f2e'; x.beginPath(); x.moveTo(0, hh); x.lineTo(0, hh * 0.72); x.lineTo(w * 0.28, hh * 0.52); x.lineTo(w * 0.5, hh * 0.74); x.lineTo(w * 0.76, hh * 0.58); x.lineTo(w, hh * 0.76); x.lineTo(w, hh); x.fill();
  });
  const B = fazer((x, w, hh) => { // cidade à noite
    const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#06122b'); g.addColorStop(1, '#134a6b'); x.fillStyle = g; x.fillRect(0, 0, w, hh);
    x.fillStyle = '#f4f7ff'; x.beginPath(); x.arc(w * 0.3, hh * 0.2, 22, 0, 7); x.fill();
    const predios = [[0.04, 0.5], [0.2, 0.36], [0.38, 0.56], [0.54, 0.3], [0.74, 0.46], [0.88, 0.6]];
    for (const [px, py] of predios) { x.fillStyle = '#0a1c33'; x.fillRect(w * px, hh * py, w * 0.15, hh); x.fillStyle = '#ffd60a'; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if ((i + j + Math.round(px * 50)) % 3) x.fillRect(w * px + 6 + j * 13, hh * py + 10 + i * 22, 7, 10); }
  });
  _cenas = { A, B };
  return _cenas;
}
const recursos = { pegar: (clip) => { const c = cenas()[clip._cena || 'A']; return { el: c, w: c.width, h: c.height }; } };
const img = (cena, extra) => ({ id: 'p' + cena, tipo: 'imagem', _cena: cena, inicio: 0, duracao: 10, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1, ajuste: 'cobrir', ...extra });

// ---- um laço só para todas as prévias visíveis ----
const ativas = new Set();
let rodando = false;
const visiveis = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((es) => { for (const e of es) e.target._visivel = e.isIntersecting; }) : null;
function laco(agora) {
  for (const cv of ativas) {
    if (!cv.isConnected) { ativas.delete(cv); visiveis?.unobserve(cv); continue; }
    if (cv._visivel === false || agora - (cv._ultimo || 0) < 33) continue;
    cv._ultimo = agora;
    try { cv._pintar((agora - cv._t0) / 1000); } catch { /* prévia é enfeite */ }
  }
  if (ativas.size) requestAnimationFrame(laco); else rodando = false;
}
function animar(cv, pintar) {
  cv._pintar = pintar; cv._t0 = performance.now();
  // pinta já o primeiro quadro e entra no laço quando for para a tela
  queueMicrotask(() => { try { pintar(0.9); } catch { /* ok */ } });
  ativas.add(cv); visiveis?.observe(cv);
  if (!rodando) { rodando = true; requestAnimationFrame(laco); }
  return cv;
}
const tela = (w = LARG, a = ALT) => { const cv = h('canvas', { width: w * 2, height: a * 2 }); cv.style.width = '100%'; cv.style.aspectRatio = `${w} / ${a}`; return cv; };
const projeto = (cv, trilhas) => ({ largura: cv.width, altura: cv.height, fundo: '#000', trilhas });

/** Transição: a cena A dá lugar à cena B com o efeito, em laço. */
export function previaTransicao(tipo, lado = 'entrada') {
  const cv = tela(); const ctx = cv.getContext('2d');
  const dur = 0.7, ciclo = 2.4;
  return animar(cv, (t) => {
    const tt = t % ciclo;
    const b = img('B', lado === 'saida' ? { inicio: 0, duracao: 1.5, saida: { tipo, dur } } : { inicio: 0.7, duracao: 10, entrada: { tipo, dur } });
    const a = img('A', lado === 'saida' ? { _cena: 'A' } : {});
    // na saída, a cena B sai e revela a A por baixo; na entrada, a B entra por cima da A
    desenhar(ctx, projeto(cv, [{ tipo: 'video', clipes: [b] }, { tipo: 'video', clipes: [a] }]), tt, recursos, { exportando: true });
  });
}

/** Movimento de câmera sobre uma imagem parada. */
export function previaMovimento(tipo) {
  const cv = tela(); const ctx = cv.getContext('2d');
  const clip = img('A', { duracao: 2.2 }); aplicarMovimento(clip, tipo, cv.width);
  return animar(cv, (t) => desenhar(ctx, projeto(cv, [{ tipo: 'video', clipes: [clip] }]), (t % 2.6) * (2.2 / 2.6), recursos, { exportando: true }));
}

/** Look de cor: a mesma cena com os filtros aplicados (parada). */
export function previaLook(filtros) {
  const cv = tela(LARG, 120); const ctx = cv.getContext('2d');
  const clip = img('A', { filtros: filtros || undefined });
  queueMicrotask(() => desenhar(ctx, projeto(cv, [{ tipo: 'video', clipes: [clip] }]), 0.5, recursos, { exportando: true }));
  return cv;
}

/** Legenda: três palavras sendo "faladas" em laço, no modelo escolhido. */
export function previaLegenda(modeloId) {
  const cv = tela(150, 84); const ctx = cv.getContext('2d');
  const palavras = [{ w: 'Sua', s: 0.15, e: 0.5 }, { w: 'legenda', s: 0.5, e: 1.0 }, { w: 'aqui', s: 1.0, e: 1.45 }];
  const clip = { id: 'leg', tipo: 'legenda', inicio: 0, duracao: 3, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1, texto: {}, legenda: { palavras, destaques: ['aqui'] } };
  aplicarModeloLegenda(clip, modeloId, cv.width * 1.5);
  if ((clip.legenda.porVez || 2) < 3 && clip.legenda.porVez !== 1) clip.legenda.porVez = 3;
  const fundo = { id: 'f', tipo: 'cor', inicio: 0, duracao: 3, cor: '#1c2233', cor2: '#33203f', x: 0, y: 0, escala: 1, rot: 0, opacidade: 1 };
  return animar(cv, (t) => desenhar(ctx, projeto(cv, [{ tipo: 'legenda', clipes: [clip] }, { tipo: 'video', clipes: [fundo] }]), t % 1.9, recursos, { exportando: true }));
}

/** Elemento de texto/cor como vai entrar no vídeo: desenhado sobre uma cena de exemplo, com a entrada em laço.
 *  O clipe vem em medidas do vídeo de 1080 px de largura; aqui ele é reduzido para a miniatura. */
export function previaElemento(clipOriginal, { larguraVideo = 1080 } = {}) {
  const cv = tela(); const ctx = cv.getContext('2d');
  const k = cv.width / larguraVideo;
  const clip = JSON.parse(JSON.stringify(clipOriginal));
  clip.id = 'el'; clip.inicio = 0.3; clip.duracao = 2.6;
  clip.x = (clip.x || 0) * k; clip.y = (clip.y || 0) * k;
  if (clip.texto) for (const c of ['tamanho', 'contorno', 'sombra', 'brilho']) if (clip.texto[c]) clip.texto[c] *= k;
  if (clip.raio) clip.raio *= k;
  if (clip.tipo === 'legenda' && !clip.legenda?.palavras?.length) clip.legenda = { ...(clip.legenda || {}), palavras: [{ w: 'Sua', s: 0.1, e: 0.5 }, { w: 'legenda', s: 0.5, e: 1.0 }, { w: 'aqui', s: 1.0, e: 1.5 }], destaques: ['aqui'], porVez: 3 };
  const fundo = img('B');
  return animar(cv, (t) => desenhar(ctx, projeto(cv, [{ tipo: clip.tipo === 'legenda' ? 'legenda' : 'texto', clipes: [clip] }, { tipo: 'video', clipes: [fundo] }]), t % 3.2, recursos, { exportando: true }));
}
