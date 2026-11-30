// Elementos de mídia (imagem, vídeo, áudio) usados pela prévia e pela exportação.
import { valor } from './compositor.js';

const ehVisual = (tr) => tr.tipo !== 'audio';

export class Recursos {
  constructor(aoCarregar) {
    this.imagens = new Map(); // url -> <img>
    this.videos = new Map();  // id do clipe -> <video>
    this.audios = new Map();  // id do clipe -> <audio>
    this.aoCarregar = aoCarregar || (() => {});
    this.volumeGeral = 1;
  }
  midiaDe(projeto, clip) { return projeto.midia.find((m) => m.id === clip.midia); }

  // Usado pelo compositor.
  pegar(clip) {
    if (clip.tipo === 'imagem') {
      const im = this.imagens.get(clip._url);
      return im && im.complete && im.naturalWidth ? { el: im, w: im.naturalWidth, h: im.naturalHeight } : null;
    }
    const v = this.videos.get(clip.id);
    return v && v.readyState >= 2 ? { el: v, w: v.videoWidth, h: v.videoHeight } : (v ? { el: null, w: v.videoWidth || clip._w, h: v.videoHeight || clip._h } : null);
  }

  // Cria os elementos que faltam e descarta os de clipes que sumiram.
  preparar(projeto) {
    const vivos = new Set();
    for (const tr of projeto.trilhas) for (const c of tr.clipes) {
      const m = this.midiaDe(projeto, c); if (!m) continue;
      c._url = m.url; c._w = m.largura; c._h = m.altura;
      if (c.tipo === 'imagem' && !this.imagens.has(m.url)) {
        const im = new Image(); im.decoding = 'async'; im.onload = () => this.aoCarregar(); im.src = m.url; this.imagens.set(m.url, im);
      } else if (c.tipo === 'video') {
        vivos.add(c.id);
        if (!this.videos.has(c.id)) {
          const v = document.createElement('video');
          v.preload = 'auto'; v.playsInline = true; v.src = m.url; v.muted = !m.temAudio;
          v.addEventListener('loadeddata', () => this.aoCarregar()); v.addEventListener('seeked', () => this.aoCarregar());
          this.videos.set(c.id, v);
        }
      } else if (c.tipo === 'audio') {
        vivos.add(c.id);
        if (!this.audios.has(c.id)) { const a = new Audio(m.url); a.preload = 'auto'; this.audios.set(c.id, a); }
      }
    }
    for (const mapa of [this.videos, this.audios]) for (const [id, el] of mapa) if (!vivos.has(id)) { el.pause(); el.removeAttribute('src'); el.load(); mapa.delete(id); }
  }

  volumeDe(clip, tl) {
    let v = clip.volume ?? 1;
    if (clip.fadeIn > 0 && tl < clip.fadeIn) v *= tl / clip.fadeIn;
    if (clip.fadeOut > 0 && tl > clip.duracao - clip.fadeOut) v *= Math.max(0, (clip.duracao - tl) / clip.fadeOut);
    return Math.max(0, Math.min(1, v * this.volumeGeral));
  }

  // Mantém vídeo e áudio no tempo certo durante a prévia.
  sincronizar(projeto, t, tocando) {
    for (const tr of projeto.trilhas) for (const c of tr.clipes) {
      const el = c.tipo === 'video' ? this.videos.get(c.id) : c.tipo === 'audio' ? this.audios.get(c.id) : null;
      if (!el) continue;
      const tl = t - c.inicio, vel = c.velocidade || 1;
      const ativo = tl >= 0 && tl < c.duracao && !(c.tipo === 'audio' && tr.mudo);
      if (!ativo) { if (!el.paused) el.pause(); continue; }
      const alvo = (c.corte || 0) + tl * vel;
      el.volume = (tr.mudo || (ehVisual(tr) && tr.oculto)) ? 0 : this.volumeDe(c, tl);
      if (el.playbackRate !== vel) el.playbackRate = vel;
      if (tocando) {
        if (Math.abs(el.currentTime - alvo) > 0.3) el.currentTime = alvo;
        if (el.paused) el.play().catch(() => {});
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - alvo) > 0.03) el.currentTime = alvo;
      }
    }
  }
  pausarTudo() { for (const m of [this.videos, this.audios]) for (const el of m.values()) el.pause(); }

  // Exportação: põe cada vídeo ativo exatamente no quadro pedido e espera decodificar.
  async posicionar(projeto, t) {
    const esperas = [];
    for (const tr of projeto.trilhas) {
      if (!ehVisual(tr) || tr.oculto) continue;
      for (const c of tr.clipes) {
        if (c.tipo !== 'video') continue;
        const tl = t - c.inicio; if (tl < 0 || tl >= c.duracao) continue;
        if (valor(c, 'opacidade', tl) <= 0.001) continue;
        const v = this.videos.get(c.id); if (!v) continue;
        const alvo = Math.min(Math.max(0, (v.duration || 1e9) - 0.04), (c.corte || 0) + tl * (c.velocidade || 1));
        v.pause(); v.muted = true;
        if (Math.abs(v.currentTime - alvo) < 0.001 && v.readyState >= 2) continue;
        esperas.push(new Promise((ok) => {
          let feito = false; const fim = () => { if (!feito) { feito = true; v.removeEventListener('seeked', fim); ok(); } };
          v.addEventListener('seeked', fim); setTimeout(fim, 4000); v.currentTime = alvo;
        }));
      }
    }
    await Promise.all(esperas);
  }
  async esperarImagens() {
    await Promise.all([...this.imagens.values()].map((im) => (im.complete ? null : new Promise((ok) => { im.addEventListener('load', ok, { once: true }); im.addEventListener('error', ok, { once: true }); }))));
    await Promise.all([...this.videos.values()].map((v) => (v.readyState >= 2 ? null : new Promise((ok) => { v.addEventListener('loadeddata', ok, { once: true }); v.addEventListener('error', ok, { once: true }); setTimeout(ok, 8000); }))));
  }
  restaurarSom(projeto) { for (const [id, v] of this.videos) { const c = projeto.trilhas.flatMap((t) => t.clipes).find((x) => x.id === id); const m = c && this.midiaDe(projeto, c); v.muted = !(m && m.temAudio); } }
}
