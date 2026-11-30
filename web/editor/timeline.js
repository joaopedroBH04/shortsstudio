// Linha do tempo: trilhas, clipes arrastáveis, aparar pelas bordas, ímã e agulha.
import { h, novoId, fmtTempo } from '../api.js';
import { ehAudio } from './editor.js';

const ALTURA = 46, CABECA = 132;
const COR = { video: '#D8C4B4', imagem: '#E8D6BF', audio: '#BFD6CF', texto: '#D3CDE6', legenda: '#F0E2A6', cor: '#DDE3BE' };

export function montarLinha(ed, raiz) {
  const regua = h('canvas.regua', { height: 26 });
  const faixas = h('div.faixas');
  const agulha = h('div.agulha');
  const rolo = h('div.rolo', h('div.conteudo', regua, faixas, agulha));
  const conteudo = rolo.firstChild;
  const zoom = h('input', { type: 'range', min: 12, max: 400, value: ed.zoom, title: 'Zoom da linha do tempo', oninput: () => { ed.zoom = +zoom.value; pintar(); } });
  const ferramentas = h('div.ferramentas',
    h('button.botao.pequeno', { title: 'Dividir na agulha (S)', onclick: () => ed.dividir() }, '✂ Dividir'),
    h('button.botao.pequeno', { title: 'Duplicar (Ctrl+D)', onclick: () => ed.duplicar() }, '⧉ Duplicar'),
    h('button.botao.pequeno', { title: 'Apagar (Delete)', onclick: () => ed.apagar() }, '🗑 Apagar'),
    h('span.sep'),
    h('button.botao.pequeno', { onclick: () => ed.mudar((p) => { const n = p.trilhas.filter((t) => !ehAudio(t)).length; p.trilhas.splice(Math.max(0, p.trilhas.findIndex((t) => ehAudio(t))), 0, { id: novoId(), tipo: 'video', nome: `Vídeo ${n + 1}`, clipes: [] }); }) }, '+ Trilha de vídeo'),
    h('button.botao.pequeno', { onclick: () => ed.mudar((p) => { p.trilhas.push({ id: novoId(), tipo: 'audio', nome: `Áudio ${p.trilhas.filter(ehAudio).length + 1}`, clipes: [] }); }) }, '+ Trilha de áudio'),
    h('span.esp'),
    h('button.botao.pequeno', { title: 'Encaixar tudo na tela', onclick: () => { ed.zoom = Math.max(12, Math.min(400, (rolo.clientWidth - CABECA - 40) / ed.fim())); zoom.value = ed.zoom; pintar(); } }, 'Encaixar'),
    h('span.dica', '−'), zoom, h('span.dica', '+'),
  );
  raiz.replaceChildren(ferramentas, rolo);

  const px = (t) => CABECA + t * ed.zoom;
  const tempoEm = (clientX) => Math.max(0, (clientX - conteudo.getBoundingClientRect().left - CABECA) / ed.zoom);

  function pintarRegua(largura) {
    const dpr = window.devicePixelRatio || 1;
    regua.width = largura * dpr; regua.style.width = largura + 'px'; regua.style.height = '26px';
    const c = regua.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // cores da régua seguem o tema (tokens do :root)
    const tok = getComputedStyle(document.documentElement), cor = (n, p) => tok.getPropertyValue(n).trim() || p;
    c.fillStyle = cor('--painel', '#FFFFFF'); c.fillRect(0, 0, largura, 26);
    const passos = [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60]; const passo = passos.find((s) => s * ed.zoom >= 70) || 60;
    c.fillStyle = cor('--fraco', '#6B6A66'); c.strokeStyle = cor('--borda', '#DFDEDA'); c.font = '11px Inter, system-ui';
    for (let t = 0; px(t) < largura; t += passo) {
      const x = Math.round(px(t)) + 0.5;
      c.beginPath(); c.moveTo(x, 14); c.lineTo(x, 26); c.stroke();
      c.fillText(fmtTempo(t), x + 4, 12);
    }
  }

  function pontosIma(ignora) {
    const pts = [0, ed.t];
    for (const tr of ed.projeto.trilhas) for (const c of tr.clipes) if (c.id !== ignora) pts.push(c.inicio, c.inicio + c.duracao);
    if (ed.projeto.narracao?.frases) for (const f of ed.projeto.narracao.frases) pts.push(f.inicio);
    return pts;
  }
  const ima = (t, pts, e) => { if (e.altKey) return t; let melhor = t, d = 9 / ed.zoom; for (const p of pts) if (Math.abs(p - t) < d) { d = Math.abs(p - t); melhor = p; } return melhor; };

  function arrastar(e, clip, modo, el) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    ed.selecionar(clip.id);
    const antes = ed.foto(), pts = pontosIma(clip.id);
    const x0 = e.clientX, ini = { inicio: clip.inicio, duracao: clip.duracao, corte: clip.corte || 0 };
    const m = ed.projeto.midia.find((x) => x.id === clip.midia);
    const fonteMax = (clip.tipo === 'video' || clip.tipo === 'audio') && m?.duracao ? m.duracao : Infinity;
    const vel = clip.velocidade || 1;
    let mexeu = false, trilhaAtual = ed.trilhaDe(clip.id);
    const mover = (ev) => {
      const dt = (ev.clientX - x0) / ed.zoom; if (Math.abs(ev.clientX - x0) > 2) mexeu = true;
      if (modo === 'mover') {
        let n = Math.max(0, ini.inicio + dt);
        const a = ima(n, pts, ev), b = ima(n + clip.duracao, pts, ev) - clip.duracao;
        n = Math.abs(a - n) <= Math.abs(b - n) ? a : b;
        clip.inicio = Math.max(0, n);
        // troca de trilha: só entre trilhas do mesmo tipo (imagem × som)
        const alvo = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.faixa');
        const tr = alvo && ed.projeto.trilhas.find((t) => t.id === alvo.dataset.id);
        if (tr && tr !== trilhaAtual && ehAudio(tr) === ehAudio(trilhaAtual)) {
          trilhaAtual.clipes = trilhaAtual.clipes.filter((c) => c.id !== clip.id); tr.clipes.push(clip); trilhaAtual = tr; pintar(); return;
        }
      } else if (modo === 'esq') {
        let n = ima(Math.max(0, ini.inicio + dt), pts, ev);
        n = Math.min(n, ini.inicio + ini.duracao - 0.1);
        if ('corte' in clip) n = Math.max(n, ini.inicio - ini.corte / vel);
        const d = n - ini.inicio;
        clip.inicio = n; clip.duracao = ini.duracao - d;
        if ('corte' in clip) clip.corte = Math.max(0, ini.corte + d * vel);
        if (clip.legenda) clip._desloca = d;
      } else {
        let fim = ima(ini.inicio + ini.duracao + dt, pts, ev);
        fim = Math.max(fim, ini.inicio + 0.1);
        if (fonteMax < Infinity) fim = Math.min(fim, ini.inicio + (fonteMax - ini.corte) / vel);
        clip.duracao = fim - ini.inicio;
      }
      el.style.left = px(clip.inicio) + 'px'; el.style.width = Math.max(4, clip.duracao * ed.zoom) + 'px';
      ed.pedirQuadro();
    };
    const soltar = () => {
      window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar);
      if (!mexeu) return;
      if (clip._desloca && clip.legenda) { const d = clip._desloca; clip.legenda.palavras = clip.legenda.palavras.map((w) => ({ ...w, s: w.s - d, e: w.e - d })).filter((w) => w.e > 0); }
      delete clip._desloca;
      ed.marcar(antes);
    };
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar);
  }

  function rotulo(clip) {
    if (clip.tipo === 'texto') return 'T  ' + (clip.texto?.conteudo || '').replace(/\n/g, ' ');
    if (clip.tipo === 'legenda') return `Legenda (${clip.legenda?.palavras?.length || 0} palavras)`;
    if (clip.tipo === 'cor') return 'Cor';
    return clip.nome || ed.projeto.midia.find((m) => m.id === clip.midia)?.nome || clip.tipo;
  }

  function pintar() {
    const largura = Math.max(rolo.clientWidth, px(ed.fim() + 8));
    conteudo.style.width = largura + 'px';
    pintarRegua(largura);
    faixas.replaceChildren(...ed.projeto.trilhas.map((tr, i) => {
      const cab = h('div.cab',
        h('input.nome-trilha', { value: tr.nome, title: 'Nome da trilha', onchange: (e) => ed.mudar(() => { tr.nome = e.target.value; }) }),
        ehAudio(tr)
          ? h('button.mini', { title: tr.mudo ? 'Ligar o som' : 'Silenciar', onclick: () => ed.mudar(() => { tr.mudo = !tr.mudo; }) }, tr.mudo ? '🔇' : '🔊')
          : h('button.mini', { title: tr.oculto ? 'Mostrar' : 'Esconder', onclick: () => ed.mudar(() => { tr.oculto = !tr.oculto; }) }, tr.oculto ? '🚫' : '👁'),
        h('button.mini', { title: 'Subir trilha', disabled: i === 0, onclick: () => ed.mudar((p) => { p.trilhas.splice(i - 1, 0, p.trilhas.splice(i, 1)[0]); }) }, '↑'),
        h('button.mini', { title: tr.clipes.length ? 'Esvazie a trilha para apagar' : 'Apagar trilha', disabled: tr.clipes.length > 0, onclick: () => ed.mudar((p) => { p.trilhas.splice(i, 1); }) }, '×'),
      );
      const clipes = tr.clipes.map((clip) => {
        const el = h(`div.clip${clip.id === ed.sel ? '.sel' : ''}`, { style: { left: px(clip.inicio) + 'px', width: Math.max(4, clip.duracao * ed.zoom) + 'px', background: COR[clip.tipo] || '#555' }, title: rotulo(clip) },
          h('span.alca.e'), h('span.rot', rotulo(clip)), h('span.alca.d'));
        // marcas de quadros-chave
        const tempos = new Set(Object.values(clip.kf || {}).flatMap((l) => l.map((k) => k.t.toFixed(2))));
        for (const t of tempos) el.append(h('i.kf', { style: { left: (+t * ed.zoom - 4) + 'px' } }));
        el.addEventListener('pointerdown', (e) => arrastar(e, clip, e.target.classList.contains('e') ? 'esq' : e.target.classList.contains('d') ? 'dir' : 'mover', el));
        return el;
      });
      return h(`div.faixa${ehAudio(tr) ? '.som' : ''}${tr.oculto || tr.mudo ? '.apagada' : ''}`, { 'data-id': tr.id, style: { height: ALTURA + 'px' } }, cab, clipes);
    }));
    agulha.style.left = px(ed.t) + 'px';
    agulha.style.height = (26 + ed.projeto.trilhas.length * ALTURA) + 'px';
  }

  // Clicar ou arrastar na régua ou no vazio leva a agulha.
  const levar = (e) => {
    if (e.target.closest('.clip') || e.target.closest('.cab')) return;
    if (e.target.closest('.faixa')) ed.selecionar(null);
    const ir = (ev) => ed.irPara(tempoEm(ev.clientX));
    ir(e);
    const fim = () => { window.removeEventListener('pointermove', ir); window.removeEventListener('pointerup', fim); };
    window.addEventListener('pointermove', ir); window.addEventListener('pointerup', fim);
  };
  conteudo.addEventListener('pointerdown', levar);
  rolo.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); ed.zoom = Math.max(12, Math.min(400, ed.zoom * (e.deltaY < 0 ? 1.15 : 0.87))); zoom.value = ed.zoom; pintar(); } }, { passive: false });

  ed.aoTempo = () => {
    agulha.style.left = px(ed.t) + 'px';
    ed._aoTempoProps?.();
    if (ed.tocando) { const x = px(ed.t); if (x > rolo.scrollLeft + rolo.clientWidth - 60 || x < rolo.scrollLeft + CABECA) rolo.scrollLeft = x - CABECA - 40; }
  };
  ed.ouvintes.add(pintar);
  new ResizeObserver(pintar).observe(rolo);
}
