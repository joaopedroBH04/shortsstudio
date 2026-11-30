// Editor de vídeo: estado, prévia, reprodução, atalhos e os painéis.
import { api, h, aviso, fmtTempo, novoId, enviarArquivo, comProcesso } from '../api.js';
import { desenhar, fimDoProjeto, valor } from './compositor.js';
import { Recursos } from './recursos.js';
import { montarLinha } from './timeline.js';
import { ligarLayout } from './layout.js';
import { PLATAFORMAS } from './areaSegura.js';
import { montarProps } from './props.js';
import { montarPainelEsquerdo } from './painel.js';
import { abrirExportar } from './exportar.js';

const limpar = (k, v) => (k.startsWith('_') ? undefined : v);
export const ehAudio = (tr) => tr.tipo === 'audio';

export function novoClip(tipo, extra = {}) {
  const base = { id: novoId(), tipo, inicio: 0, duracao: 4, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1 };
  if (tipo === 'video' || tipo === 'audio') Object.assign(base, { corte: 0, velocidade: 1, volume: 1, fadeIn: 0, fadeOut: 0 });
  if (tipo === 'video' || tipo === 'imagem') base.ajuste = 'cobrir';
  if (tipo === 'audio') { delete base.x; delete base.y; delete base.escala; delete base.rot; delete base.opacidade; }
  if (tipo === 'texto') base.texto = { conteudo: 'Seu texto', fonte: 'Anton', tamanho: 110, cor: '#ffffff', contorno: 8, corContorno: '#000000', fundo: '', caixaAlta: true, sombra: 0, alinhamento: 'centro' };
  if (tipo === 'legenda') { base.y = 480; base.texto = { fonte: 'Luckiest Guy', tamanho: 104, cor: '#ffffff', contorno: 10, corContorno: '#000000', caixaAlta: true, sombra: 0 }; base.legenda = { palavras: [], porVez: 2, corDestaque: '#ffd60a', destaques: [] }; }
  if (tipo === 'cor') Object.assign(base, { cor: '#141a2e', cor2: '#3b1d5e' });
  return Object.assign(base, extra);
}

export async function abrirEditor(tela, id) {
  const projeto = await api(`/projetos/${id}`);
  const ed = {
    projeto, sel: null, t: 0, tocando: false, zoom: 90, guias: false, sujo: false,
    historico: [], futuro: [], caixas: [], ouvintes: new Set(),
  };
  ed.recursos = new Recursos(() => ed.pedirQuadro());
  ed.fim = () => Math.max(1, fimDoProjeto(ed.projeto));
  ed.clipe = (cid = ed.sel) => { for (const tr of ed.projeto.trilhas) { const c = tr.clipes.find((x) => x.id === cid); if (c) return c; } return null; };
  ed.trilhaDe = (cid) => ed.projeto.trilhas.find((tr) => tr.clipes.some((c) => c.id === cid));
  ed.foto = () => JSON.stringify(ed.projeto, limpar);

  // ----- histórico e gravação -----
  let relogioSalvar = null;
  ed.marcar = (fotoAntes) => { // chame depois de mudar o projeto, com a foto tirada antes
    if (fotoAntes) { ed.historico.push(fotoAntes); if (ed.historico.length > 80) ed.historico.shift(); ed.futuro.length = 0; }
    ed.sujo = true; estado.textContent = 'Alterado';
    clearTimeout(relogioSalvar); relogioSalvar = setTimeout(ed.salvar, 1200);
    ed.recursos.preparar(ed.projeto);
    ed.avisar();
  };
  ed.mudar = (fn) => { const antes = ed.foto(); fn(ed.projeto); ed.marcar(antes); };
  // Capa do projeto para a tela inicial: um quadro a 30% do vídeo, reduzido. No máximo uma a cada 15 s.
  let ultimaCapa = 0;
  ed.gravarCapa = async (forcar) => {
    if (!forcar && Date.now() - ultimaCapa < 15000) return;
    ultimaCapa = Date.now();
    try {
      const p = ed.projeto, k = 540 / Math.max(p.largura, p.altura);
      const grande = new OffscreenCanvas(p.largura, p.altura);
      desenhar(grande.getContext('2d'), p, Math.min(ed.fim() - 0.05, Math.max(0.4, ed.fim() * 0.3)), ed.recursos, { exportando: true });
      const pequena = new OffscreenCanvas(Math.round(p.largura * k), Math.round(p.altura * k));
      pequena.getContext('2d').drawImage(grande, 0, 0, pequena.width, pequena.height);
      await api(`/projetos/${id}/capa`, { metodo: 'PUT', bruto: await pequena.convertToBlob({ type: 'image/jpeg', quality: 0.82 }) });
    } catch { /* capa é enfeite: não atrapalha o salvamento */ }
  };
  ed.salvar = async () => {
    clearTimeout(relogioSalvar);
    try { await api(`/projetos/${id}`, { metodo: 'PUT', corpo: JSON.parse(ed.foto()) }); ed.sujo = false; estado.textContent = 'Salvo'; ed.gravarCapa(); }
    catch (e) { estado.textContent = 'Não salvou'; aviso('Não consegui salvar: ' + e.message, 'erro'); }
  };
  const restaurar = (foto) => { ed.projeto = JSON.parse(foto); if (!ed.clipe()) ed.sel = null; ed.marcar(null); };
  ed.desfazer = () => { if (!ed.historico.length) return; ed.futuro.push(ed.foto()); restaurar(ed.historico.pop()); };
  ed.refazer = () => { if (!ed.futuro.length) return; ed.historico.push(ed.foto()); restaurar(ed.futuro.pop()); };
  ed.avisar = () => { for (const f of ed.ouvintes) f(); ed.pedirQuadro(); };
  ed.selecionar = (cid) => { ed.sel = cid; ed.avisar(); };

  // ----- operações de clipe -----
  ed.trilhaLivre = (audio, inicio, duracao) => {
    // Mídia só entra em trilha de vídeo ou de áudio; as de legenda e de texto ficam para legenda e texto.
    const serve = ed.projeto.trilhas.filter((tr) => tr.tipo === (audio ? 'audio' : 'video'));
    const livre = serve.find((tr) => !tr.clipes.some((c) => c.inicio < inicio + duracao - 0.001 && c.inicio + c.duracao > inicio + 0.001));
    if (livre) return livre;
    const nova = { id: novoId(), tipo: audio ? 'audio' : 'video', nome: audio ? `Áudio ${serve.length + 1}` : `Vídeo ${serve.length + 1}`, clipes: [] };
    if (audio) ed.projeto.trilhas.push(nova);
    else { // trilha nova de vídeo fica por cima das outras de vídeo
      let i = ed.projeto.trilhas.findIndex((tr) => tr.tipo === 'video'); if (i < 0) i = ed.projeto.trilhas.findIndex((tr) => ehAudio(tr)); if (i < 0) i = ed.projeto.trilhas.length;
      ed.projeto.trilhas.splice(i, 0, nova);
    }
    return nova;
  };
  ed.adicionarMidia = (m, inicio = ed.t) => {
    const antes = ed.foto();
    const tipo = m.tipo === 'imagem' ? 'imagem' : m.tipo === 'audio' ? 'audio' : 'video';
    const clip = novoClip(tipo, { midia: m.id, inicio, duracao: m.tipo === 'imagem' ? 4 : Math.max(0.2, m.duracao || 4), nome: m.nome });
    ed.trilhaLivre(tipo === 'audio', clip.inicio, clip.duracao).clipes.push(clip);
    ed.sel = clip.id; ed.marcar(antes);
    return clip;
  };
  const novaTrilhaTexto = () => { const n = { id: novoId(), tipo: 'texto', nome: `Texto ${ed.projeto.trilhas.filter((x) => x.tipo === 'texto').length + 1}`, clipes: [] }; const i = ed.projeto.trilhas.findIndex((x) => x.tipo === 'texto'); ed.projeto.trilhas.splice(i < 0 ? 0 : i, 0, n); return n; };
  ed.adicionarClip = (clip) => {
    const antes = ed.foto();
    const tr = clip.tipo === 'legenda' ? (ed.projeto.trilhas.find((x) => x.tipo === 'legenda') || ed.trilhaLivre(false, clip.inicio, clip.duracao))
      : clip.tipo === 'texto' ? (ed.projeto.trilhas.find((x) => x.tipo === 'texto' && !x.clipes.some((c) => c.inicio < clip.inicio + clip.duracao && c.inicio + c.duracao > clip.inicio)) || novaTrilhaTexto())
        : ed.trilhaLivre(clip.tipo === 'audio', clip.inicio, clip.duracao);
    if (clip.tipo === 'cor') { // fundo colorido vai para a trilha visual mais de baixo
      const visuais = ed.projeto.trilhas.filter((x) => x.tipo === 'video'); (visuais.at(-1) || tr).clipes.push(clip);
    } else tr.clipes.push(clip);
    ed.sel = clip.id; ed.marcar(antes);
  };
  ed.apagar = () => { const c = ed.clipe(); if (!c) return; ed.mudar(() => { const tr = ed.trilhaDe(c.id); tr.clipes = tr.clipes.filter((x) => x.id !== c.id); ed.sel = null; }); };
  ed.duplicar = () => {
    const c = ed.clipe(); if (!c) return;
    ed.mudar(() => { const copia = JSON.parse(JSON.stringify(c, limpar)); copia.id = novoId(); copia.inicio = c.inicio + c.duracao; ed.trilhaDe(c.id).clipes.push(copia); ed.sel = copia.id; });
  };
  ed.dividir = () => {
    const c = ed.clipe(); const t = ed.t;
    if (!c || t <= c.inicio + 0.05 || t >= c.inicio + c.duracao - 0.05) return aviso('Selecione um clipe e ponha a agulha no meio dele para dividir.', 'info');
    ed.mudar(() => {
      const corte = t - c.inicio;
      const b = JSON.parse(JSON.stringify(c, limpar)); b.id = novoId(); b.inicio = t; b.duracao = c.duracao - corte;
      if ('corte' in c) b.corte = (c.corte || 0) + corte * (c.velocidade || 1);
      // Quadros-chave e palavras da legenda seguem cada metade.
      for (const p of Object.keys(c.kf || {})) {
        const vNoCorte = valor(c, p, corte);
        b.kf[p] = [{ t: 0, v: vNoCorte, e: 'suave' }, ...c.kf[p].filter((k) => k.t > corte).map((k) => ({ ...k, t: k.t - corte }))];
        c.kf[p] = [...c.kf[p].filter((k) => k.t < corte), { t: corte, v: vNoCorte, e: 'suave' }];
      }
      if (c.legenda) {
        b.legenda.palavras = c.legenda.palavras.filter((w) => w.s >= corte).map((w) => ({ ...w, s: w.s - corte, e: w.e - corte }));
        c.legenda.palavras = c.legenda.palavras.filter((w) => w.s < corte);
      }
      b.entrada = { tipo: 'nenhuma', dur: 0.3 }; c.saida = { tipo: 'nenhuma', dur: 0.3 };
      c.duracao = corte; c.fadeOut = 0; b.fadeIn = 0;
      ed.trilhaDe(c.id).clipes.push(b);
    });
  };
  // Põe (ou atualiza) um valor animável, criando quadro-chave se a propriedade já for animada.
  ed.definir = (clip, prop, v) => {
    const kf = clip.kf?.[prop];
    if (kf?.length) {
      const tl = Math.max(0, Math.min(clip.duracao, ed.t - clip.inicio));
      const k = kf.find((x) => Math.abs(x.t - tl) < 0.04);
      if (k) k.v = v; else { kf.push({ t: tl, v, e: 'suave' }); kf.sort((a, b) => a.t - b.t); }
    } else clip[prop] = v;
  };

  // ----- tela -----
  const estado = h('span.estado', 'Salvo');
  const nome = h('input.nome-projeto', { value: projeto.nome, title: 'Nome do projeto', onchange: () => ed.mudar((p) => { p.nome = nome.value.trim() || 'Short sem nome'; }) });
  const btnTocar = h('button.icone.grande', { title: 'Tocar / pausar (Espaço)', onclick: () => ed.alternar() }, '▶');
  const relogio = h('span.relogio', '0:00.0 / 0:00.0');
  const canvas = h('canvas', { width: projeto.largura, height: projeto.altura });
  const ctx = canvas.getContext('2d');
  const palco = h('div.palco', canvas);
  const esquerda = h('aside.painel.esq');
  const direita = h('aside.painel.dir');
  const linha = h('section.linha');
  // Área segura: esqueleto da interface de cada app por cima da prévia (não vai para o vídeo exportado)
  const selSegura = h('select.sel-segura', { title: 'Mostra onde a interface de cada app cobre o vídeo' }, PLATAFORMAS.map(([v, t]) => h('option', { value: v }, t)));
  try { selSegura.value = localStorage.getItem('ss.areaSegura') || ''; } catch { /* sem armazenamento */ }
  ed.guias = selSegura.value || false;
  selSegura.addEventListener('change', () => { ed.guias = selSegura.value || false; try { localStorage.setItem('ss.areaSegura', selSegura.value); } catch { /* sem armazenamento */ } ed.pedirQuadro(); });
  const barra = h('div.ed-barra',
    h('a.botao.fantasma', { href: '#/' }, '← Projetos'), nome, estado,
    h('span.esp'),
    h('button.icone', { title: 'Desfazer (Ctrl+Z)', onclick: () => ed.desfazer() }, '↶'),
    h('button.icone', { title: 'Refazer (Ctrl+Y)', onclick: () => ed.refazer() }, '↷'),
    btnTocar, relogio,
    selSegura,
    h('span.esp'),
    h('a.botao', { href: `#/versoes/${id}`, title: 'Histórico de versões: assistir, comparar, comentar e voltar' }, '🕘 Versões'),
    h('a.botao', { href: `#/criar/${id}` }, '✦ Criar com IA'),
    h('button.botao.primario', { onclick: () => abrirExportar(ed) }, 'Exportar MP4'),
  );
  tela.replaceChildren(h('div.editor', barra, h('div.ed-meio', esquerda, palco, direita), linha));
  const soltarLayout = ligarLayout(tela.querySelector('.editor')); // alças para mudar o tamanho dos painéis

  // ----- desenho -----
  let pedido = false;
  ed.pedirQuadro = () => { if (!pedido) { pedido = true; requestAnimationFrame(quadro); } };
  function quadro() {
    pedido = false;
    if (canvas.width !== ed.projeto.largura || canvas.height !== ed.projeto.altura) { canvas.width = ed.projeto.largura; canvas.height = ed.projeto.altura; }
    ed.caixas = desenhar(ctx, ed.projeto, ed.t, ed.recursos, { guias: ed.guias });
    const s = ed.caixas.find((c) => c.clip.id === ed.sel);
    if (s && !ed.tocando) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
      ctx.strokeStyle = '#4da3ff'; ctx.lineWidth = 5; ctx.strokeRect(-s.w / 2, -s.h / 2, s.w, s.h);
      ctx.fillStyle = '#fff'; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.arc(a * s.w / 2, b * s.h / 2, 13, 0, 7); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    relogio.textContent = `${fmtTempo(ed.t)} / ${fmtTempo(fimDoProjeto(ed.projeto))}`;
  }

  // ----- reprodução -----
  let t0 = 0, relogio0 = 0, laço = 0;
  ed.irPara = (t, manterTocando) => {
    ed.t = Math.max(0, Math.min(ed.fim(), t));
    if (ed.tocando && !manterTocando) { t0 = ed.t; relogio0 = performance.now(); }
    ed.recursos.sincronizar(ed.projeto, ed.t, ed.tocando);
    ed.aoTempo?.(); ed.pedirQuadro();
  };
  ed.alternar = () => {
    ed.tocando = !ed.tocando; btnTocar.textContent = ed.tocando ? '❚❚' : '▶';
    if (ed.tocando) {
      if (ed.t >= ed.fim() - 0.03) ed.t = 0;
      t0 = ed.t; relogio0 = performance.now();
      const passo = () => {
        if (!ed.tocando) return;
        ed.t = t0 + (performance.now() - relogio0) / 1000;
        if (ed.t >= ed.fim()) { ed.t = ed.fim(); ed.alternar(); return; }
        ed.recursos.sincronizar(ed.projeto, ed.t, true);
        ed.aoTempo?.(); quadro();
        laço = requestAnimationFrame(passo);
      };
      laço = requestAnimationFrame(passo);
    } else { cancelAnimationFrame(laço); ed.recursos.sincronizar(ed.projeto, ed.t, false); ed.avisar(); }
  };

  // ----- arrastar na prévia -----
  const paraProjeto = (e) => { const r = canvas.getBoundingClientRect(); const k = ed.projeto.largura / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k }; };
  canvas.addEventListener('pointerdown', (e) => {
    const p = paraProjeto(e);
    const dentro = (c, folga = 0) => { const dx = p.x - c.x, dy = p.y - c.y, co = Math.cos(-c.rot), si = Math.sin(-c.rot); const lx = dx * co - dy * si, ly = dx * si + dy * co; return { lx, ly, ok: Math.abs(lx) <= c.w / 2 + folga && Math.abs(ly) <= c.h / 2 + folga }; };
    const atual = ed.caixas.find((c) => c.clip.id === ed.sel);
    let alvo = null, modo = 'mover';
    if (atual) {
      const d = dentro(atual, 30);
      if (d.ok && Math.abs(Math.abs(d.lx) - atual.w / 2) < 34 && Math.abs(Math.abs(d.ly) - atual.h / 2) < 34) { alvo = atual; modo = 'escala'; }
    }
    if (!alvo) alvo = ed.caixas.find((c) => c.clip.id === ed.sel && dentro(c).ok && e.altKey === false && c.clip.tipo !== 'cor') || ed.caixas.find((c) => dentro(c).ok);
    if (!alvo) { ed.selecionar(null); return; }
    if (ed.sel !== alvo.clip.id) ed.selecionar(alvo.clip.id);
    if (ed.tocando) return;
    const clip = alvo.clip, tl = ed.t - clip.inicio, antes = ed.foto();
    const ini = { x: valor(clip, 'x', tl), y: valor(clip, 'y', tl), esc: valor(clip, 'escala', tl), dist: Math.hypot(p.x - alvo.x, p.y - alvo.y) || 1 };
    let mexeu = false;
    canvas.setPointerCapture(e.pointerId);
    const mover = (ev) => {
      const q = paraProjeto(ev); mexeu = true;
      if (modo === 'escala') ed.definir(clip, 'escala', Math.max(0.05, +(ini.esc * Math.hypot(q.x - alvo.x, q.y - alvo.y) / ini.dist).toFixed(3)));
      else {
        let nx = ini.x + (q.x - p.x), ny = ini.y + (q.y - p.y);
        if (Math.abs(nx) < 14) nx = 0; if (Math.abs(ny) < 14) ny = 0; // ímã no centro
        ed.definir(clip, 'x', Math.round(nx)); ed.definir(clip, 'y', Math.round(ny));
      }
      ed.pedirQuadro();
    };
    const soltar = () => { canvas.removeEventListener('pointermove', mover); canvas.removeEventListener('pointerup', soltar); if (mexeu) ed.marcar(antes); };
    canvas.addEventListener('pointermove', mover); canvas.addEventListener('pointerup', soltar);
  });

  // ----- soltar arquivos em qualquer lugar do editor -----
  ed.enviar = async (arquivos) => {
    for (const arq of arquivos) {
      try { const m = await comProcesso(`Enviando ${arq.name}`, (pr) => enviarArquivo(id, arq, (fr) => pr.progresso(fr, fr >= 1 ? 'Lendo o arquivo…' : null))); ed.mudar((p) => { p.midia.push(m); }); }
      catch { /* o cartão do processo já mostrou o erro */ }
    }
  };
  const raiz = tela.firstChild;
  raiz.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  raiz.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); ed.enviar([...e.dataTransfer.files]); } });

  // ----- atalhos -----
  const teclas = (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (document.querySelector('.modal')) return;
    const passo = 1 / ed.projeto.fps;
    if (e.code === 'Space') { e.preventDefault(); ed.alternar(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? ed.refazer() : ed.desfazer(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); ed.refazer(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); ed.duplicar(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ed.salvar(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); ed.apagar(); }
    else if (e.key.toLowerCase() === 's') ed.dividir();
    else if (e.key === 'ArrowLeft') { e.preventDefault(); ed.irPara(ed.t - (e.shiftKey ? 1 : passo)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); ed.irPara(ed.t + (e.shiftKey ? 1 : passo)); }
    else if (e.key === 'Home') ed.irPara(0);
    else if (e.key === 'End') ed.irPara(ed.fim());
  };
  window.addEventListener('keydown', teclas);
  const antesDeSair = () => { if (ed.sujo) navigator.sendBeacon?.(`/api/projetos/${id}`, new Blob([ed.foto()], { type: 'application/json' })); };

  // ----- painéis -----
  montarPainelEsquerdo(ed, esquerda);
  montarProps(ed, direita);
  montarLinha(ed, linha);
  ed.recursos.preparar(ed.projeto);
  await document.fonts.ready;
  ed.avisar();
  // primeira capa: espera as imagens e os vídeos carregarem
  ed.recursos.esperarImagens().then(() => setTimeout(() => ed.gravarCapa(true), 600));

  // Chamado pelo roteador ao sair do editor.
  return async () => {
    soltarLayout?.();
    window.removeEventListener('keydown', teclas);
    if (ed.tocando) ed.alternar();
    ed.recursos.pausarTudo();
    if (ed.sujo) await ed.salvar(); else antesDeSair();
    await ed.gravarCapa(true);
  };
}
