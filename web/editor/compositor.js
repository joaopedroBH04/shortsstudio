import { desenharAreaSegura } from './areaSegura.js';
// Compositor: desenha o quadro do projeto no tempo t. A prévia e a exportação usam esta mesma função,
// então o que aparece no editor é o que sai no MP4.

export const SUAVES = {
  linear: (x) => x,
  suave: (x) => x * x * (3 - 2 * x),
  entra: (x) => x * x * x,
  sai: (x) => 1 - Math.pow(1 - x, 3),
  mola: (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2),
};

export const ANIMAVEIS = ['x', 'y', 'escala', 'rot', 'opacidade'];
export const PADRAO = { x: 0, y: 0, escala: 1, rot: 0, opacidade: 1 };

// Transições por família, no espírito dos editores de celular. [id, nome, família]
export const TRANSICOES = [
  ['nenhuma', 'Corte seco', 'Básicas'], ['fade', 'Esmaecer', 'Básicas'], ['pisca', 'Piscar no preto', 'Básicas'], ['flash', 'Flash branco', 'Básicas'], ['desfoca', 'Desfocar', 'Básicas'],
  ['zoom', 'Zoom para dentro', 'Câmera'], ['zoomFora', 'Zoom para fora', 'Câmera'], ['soco', 'Soco de zoom', 'Câmera'], ['giro', 'Giro', 'Câmera'], ['rodopio', 'Rodopio 180°', 'Câmera'], ['tremor', 'Tremor', 'Câmera'],
  ['deslizaE', 'Desliza da esquerda', 'Deslizar'], ['deslizaD', 'Desliza da direita', 'Deslizar'], ['deslizaC', 'Desliza de cima', 'Deslizar'], ['deslizaB', 'Desliza de baixo', 'Deslizar'],
  ['chicote', 'Chicote lateral', 'Deslizar'], ['chicoteV', 'Chicote vertical', 'Deslizar'], ['elastico', 'Elástico', 'Deslizar'], ['pulo', 'Pulo (mola)', 'Deslizar'],
  ['cortinaE', 'Cortina da esquerda', 'Máscara'], ['cortinaC', 'Cortina de cima', 'Máscara'], ['abre', 'Abrir do meio', 'Máscara'], ['iris', 'Íris (círculo)', 'Máscara'], ['persiana', 'Persiana', 'Máscara'],
  ['glitch', 'Glitch', 'Efeito'], ['estica', 'Esticar', 'Efeito'], ['vira', 'Virar a página', 'Efeito'], ['queima', 'Estouro de luz', 'Efeito'],
];

export const FONTES = [
  ['Luckiest Guy', 'Luckiest Guy'], ['Anton', 'Anton'], ['Montserrat', 'Montserrat'], ['Nunito', 'Nunito'], ['Cinzel', 'Cinzel'],
  ['Arial Black', 'Arial Black'], ['Georgia', 'Georgia'], ['Consolas', 'Consolas'],
];

// Valor de uma propriedade animável no tempo local do clipe.
export function valor(clip, prop, tl) {
  const kf = clip.kf?.[prop];
  if (!kf || !kf.length) return clip[prop] ?? PADRAO[prop];
  if (tl <= kf[0].t) return kf[0].v;
  const fim = kf[kf.length - 1];
  if (tl >= fim.t) return fim.v;
  for (let i = 0; i < kf.length - 1; i++) {
    const a = kf[i], b = kf[i + 1];
    if (tl >= a.t && tl <= b.t) {
      const x = (tl - a.t) / Math.max(1e-6, b.t - a.t);
      return a.v + (b.v - a.v) * (SUAVES[b.e] || SUAVES.suave)(x);
    }
  }
  return fim.v;
}

export function fimDoProjeto(projeto) {
  let fim = 0;
  for (const t of projeto.trilhas) for (const c of t.clipes) fim = Math.max(fim, c.inicio + c.duracao);
  return fim;
}

// Efeito das transições de entrada e de saída sobre a transformação do clipe.
function transicao(clip, tl, W, H) {
  const r = { dx: 0, dy: 0, esc: 1, escX: 1, rot: 0, alfa: 1, borrao: 0, brilho: 1, recorte: null, glitch: 0 };
  // ruído determinístico (o mesmo quadro sai igual na prévia e na exportação)
  const ruido = (n) => { const x = Math.sin(n * 127.1 + tl * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const aplicar = (tr, k, sinal) => { // k: 0 = fora, 1 = no lugar
    const f = 1 - k;
    switch (tr.tipo) {
      case 'fade': r.alfa *= k; break;
      case 'pisca': r.brilho *= Math.max(0, k * k); break;
      case 'flash': r.brilho *= 1 + 2.6 * f; r.alfa *= Math.min(1, k * 4); break;
      case 'queima': r.brilho *= 1 + 4 * f * f; r.borrao = Math.max(r.borrao, 26 * f); r.esc *= 1 + 0.12 * f; break;
      case 'desfoca': r.borrao = Math.max(r.borrao, 46 * f); r.alfa *= Math.min(1, k * 2); break;
      case 'zoomFora': r.esc *= Math.max(0.05, 1 - 0.4 * f); r.alfa *= Math.min(1, k * 2.5); break;
      case 'soco': r.esc *= 1 + 1.1 * f * f; r.borrao = Math.max(r.borrao, 22 * f); break;
      case 'rodopio': r.rot += sinal * 180 * f; r.esc *= Math.max(0.05, 1 - 0.65 * f); r.borrao = Math.max(r.borrao, 18 * f); r.alfa *= Math.min(1, k * 3); break;
      case 'tremor': r.dx += ruido(1) * W * 0.045 * f; r.dy += ruido(2) * H * 0.03 * f; r.rot += ruido(3) * 3 * f; r.esc *= 1 + 0.06 * f; break;
      case 'chicoteV': r.dy += H * 0.9 * f * sinal; r.borrao = Math.max(r.borrao, 38 * Math.sin(Math.PI * Math.min(1, f * 1.2))); break;
      case 'elastico': r.dx += -W * (1 - Math.max(0, SUAVES.mola(k))) * sinal; break;
      case 'cortinaE': r.recorte = { tipo: 'ret', x0: 0, x1: k, y0: 0, y1: 1 }; break;
      case 'cortinaC': r.recorte = { tipo: 'ret', x0: 0, x1: 1, y0: 0, y1: k }; break;
      case 'abre': r.recorte = { tipo: 'ret', x0: 0.5 - k / 2, x1: 0.5 + k / 2, y0: 0, y1: 1 }; break;
      case 'iris': r.recorte = { tipo: 'circ', k }; break;
      case 'persiana': r.recorte = { tipo: 'faixas', k }; break;
      case 'glitch': r.glitch = Math.max(r.glitch, f); r.alfa *= Math.min(1, k * 5); break;
      case 'estica': r.escX *= 1 + 2.2 * f; r.borrao = Math.max(r.borrao, 14 * f); r.alfa *= Math.min(1, k * 3); break;
      case 'vira': r.escX *= Math.max(0.02, k); r.dx += -W * 0.5 * f * sinal; r.brilho *= 0.55 + 0.45 * k; break;
      case 'zoom': r.esc *= 1 + sinal * 0.35 * f; r.alfa *= Math.min(1, k * 2.5); break;
      case 'deslizaE': r.dx += -W * f * sinal; break;
      case 'deslizaD': r.dx += W * f * sinal; break;
      case 'deslizaC': r.dy += -H * f * sinal; break;
      case 'deslizaB': r.dy += H * f * sinal; break;
      case 'chicote': r.dx += W * 0.9 * f * sinal; r.borrao = Math.max(r.borrao, 38 * Math.sin(Math.PI * Math.min(1, f * 1.2))); break;
      case 'giro': r.rot += sinal * 28 * f; r.esc *= 1 + 0.5 * f; r.alfa *= Math.min(1, k * 3); r.borrao = Math.max(r.borrao, 14 * f); break;
      case 'pulo': r.esc *= Math.max(0.01, SUAVES.mola(k)) / 1; r.alfa *= Math.min(1, k * 4); break;
      default: break;
    }
  };
  const e = clip.entrada, s = clip.saida;
  if (e && e.tipo !== 'nenhuma' && e.dur > 0 && tl < e.dur) aplicar(e, e.tipo === 'pulo' ? tl / e.dur : SUAVES.sai(tl / e.dur), 1);
  if (s && s.tipo !== 'nenhuma' && s.dur > 0 && tl > clip.duracao - s.dur) aplicar(s, SUAVES.sai((clip.duracao - tl) / s.dur), -1);
  return r;
}

function filtroCss(clip, borraoExtra, brilhoExtra = 1) {
  const f = clip.filtros || {};
  const partes = [];
  const br = (f.brilho ?? 1) * brilhoExtra;
  if (Math.abs(br - 1) > 0.004) partes.push(`brightness(${br.toFixed(3)})`);
  if (f.contraste != null && f.contraste !== 1) partes.push(`contrast(${f.contraste})`);
  if (f.saturacao != null && f.saturacao !== 1) partes.push(`saturate(${f.saturacao})`);
  if (f.matiz) partes.push(`hue-rotate(${f.matiz}deg)`);
  if (f.sepia) partes.push(`sepia(${f.sepia})`);
  const b = (f.desfoque || 0) + (borraoExtra || 0);
  if (b > 0.2) partes.push(`blur(${b.toFixed(1)}px)`);
  return partes.length ? partes.join(' ') : 'none';
}

// ---------- texto ----------
function quebrar(ctx, texto, larguraMax) {
  const linhas = [];
  for (const par of String(texto).split('\n')) {
    let atual = '';
    for (const palavra of par.split(/\s+/)) {
      const tentativa = atual ? atual + ' ' + palavra : palavra;
      if (atual && ctx.measureText(tentativa).width > larguraMax) { linhas.push(atual); atual = palavra; } else atual = tentativa;
    }
    linhas.push(atual);
  }
  return linhas;
}
const fonteCss = (st) => `${st.peso || 900} ${st.tamanho || 90}px "${st.fonte || 'Montserrat'}", "Arial Black", sans-serif`;

function desenharTexto(ctx, clip, W) {
  const st = clip.texto || {};
  ctx.font = fonteCss(st);
  ctx.textBaseline = 'middle';
  const conteudo = st.caixaAlta ? String(st.conteudo || '').toUpperCase() : String(st.conteudo || '');
  const linhas = quebrar(ctx, conteudo, (st.larguraMax || 0.86) * W);
  const alt = (st.tamanho || 90) * (st.entrelinha || 1.12);
  const larg = Math.max(1, ...linhas.map((l) => ctx.measureText(l).width));
  const alin = st.alinhamento || 'centro';
  ctx.textAlign = alin === 'centro' ? 'center' : alin === 'esquerda' ? 'left' : 'right';
  const x0 = alin === 'centro' ? 0 : alin === 'esquerda' ? -larg / 2 : larg / 2;
  if (st.fundo) {
    const m = (st.tamanho || 90) * 0.28;
    ctx.fillStyle = st.fundo;
    ctx.beginPath(); ctx.roundRect(-larg / 2 - m, -(linhas.length * alt) / 2 - m * 0.6, larg + m * 2, linhas.length * alt + m * 1.2, m * 0.7); ctx.fill();
  }
  linhas.forEach((l, i) => {
    const y = (i - (linhas.length - 1) / 2) * alt;
    if (st.brilho) { ctx.shadowColor = st.corBrilho || st.cor || '#fff'; ctx.shadowBlur = st.brilho; }
    else if (st.sombra) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = st.sombra; ctx.shadowOffsetY = st.sombra * 0.35; }
    if (st.contorno > 0) { ctx.lineJoin = 'round'; ctx.lineWidth = st.contorno * 2; ctx.strokeStyle = st.corContorno || '#000'; ctx.strokeText(l, x0, y); }
    if (!st.brilho) ctx.shadowColor = 'transparent';
    ctx.fillStyle = st.gradiente?.length === 2 ? (() => { const g = ctx.createLinearGradient(0, y - alt / 2, 0, y + alt / 2); g.addColorStop(0, st.gradiente[0]); g.addColorStop(1, st.gradiente[1]); return g; })() : (st.cor || '#fff');
    ctx.fillText(l, x0, y);
  });
  return { larg: larg, alt: linhas.length * alt };
}

// ---------- legenda palavra por palavra ----------
const semAcento = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// Agrupa as palavras em blocos de até N, quebrando em pontuação forte e em pausas.
export function gruposLegenda(leg) {
  const n = Math.max(1, leg.porVez || 2);
  const grupos = []; let g = [];
  const fechar = () => { if (g.length) { grupos.push(g); g = []; } };
  leg.palavras.forEach((p, i) => {
    const ant = leg.palavras[i - 1];
    if (ant && (p.s - ant.e > 0.45 || !!p.cor !== !!ant.cor)) fechar();
    g.push(i);
    if (g.length >= n || /[.!?…:;]$/.test(p.w)) fechar();
  });
  fechar();
  return grupos;
}

function estiloDoTexto(ctx, st, x0, y0, x1, y1) {
  // Preenchimento: cor chapada ou degradê vertical de duas cores.
  if (st.gradiente?.length === 2) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, st.gradiente[0]); g.addColorStop(1, st.gradiente[1]); return g; }
  return st.cor || '#fff';
}

function desenharLegenda(ctx, clip, tl, W) {
  const leg = clip.legenda; if (!leg?.palavras?.length) return null;
  const cache = clip._g && clip._gN === leg.palavras.length && clip._gP === leg.porVez ? clip._g : (clip._g = gruposLegenda(leg), clip._gN = leg.palavras.length, clip._gP = leg.porVez, clip._g);
  let grupo = null;
  for (let k = 0; k < cache.length; k++) {
    const ini = leg.palavras[cache[k][0]].s;
    const prox = cache[k + 1] ? leg.palavras[cache[k + 1][0]].s : Infinity;
    const fim = Math.min(prox, leg.palavras[cache[k].at(-1)].e + (leg.segura ?? 0.35));
    if (tl >= ini - 0.02 && tl < fim) { grupo = cache[k]; break; }
  }
  if (!grupo) return null;
  const st = clip.texto || {};
  const tam = st.tamanho || 90;
  const destaques = new Set((leg.destaques || []).map(semAcento));
  ctx.font = fonteCss(st);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const palavras = grupo.map((i) => {
    const p = leg.palavras[i];
    const bruto = p.w.replace(leg.tiraPontuacao === false ? /$^/ : /[.,;:!?…"“”]+$/g, '');
    const txt = st.caixaAlta ? bruto.toUpperCase() : (st.minuscula ? bruto.toLowerCase() : bruto);
    return { i, p, txt, w: ctx.measureText(txt).width };
  });
  const espaco = ctx.measureText(' ').width * (leg.espaco ?? 1);
  // quebra em linhas pelo limite de largura
  const max = (st.larguraMax || 0.84) * W; const linhas = [[]]; let larg = 0;
  for (const it of palavras) {
    if (linhas.at(-1).length && larg + espaco + it.w > max) { linhas.push([]); larg = 0; }
    larg += (linhas.at(-1).length ? espaco : 0) + it.w; linhas.at(-1).push(it);
  }
  const alt = tam * 1.14;
  const idade = tl - leg.palavras[grupo[0]].s;
  // Entrada do bloco: pop (padrão), sobe, fade, mola ou nenhuma.
  const entrada = leg.entrada || (leg.pop === false ? 'nenhuma' : 'pop');
  const e = Math.max(0, Math.min(1, idade / 0.14));
  if (entrada === 'pop') { const k = 1 + 0.12 * (1 - e); ctx.scale(k, k); }
  else if (entrada === 'mola') { const k = Math.max(0.2, SUAVES.mola(Math.min(1, idade / 0.22))); ctx.scale(k, k); }
  else if (entrada === 'sobe') { ctx.translate(0, tam * 0.5 * (1 - SUAVES.sai(e))); ctx.globalAlpha *= e; }
  else if (entrada === 'fade') ctx.globalAlpha *= e;
  if (leg.inclina) ctx.rotate(((cache.indexOf(grupo) % 2 ? 1 : -1) * leg.inclina * Math.PI) / 180);

  const larguras = linhas.map((linha) => linha.reduce((a, it) => a + it.w, 0) + espaco * (linha.length - 1));
  const largMax = Math.max(1, ...larguras);
  const altTotal = linhas.length * alt;
  // Faixa atrás do bloco inteiro.
  if (leg.fundoGrupo) {
    const m = tam * 0.3;
    ctx.fillStyle = leg.fundoGrupo;
    ctx.beginPath(); ctx.roundRect(-largMax / 2 - m, -altTotal / 2 - m * 0.45, largMax + m * 2, altTotal + m * 0.9, leg.raioFundo ?? tam * 0.22); ctx.fill();
  }
  const base = ctx.globalAlpha;
  linhas.forEach((linha, li) => {
    let x = -larguras[li] / 2; const y = (li - (linhas.length - 1) / 2) * alt;
    for (const it of linha) {
      const falada = tl >= it.p.s - 0.02;
      const ativa = falada && tl < it.p.e + 0.02;
      const chave = destaques.has(semAcento(it.p.w));
      // "revela": a palavra só aparece quando é dita (efeito máquina de escrever / karaokê que enche).
      if (leg.revela && !falada) { x += it.w + espaco; continue; }
      let cor = it.p.cor || estiloDoTexto(ctx, st, 0, y - tam / 2, 0, y + tam / 2);
      if (chave) cor = leg.corDestaque || '#ffd60a';
      if (ativa && leg.karaoke !== false && !chave && !it.p.cor && leg.corAtiva) cor = leg.corAtiva;
      if (leg.apagaFutura && !falada) ctx.globalAlpha = base * leg.apagaFutura; else ctx.globalAlpha = base;
      ctx.save();
      ctx.translate(x + it.w / 2, y);
      // A palavra falada pode crescer um pouco e ganhar uma caixa atrás.
      if (ativa && leg.escalaAtiva) { const k = 1 + (leg.escalaAtiva - 1) * Math.min(1, (tl - it.p.s) / 0.08 + 0.3); ctx.scale(k, k); }
      if (ativa && leg.fundoAtiva) {
        const mx = tam * 0.16, my = tam * 0.06;
        ctx.fillStyle = leg.fundoAtiva;
        ctx.beginPath(); ctx.roundRect(-it.w / 2 - mx, -tam * 0.56 - my, it.w + mx * 2, tam * 1.12 + my * 2, tam * 0.2); ctx.fill();
        if (leg.corSobreFundo) cor = leg.corSobreFundo;
      }
      if (st.brilho) { ctx.shadowColor = st.corBrilho || cor; ctx.shadowBlur = st.brilho; }
      else if (st.sombra) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = st.sombra; ctx.shadowOffsetY = st.sombra * 0.35; }
      if (st.contorno > 0 && !(ativa && leg.fundoAtiva && leg.semContornoNoFundo)) { ctx.lineJoin = 'round'; ctx.lineWidth = st.contorno * 2; ctx.strokeStyle = st.corContorno || '#000'; ctx.strokeText(it.txt, -it.w / 2, 0); }
      if (!st.brilho) ctx.shadowColor = 'transparent';
      ctx.fillStyle = cor;
      ctx.fillText(it.txt, -it.w / 2, 0);
      ctx.restore();
      x += it.w + espaco;
    }
  });
  ctx.globalAlpha = base;
  return { larg: largMax, alt: altTotal };
}

// Tamanho base de uma mídia dentro do quadro (cobrir ou conter).
export function tamanhoBase(clip, mw, mh, W, H) {
  if (!mw || !mh) return { w: W, h: H };
  const k = clip.ajuste === 'conter' ? Math.min(W / mw, H / mh) : Math.max(W / mw, H / mh);
  return { w: mw * k, h: mh * k };
}

/**
 * Desenha o quadro. `recursos.pegar(clip)` devolve { el, w, h } (imagem ou vídeo pronto) ou null.
 * Devolve as caixas dos clipes desenhados (para seleção e arraste na prévia).
 */
export function desenhar(ctx, projeto, t, recursos, opcoes = {}) {
  const W = projeto.largura, H = projeto.altura;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.fillStyle = projeto.fundo || '#000';
  ctx.fillRect(0, 0, W, H);
  const caixas = [];
  // A trilha de baixo na lista é o fundo: desenha de trás para frente.
  for (let ti = projeto.trilhas.length - 1; ti >= 0; ti--) {
    const trilha = projeto.trilhas[ti];
    if (trilha.oculto || trilha.tipo === 'audio') continue;
    for (const clip of trilha.clipes) {
      const tl = t - clip.inicio;
      if (tl < 0 || tl >= clip.duracao) continue;
      const tr = transicao(clip, tl, W, H);
      const alfa = Math.max(0, Math.min(1, valor(clip, 'opacidade', tl) * tr.alfa));
      if (alfa <= 0.001) continue;
      const esc = valor(clip, 'escala', tl) * tr.esc;
      const x = W / 2 + valor(clip, 'x', tl) + tr.dx, y = H / 2 + valor(clip, 'y', tl) + tr.dy;
      const rot = (valor(clip, 'rot', tl) + tr.rot) * Math.PI / 180;
      ctx.save();
      // Máscaras de transição (cortina, íris, persiana): recorte em coordenadas da tela.
      if (tr.recorte) {
        const m = tr.recorte; ctx.beginPath();
        if (m.tipo === 'ret') ctx.rect(W * m.x0, H * m.y0, W * (m.x1 - m.x0), H * (m.y1 - m.y0));
        else if (m.tipo === 'circ') ctx.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * m.k, 0, Math.PI * 2);
        else { const n = 9, alt = H / n; for (let i = 0; i < n; i++) ctx.rect(0, i * alt, W, alt * m.k); }
        ctx.clip();
      }
      ctx.translate(x, y); ctx.rotate(rot); ctx.scale(esc * tr.escX, esc);
      ctx.globalAlpha = alfa;
      ctx.filter = filtroCss(clip, tr.borrao, tr.brilho);
      let w = 0, h = 0;
      if (clip.tipo === 'video' || clip.tipo === 'imagem') {
        const r = recursos.pegar(clip);
        const base = tamanhoBase(clip, r?.w, r?.h, W, H); w = base.w; h = base.h;
        if (r?.el && tr.glitch > 0.02) {
          // Glitch: a imagem em fatias deslocadas, com uma cópia colorida somada por cima.
          const g = tr.glitch, n = 9, rnd = (i) => { const v = Math.sin((i + 1) * 91.7 + Math.floor(tl * 24) * 13.1) * 43758.5; return (v - Math.floor(v)) * 2 - 1; };
          try {
            for (let i = 0; i < n; i++) {
              const sy = (r.h / n) * i, dy = -h / 2 + (h / n) * i;
              ctx.drawImage(r.el, 0, sy, r.w, r.h / n, -w / 2 + rnd(i) * w * 0.09 * g, dy, w, h / n + 1);
            }
            ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alfa * 0.45 * g;
            ctx.filter = 'hue-rotate(150deg) saturate(3)';
            ctx.drawImage(r.el, -w / 2 + w * 0.035 * g, -h / 2, w, h);
            ctx.globalCompositeOperation = 'source-over';
          } catch { /* quadro ainda não decodificado */ }
        } else if (r?.el) { try { ctx.drawImage(r.el, -w / 2, -h / 2, w, h); } catch { /* quadro ainda não decodificado */ } }
        else if (!opcoes.exportando) { ctx.fillStyle = '#1b1f2a'; ctx.fillRect(-w / 2, -h / 2, w, h); }
      } else if (clip.tipo === 'cor') {
        w = W * (clip.larguraRel ?? 1); h = H * (clip.alturaRel ?? 1);
        if (clip.cor2) { const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, clip.cor || '#101828'); g.addColorStop(1, clip.cor2); ctx.fillStyle = g; }
        else ctx.fillStyle = clip.cor || '#101828';
        if (clip.raio) { ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, clip.raio); ctx.fill(); } else ctx.fillRect(-w / 2, -h / 2, w, h);
      } else if (clip.tipo === 'texto') {
        const m = desenharTexto(ctx, clip, W); w = m.larg; h = m.alt;
      } else if (clip.tipo === 'legenda') {
        const m = desenharLegenda(ctx, clip, tl, W); if (m) { w = m.larg; h = m.alt; } else { w = W * 0.7; h = (clip.texto?.tamanho || 90) * 1.2; }
      }
      ctx.restore();
      caixas.push({ clip, trilha, x, y, w: w * esc, h: h * esc, rot });
    }
  }
  ctx.globalAlpha = 1; ctx.filter = 'none';
  if (opcoes.guias) desenharAreaSegura(ctx, W, H, opcoes.guias === true ? 'todas' : opcoes.guias); // só na prévia
  return caixas;
}
