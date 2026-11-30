// Exportação para MP4: desenha quadro a quadro com o mesmo compositor e manda para o ffmpeg do servidor.
import { api, h, aviso, processo } from '../api.js';
import { fimDoProjeto } from './compositor.js';
import { ehAudio } from './editor.js';

// Tudo o que faz som na linha do tempo, no formato que o servidor mixa.
export function segmentosDeAudio(projeto) {
  const segs = [];
  for (const tr of projeto.trilhas) {
    if (tr.mudo || (!ehAudio(tr) && tr.oculto)) continue;
    for (const c of tr.clipes) {
      const m = projeto.midia.find((x) => x.id === c.midia);
      if (!m) continue;
      if (c.tipo === 'audio' || (c.tipo === 'video' && m.temAudio)) {
        if ((c.volume ?? 1) <= 0) continue;
        segs.push({ arquivo: m.arquivo, inicio: c.inicio, corte: c.corte || 0, duracao: c.duracao, velocidade: c.velocidade || 1, volume: c.volume ?? 1, fadeIn: c.fadeIn || 0, fadeOut: c.fadeOut || 0 });
      }
    }
  }
  return segs;
}

export function exportarProjeto(ed, opcoes = {}) {
  if (ed.tocando) ed.alternar();
  return exportarDados(JSON.parse(ed.foto()), opcoes);
}

/** Exporta um projeto (objeto do projeto.json) sem precisar do editor aberto: serve para "Exportar todos" nos cortes. */
export function exportarDados(p, { qualidade = 18, escala = 1, aoProgresso, sinal, titulo } = {}) {
  const duracao = fimDoProjeto(p);
  if (duracao <= 0.05) return Promise.reject(new Error('A linha do tempo está vazia.'));
  const total = Math.ceil(duracao * p.fps);
  const largura = Math.round(p.largura * escala / 2) * 2, altura = Math.round(p.altura * escala / 2) * 2;
  // O desenho roda em um Worker: abas em segundo plano são freadas pelo navegador, o Worker não.
  const proc = processo(titulo || 'Exportando o MP4', { aoCancelar: () => { if (sinal) sinal.cancelado = true; } });
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./exportador.worker.js', import.meta.url), { type: 'module' });
    const vigia = setInterval(() => { if (sinal?.cancelado) w.postMessage({ tipo: 'cancelar' }); }, 300);
    const fechar = () => { clearInterval(vigia); w.terminate(); };
    w.onmessage = (ev) => {
      const d = ev.data;
      if (d.tipo === 'progresso') { aoProgresso?.(d.f, d.s || 0, d.msg); proc.progresso(d.msg ? null : d.f, d.msg || (d.f > 0.03 ? `Quadro ${Math.round(d.f * total)} de ${total} · faltam cerca de ${Math.max(0, Math.round(d.s / d.f - d.s))} s` : 'Desenhando os quadros')); }
      else if (d.tipo === 'pronto') { aoProgresso?.(1, d.s); proc.ok('MP4 pronto.'); fechar(); resolve(d.resultado); }
      else if (d.tipo === 'erro') { proc.erro(d.erro); fechar(); reject(new Error(d.erro)); }
    };
    w.onerror = (e) => { fechar(); reject(new Error('A exportação parou: ' + (e.message || 'erro no Worker'))); };
    w.postMessage({ tipo: 'iniciar', projeto: p, total, largura, altura, audio: segmentosDeAudio(p), qualidade });
  });
}

export function abrirExportar(ed) {
  const sinal = { cancelado: false };
  const barra = h('progress', { max: 1, value: 0 });
  const texto = h('p.dica', 'Escolha a qualidade e comece. Deixe esta aba aberta até terminar; pode usar outras janelas enquanto isso.');
  const qual = h('select', h('option', { value: '18:1' }, 'Alta (1080 × 1920, para publicar)'), h('option', { value: '23:1' }, 'Média (arquivo menor)'), h('option', { value: '26:0.5' }, 'Rascunho rápido (meia resolução)'));
  const resultado = h('div');
  const iniciar = h('button.botao.primario', 'Exportar');
  const fechar = () => { sinal.cancelado = true; setTimeout(() => modal.remove(), 350); };
  const modal = h('div.modal', h('div.caixa',
    h('h2', 'Exportar MP4'),
    h('label.campo', h('span', 'Qualidade'), qual), barra, texto, resultado,
    h('div.linha-botoes', h('button.botao', { onclick: fechar }, 'Fechar'), iniciar)));
  iniciar.addEventListener('click', async () => {
    iniciar.disabled = true; qual.disabled = true; resultado.replaceChildren();
    const [q, esc] = qual.value.split(':').map(Number);
    try {
      const r = await exportarProjeto(ed, { qualidade: q, escala: esc, sinal, aoProgresso: (f, s, msg) => { barra.value = f; texto.textContent = msg || `${Math.round(f * 100)}%  ·  ${s.toFixed(0)} s${f > 0.03 ? `  ·  faltam cerca de ${Math.max(0, s / f - s).toFixed(0)} s` : ''}`; } });
      texto.textContent = `Pronto: ${(r.bytes / 1e6).toFixed(1)} MB, ${r.quadros} quadros.`;
      resultado.replaceChildren(h('video.previa-export', { src: r.url, controls: true }), h('div.linha-botoes', h('a.botao.primario', { href: r.url, download: '' }, 'Baixar o MP4'), h('button.botao', { onclick: async () => { (await import('../publicar.js')).abrirPublicar(ed.projeto.id); } }, 'Publicar')), h('p.dica', r.arquivo));
    } catch (e) { if (!sinal.cancelado) { texto.textContent = 'Falhou: ' + e.message; aviso(e.message, 'erro'); } }
    iniciar.disabled = false; qual.disabled = false;
  });
  document.body.append(modal);
}
