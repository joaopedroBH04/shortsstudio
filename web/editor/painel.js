// Painel esquerdo do editor: mídia do projeto, elementos prontos e geração com IA.
import { api, h, aviso, tarefa, fmtTempo, comProcesso } from '../api.js';
import { novoClip } from './editor.js';
import { seletor, seletorDeVoz } from '../provedores.js';
import { MODELOS_LEGENDA, aplicarModeloLegenda } from './modelos.js';
import { TRANSICOES, desenhar } from './compositor.js';
import { previaElemento, previaLegenda, previaLook, previaMovimento, previaTransicao } from './previas.js';
import { aplicarMovimento } from './props.js';
import { LOOKS, aplicarLook, editarComIA, legendarFala, tirarSilencios } from './ia.js';

export function montarPainelEsquerdo(ed, raiz) {
  const corpo = h('div.aba-corpo');
  // Abas personalizáveis: arrastar para reordenar, × para fechar, + para reabrir, ⇄ para trocar o painel de lado.
  // A arrumação fica guardada neste navegador.
  const ABAS = { midia: 'Mídia', elementos: 'Texto', legendas: 'Legenda', transicoes: 'Transição', sfx: 'SFX', ia: 'IA' };
  const CHAVE = 'ss.ed-abas';
  const lerArrumacao = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch { return null; } };
  const salvo = lerArrumacao() || {};
  let ordem = (salvo.ordem || Object.keys(ABAS)).filter((id) => ABAS[id]);
  for (const id of Object.keys(ABAS)) if (!ordem.includes(id) && !(salvo.fechadas || []).includes(id)) ordem.push(id); // aba nova aparece sozinha
  if (!ordem.length) ordem = Object.keys(ABAS);
  let lado = salvo.lado === 'direita' ? 'direita' : 'esquerda';
  let atual = ordem.includes(salvo.atual) ? salvo.atual : ordem[0];
  const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ ordem, fechadas: Object.keys(ABAS).filter((id) => !ordem.includes(id)), lado, atual })); } catch { /* sem armazenamento */ } };
  const barra = h('div.abas.abas-ed');
  raiz.replaceChildren(barra, corpo);
  const aplicarLado = () => raiz.closest('.ed-meio')?.classList.toggle('painel-a-direita', lado === 'direita');
  let arrastando = null;
  function pintarBarra() {
    const botoes = ordem.map((id) => {
      const b = h('button', { 'data-aba': id, draggable: 'true', title: 'Arraste para mudar a ordem', onclick: () => { atual = id; guardar(); pintar(); } }, ABAS[id],
        ordem.length > 1 ? h('span.aba-fechar', { title: 'Fechar esta aba (reabre no +)', onclick: (e) => { e.stopPropagation(); ordem = ordem.filter((x) => x !== id); if (atual === id) atual = ordem[0]; guardar(); pintarBarra(); pintar(); } }, '×') : null);
      b.addEventListener('dragstart', (e) => { arrastando = id; b.classList.add('arrastando'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', id); } catch { /* segue */ } });
      b.addEventListener('dragend', () => { arrastando = null; for (const x of barra.children) x.classList.remove('arrastando', 'alvo-antes', 'alvo-depois'); });
      b.addEventListener('dragover', (e) => { if (!arrastando || arrastando === id) return; e.preventDefault(); const r = b.getBoundingClientRect(); const antes = e.clientX < r.left + r.width / 2; b.classList.toggle('alvo-antes', antes); b.classList.toggle('alvo-depois', !antes); });
      b.addEventListener('dragleave', () => b.classList.remove('alvo-antes', 'alvo-depois'));
      b.addEventListener('drop', (e) => {
        e.preventDefault(); if (!arrastando || arrastando === id) return;
        const r = b.getBoundingClientRect(); const antes = e.clientX < r.left + r.width / 2;
        ordem = ordem.filter((x) => x !== arrastando); ordem.splice(ordem.indexOf(id) + (antes ? 0 : 1), 0, arrastando);
        guardar(); pintarBarra(); pintar();
      });
      return b;
    });
    const fechadas = Object.keys(ABAS).filter((id) => !ordem.includes(id));
    const bMais = fechadas.length ? h('button.aba-acao', { title: 'Reabrir uma aba fechada', onclick: (e) => {
      e.stopPropagation();
      document.querySelectorAll('.aba-menu').forEach((m) => m.remove());
      const menu = h('div.aba-menu', fechadas.map((id) => h('button', { onclick: () => { ordem.push(id); atual = id; guardar(); menu.remove(); pintarBarra(); pintar(); } }, '+ ' + ABAS[id])));
      const r = e.currentTarget.getBoundingClientRect(); menu.style.left = Math.min(r.left, innerWidth - 180) + 'px'; menu.style.top = (r.bottom + 4) + 'px';
      document.body.append(menu); setTimeout(() => document.addEventListener('click', () => menu.remove(), { once: true }), 0);
    } }, '+') : null;
    const bLado = h('button.aba-acao', { title: lado === 'esquerda' ? 'Levar este painel para a direita' : 'Levar este painel para a esquerda', onclick: () => { lado = lado === 'esquerda' ? 'direita' : 'esquerda'; guardar(); aplicarLado(); pintarBarra(); } }, '⇄');
    barra.replaceChildren(...[...botoes, bMais, bLado].filter(Boolean));
    for (const b of barra.querySelectorAll('[data-aba]')) b.classList.toggle('on', b.dataset.aba === atual);
  }
  pintarBarra(); setTimeout(aplicarLado, 0);

  // ---------- Mídia ----------
  function abaMidia() {
    const arq = h('input', { type: 'file', multiple: true, accept: 'video/*,image/*,audio/*', style: { display: 'none' }, onchange: () => { ed.enviar([...arq.files]); arq.value = ''; } });
    const lista = h('div.midias', ed.projeto.midia.length ? ed.projeto.midia.slice().reverse().map((m) => {
      const mini = m.tipo === 'imagem' ? h('img', { src: m.url, loading: 'lazy' }) : m.tipo === 'video' ? h('video', { src: m.url + '#t=0.5', preload: 'metadata', muted: true }) : h('div.onda', '♪');
      return h('div.midia', { title: `${m.nome}\nClique para pôr na linha do tempo, na posição da agulha.` , onclick: () => ed.adicionarMidia(m) },
        mini, h('span.nome', m.nome), h('span.dur', m.tipo === 'imagem' ? 'imagem' : fmtTempo(m.duracao)),
        h('button.mini.tirar', { title: 'Tirar da lista (o arquivo fica na pasta do projeto)', onclick: (e) => { e.stopPropagation(); const usado = ed.projeto.trilhas.some((t) => t.clipes.some((c) => c.midia === m.id)); if (usado) return aviso('Essa mídia está em uso na linha do tempo.', 'info'); ed.mudar((p) => { p.midia = p.midia.filter((x) => x.id !== m.id); }); } }, '×'));
    }) : h('p.dica', 'Nenhuma mídia ainda. Envie vídeos, imagens e áudios, ou arraste os arquivos para cá.'));
    return [h('button.botao.primario.cheio', { onclick: () => arq.click() }, '+ Enviar arquivos'), arq, lista];
  }

  // ---------- Elementos ----------
  // Elementos de texto e cor, cada um com a prévia de como entra no vídeo.
  const ELEMENTOS = [
    ['Título', 'Texto grande com contorno, com pulo na entrada', (t) => novoClip('texto', { inicio: t, duracao: 3, y: -520, entrada: { tipo: 'pulo', dur: 0.35 } })],
    ['Texto simples', 'Texto menor, sem caixa alta', (t) => novoClip('texto', { inicio: t, duracao: 3, texto: { conteudo: 'Texto', fonte: 'Montserrat', tamanho: 64, cor: '#ffffff', contorno: 5, corContorno: '#000000', fundo: '', caixaAlta: false, sombra: 8, alinhamento: 'centro' } })],
    ['Faixa com texto', 'Texto sobre uma faixa colorida', (t) => novoClip('texto', { inicio: t, duracao: 3, y: -700, texto: { conteudo: 'PARTE 1', fonte: 'Anton', tamanho: 84, cor: '#111111', contorno: 0, corContorno: '#000000', fundo: '#ffd60a', caixaAlta: true, sombra: 0, alinhamento: 'centro' }, entrada: { tipo: 'deslizaE', dur: 0.3 } })],
    ['Pergunta', 'Pergunta no topo para segurar quem assiste', (t) => novoClip('texto', { inicio: t, duracao: 3, y: -560, texto: { conteudo: 'VOCÊ SABIA?', fonte: 'Luckiest Guy', tamanho: 110, cor: '#ffd60a', contorno: 10, corContorno: '#000000', fundo: '', caixaAlta: true, sombra: 0, alinhamento: 'centro' }, entrada: { tipo: 'zoom', dur: 0.3 } })],
    ['Número grande', 'Um número ou dado em destaque', (t) => novoClip('texto', { inicio: t, duracao: 2.5, y: -80, texto: { conteudo: '97%', fonte: 'Anton', tamanho: 260, cor: '#ffffff', contorno: 12, corContorno: '#000000', fundo: '', caixaAlta: true, sombra: 20, alinhamento: 'centro' }, entrada: { tipo: 'soco', dur: 0.35 } })],
    ['Chamada final', 'Convite no fim do vídeo', (t) => novoClip('texto', { inicio: t, duracao: 3, y: 520, texto: { conteudo: 'Siga para a parte 2', fonte: 'Montserrat', peso: 900, tamanho: 64, cor: '#ffffff', contorno: 0, corContorno: '#000000', fundo: '#000000cc', caixaAlta: false, sombra: 0, alinhamento: 'centro' }, entrada: { tipo: 'deslizaB', dur: 0.3 } })],
    ['Fundo colorido', 'Cor ou degradê cobrindo a tela', (t) => novoClip('cor', { inicio: t, duracao: 5 })],
    ['Escurecer', 'Camada preta meio transparente, para o texto ler melhor', (t) => novoClip('cor', { inicio: t, duracao: 4, cor: '#000000', cor2: '', opacidade: 0.45 })],
    ['Legenda vazia', 'Clipe de legenda para preencher depois', (t) => novoClip('legenda', { inicio: t, duracao: 5 })],
  ];
  function abaElementos() {
    return [
      h('p.dica', 'Clique para pôr na posição da agulha. A prévia mostra como entra no vídeo.'),
      h('div.grade-previas', ELEMENTOS.map(([nome, dica, fazer]) => h('button.cartao-previa', { title: dica, onclick: () => ed.adicionarClip(fazer(ed.t)) }, previaElemento(fazer(0), { larguraVideo: ed.projeto.largura }), h('span', nome)))),
      h('h4', 'Legendar um áudio'),
      h('p.dica', 'Selecione na linha do tempo um clipe com fala e gere a legenda palavra por palavra (Whisper, no seu PC).'),
      h('button.botao.cheio', { onclick: legendar }, 'Gerar legenda do clipe selecionado'),
    ];
  }
  async function legendar(e) {
    const c = ed.clipe(); const m = c && ed.projeto.midia.find((x) => x.id === c.midia);
    if (!c || !m || !(c.tipo === 'audio' || (c.tipo === 'video' && m.temAudio))) return aviso('Selecione um clipe de áudio (ou de vídeo com som).', 'info');
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Ouvindo… (pode levar um minuto)';
    try {
      const r = await tarefa('/gerar/legenda', { projeto: ed.projeto.id, midia: m.id });
      const vel = c.velocidade || 1, ini = c.corte || 0;
      const palavras = r.palavras.map((w) => ({ w: w.w, s: (w.s - ini) / vel, e: (w.e - ini) / vel })).filter((w) => w.e > 0 && w.s < c.duracao);
      if (!palavras.length) throw new Error('Não achei fala nesse trecho.');
      ed.adicionarClip(novoClip('legenda', { inicio: c.inicio, duracao: c.duracao, legenda: { palavras, porVez: 2, corDestaque: '#ffd60a', destaques: [] } }));
      aviso(`Legenda criada com ${palavras.length} palavras.`);
    } catch (err) { aviso(err.message, 'erro', 7000); }
    b.disabled = false; b.textContent = 'Gerar legenda do clipe selecionado';
  }

  // ---------- Legendas (modelos prontos) ----------
  // Miniatura desenhada pelo próprio compositor: o cartão mostra exatamente como a legenda sai.
  function miniaturaLegenda(modelo) {
    const cv = h('canvas', { width: 300, height: 120 });
    const palavras = [{ w: 'Sua', s: 0, e: 0.3 }, { w: 'legenda', s: 0.3, e: 0.7 }, { w: 'aqui', s: 0.7, e: 1 }];
    const clip = { id: 'm', tipo: 'legenda', inicio: 0, duracao: 2, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1, texto: {}, legenda: { palavras, destaques: ['aqui'] } };
    aplicarModeloLegenda(clip, modelo.id, 300 * 1.55);
    clip.legenda.porVez = 3;
    const proj = { largura: 300, altura: 120, fundo: '#1a2030', trilhas: [{ tipo: 'legenda', clipes: [clip] }] };
    desenhar(cv.getContext('2d'), proj, 0.5, { pegar: () => null });
    return cv;
  }
  function abaLegendas() {
    const alvos = () => { const c = ed.clipe(); return c?.tipo === 'legenda' ? [c] : ed.projeto.trilhas.flatMap((t) => t.clipes).filter((x) => x.tipo === 'legenda'); };
    const aplicar = (m) => {
      const l = alvos(); if (!l.length) return aviso('Este projeto ainda não tem legenda. Crie uma em Texto → "Gerar legenda do clipe selecionado".', 'info');
      ed.mudar(() => { for (const c of l) aplicarModeloLegenda(c, m.id, ed.projeto.largura); });
      aviso(`Modelo "${m.nome}" aplicado em ${l.length} legenda(s).`);
    };
    return [h('p.dica', 'Clique para aplicar na legenda selecionada (ou em todas, se nenhuma estiver selecionada). As palavras e os tempos não mudam.'),
      h('div.modelos-legenda', MODELOS_LEGENDA.map((m) => h('button.modelo-leg', { title: m.dica, onclick: () => aplicar(m) }, previaLegenda(m.id), h('b', m.nome), h('small', m.dica))))];
  }

  // ---------- Transições ----------
  function abaTransicoes() {
    let lado = 'entrada';
    const dur = h('input', { type: 'range', min: 0.08, max: 1.5, step: 0.02, value: 0.35, title: 'Duração da transição' });
    const rot = h('small.dica', '0,35 s');
    dur.addEventListener('input', () => { rot.textContent = (+dur.value).toFixed(2).replace('.', ',') + ' s'; });
    const bLado = (id, nome) => h('button', { 'data-lado': id, onclick: (e) => { lado = id; for (const b of e.currentTarget.parentNode.children) b.classList.toggle('on', b.dataset.lado === lado); } }, nome);
    const aplicar = (tipo) => {
      const c = ed.clipe();
      if (!c || c.tipo === 'audio') return aviso('Selecione um clipe de vídeo, imagem ou texto na linha do tempo.', 'info');
      ed.mudar(() => { for (const l of (lado === 'ambos' ? ['entrada', 'saida'] : [lado])) c[l] = { tipo, dur: +dur.value }; });
      // mostra o efeito: volta a agulha para um pouco antes e toca
      const inicio = lado === 'saida' ? c.inicio + c.duracao - (+dur.value) - 0.4 : c.inicio - 0.25;
      ed.irPara(Math.max(0, inicio)); if (!ed.tocando) ed.alternar();
      setTimeout(() => { if (ed.tocando) ed.alternar(); }, ((+dur.value) + 1.1) * 1000);
    };
    const familias = [...new Set(TRANSICOES.map((t) => t[2]))];
    const ladoEl = h('div.abas.mini', bLado('entrada', 'Entrada'), bLado('saida', 'Saída'), bLado('ambos', 'As duas'));
    ladoEl.firstChild.classList.add('on');
    const emTodas = h('button.botao.cheio', { title: 'Sorteia uma transição de entrada para cada clipe das trilhas de vídeo', onclick: () => {
      const opcoes = TRANSICOES.filter((t) => !['nenhuma', 'pisca', 'vira', 'persiana'].includes(t[0])).map((t) => t[0]);
      let n = 0;
      ed.mudar((p) => { for (const tr of p.trilhas) if (tr.tipo === 'video') tr.clipes.filter((c) => c.tipo !== 'cor').sort((a, b) => a.inicio - b.inicio).forEach((c, i) => { if (i === 0) return; c.entrada = { tipo: opcoes[(i * 7 + c.id.charCodeAt(0)) % opcoes.length], dur: +dur.value }; n++; }); });
      aviso(`Transições variadas em ${n} clipes.`);
    } }, '🎲 Variar em todas as cenas');
    return [h('p.dica', 'Selecione um clipe e clique na transição. Ela toca na prévia em seguida.'), ladoEl,
      h('label.campo', h('span', 'Duração'), dur), rot,
      familias.map((fam) => [h('h4', fam), h('div.grade-previas', TRANSICOES.filter((t) => t[2] === fam).map(([id, nome]) => h('button.cartao-previa', { title: nome, onclick: () => aplicar(id) }, id === 'nenhuma' ? previaTransicao('nenhuma') : previaTransicao(id), h('span', nome))))]),
      h('h4', 'Movimento de câmera'),
      h('p.dica', 'Para imagens e vídeos: a câmera passeia sobre a cena.'),
      h('div.grade-previas', [['aprox', 'Aproximar'], ['afasta', 'Afastar'], ['esqdir', 'Para a direita'], ['diresq', 'Para a esquerda'], ['sobe', 'Subir'], ['desce', 'Descer'], ['soco', 'Soco'], ['nenhum', 'Parado']].map(([id, nome]) => h('button.cartao-previa', { title: nome, onclick: () => {
        const c = ed.clipe(); if (!c || !(c.tipo === 'imagem' || c.tipo === 'video')) return aviso('Selecione uma imagem ou um vídeo na linha do tempo.', 'info');
        ed.mudar(() => aplicarMovimento(c, id, ed.projeto.largura)); ed.irPara(c.inicio); if (!ed.tocando) ed.alternar(); setTimeout(() => { if (ed.tocando) ed.alternar(); }, Math.min(3000, c.duracao * 1000));
      } }, previaMovimento(id), h('span', nome)))),
      emTodas];
  }

  // ---------- SFX ----------
  // Biblioteca de sons (1300+): subabas por categoria, ouvir antes e pôr na agulha com um clique.
  let sonsCache = null, sfxGrupo = '', sfxBusca = '', sfxLimite = 60;
  const tocador = new Audio(); let tocandoId = null;
  // os sons antigos usam categorias da biblioteca; junta com as subabas do pacote CC0 para não repetir
  const MESMA = { 'ambiente': 'ambiente', 'impacto': 'impacto', 'transição/whoosh': 'transição', 'ui/clique': 'interface', 'comédia': 'desenho animado', 'natureza': 'bichos', 'efeitos': 'objetos', 'músicas': 'vinheta', 'terror': 'terror' };
  const grupoDe = (s) => { const g = (s.origem === 'importado-cc0' && s.tags?.[0] ? s.tags[0] : s.categoria || 'outros').toLowerCase(); return MESMA[g] || g; };
  const nomeGrupo = (g) => g.charAt(0).toUpperCase() + g.slice(1);
  const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  async function abaSfx() {
    if (!sonsCache) { const r = await api('/sons'); sonsCache = r.sons || r; }
    const grupos = [...new Set(sonsCache.map(grupoDe))].sort((a, b) => a.localeCompare(b, 'pt'));
    if (sfxGrupo && !grupos.includes(sfxGrupo)) sfxGrupo = '';
    const lista = h('div.sfx-lista');
    const subabas = h('div.sfx-subabas');
    const busca = h('input', { type: 'search', placeholder: 'Buscar som (whoosh, porta, risada…)', value: sfxBusca });
    function pintarSubabas() {
      subabas.replaceChildren(...['', ...grupos].map((g) => h(g === sfxGrupo ? 'button.on' : 'button', { onclick: () => { sfxGrupo = g; sfxLimite = 60; pintarSubabas(); pintarLista(); } }, g ? nomeGrupo(g) : 'Todos', h('small', String(g ? sonsCache.filter((s) => grupoDe(s) === g).length : sonsCache.length)))));
    }
    async function usar(s, b) {
      b.disabled = true;
      try {
        const r = await api('/sons/' + s.id + '/usar', { metodo: 'POST', corpo: { projeto: ed.projeto.id } });
        if (!ed.projeto.midia.some((m) => m.id === r.midia.id)) ed.projeto.midia.push(r.midia);
        ed.adicionarMidia(r.midia);
        aviso('"' + s.nome + '" na linha do tempo, na posição da agulha.');
      } catch (e) { aviso(e.message, 'erro'); }
      b.disabled = false;
    }
    function ouvir(s, b) {
      if (tocandoId === s.id && !tocador.paused) { tocador.pause(); b.textContent = '▶'; tocandoId = null; return; }
      for (const x of lista.querySelectorAll('.sfx-play')) x.textContent = '▶';
      tocador.src = '/api/sons/arquivo/' + s.id; tocador.currentTime = 0; tocador.play().catch(() => {}); tocandoId = s.id; b.textContent = '❚❚';
      tocador.onended = () => { b.textContent = '▶'; tocandoId = null; };
    }
    const fmt = (d) => (d >= 60 ? Math.floor(d / 60) + ':' + String(Math.round(d % 60)).padStart(2, '0') : (+d || 0).toFixed(1).replace('.', ',') + ' s');
    function pintarLista() {
      const q = semAcento(sfxBusca);
      const l = sonsCache.filter((s) => (!sfxGrupo || grupoDe(s) === sfxGrupo) && (!q || semAcento(s.nome + ' ' + (s.tags || []).join(' ') + ' ' + s.categoria).includes(q)));
      lista.replaceChildren(...l.slice(0, sfxLimite).map((s) => {
        const bPlay = h('button.sfx-play', { title: 'Ouvir', onclick: (e) => ouvir(s, e.currentTarget) }, tocandoId === s.id ? '❚❚' : '▶');
        const bUsar = h('button.sfx-usar', { title: 'Pôr na linha do tempo, na agulha' }, '+'); bUsar.addEventListener('click', () => usar(s, bUsar));
        return h('div.sfx-item', { title: s.nome + '\n' + (s.licenca || '') }, bPlay, h('div.sfx-nome', h('b', s.nome), h('small', fmt(s.duracao) + (s.creditoObrigatorio ? ' · pede crédito' : ''))), bUsar);
      }), ...(l.length > sfxLimite ? [h('button.botao.pequeno.cheio', { onclick: () => { sfxLimite += 120; pintarLista(); } }, 'Mostrar mais (' + (l.length - sfxLimite) + ')')] : []), ...(l.length ? [] : [h('p.dica', 'Nenhum som com essa busca.')]));
    }
    busca.addEventListener('input', () => { sfxBusca = busca.value.trim(); sfxLimite = 60; pintarLista(); });
    pintarSubabas(); pintarLista();
    return [h('p.dica', '▶ ouve, + põe na agulha. Sons livres de direitos; os que pedem crédito avisam.'), busca, subabas, lista];
  }

  // ---------- IA ----------
  async function abaIA() {
    const caixa = h('div');
    try {
      const estado = h('pre.log');
      const log = (l) => { estado.textContent = (estado.textContent + '\n' + l).trim().split('\n').slice(-6).join('\n'); };
      const rodar = async (botao, caminho, corpoFn, depois) => {
        botao.disabled = true; estado.textContent = '';
        try { const r = await tarefa(caminho, corpoFn(), log); if (r?.midia) { ed.projeto.midia.push(r.midia); ed.marcar(null); } await depois?.(r); }
        catch (err) { aviso(err.message, 'erro', 8000); log('Erro: ' + err.message); }
        botao.disabled = false;
      };
      // imagem
      const sImg = await seletor('imagem');
      const pImg = h('textarea', { rows: 3, placeholder: 'Descreva a imagem (em inglês costuma sair melhor)' });
      const bImg = h('button.botao.cheio', 'Gerar imagem');
      bImg.addEventListener('click', () => pImg.value.trim() ? rodar(bImg, '/gerar/imagem', () => ({ projeto: ed.projeto.id, ...sImg.valor(), prompt: pImg.value.trim() }), (r) => ed.adicionarMidia(r.midia)) : aviso('Escreva o que a imagem deve mostrar.', 'info'));
      // voz
      let voz = null;
      const sVoz = await seletor('tts', { comModelo: false, aoMudar: () => voz?.carregar() });
      voz = await seletorDeVoz(() => sVoz.valor().provedor); voz.carregar();
      const pVoz = h('textarea', { rows: 3, placeholder: 'Texto para falar' });
      const bVoz = h('button.botao.cheio', 'Gerar fala');
      bVoz.addEventListener('click', () => pVoz.value.trim() ? rodar(bVoz, '/gerar/fala', () => ({ projeto: ed.projeto.id, provedor: sVoz.valor().provedor, voz: voz.valor(), texto: pVoz.value.trim() }), (r) => ed.adicionarMidia(r.midia)) : aviso('Escreva o texto.', 'info'));
      // clipe
      const sVid = await seletor('video');
      const pVid = h('textarea', { rows: 3, placeholder: 'Movimento do clipe. Se uma imagem estiver selecionada na linha do tempo, ela vira o quadro inicial.' });
      const bVid = h('button.botao.cheio', 'Gerar clipe de vídeo');
      bVid.addEventListener('click', () => { const c = ed.clipe(); return pVid.value.trim() ? rodar(bVid, '/gerar/video', () => ({ projeto: ed.projeto.id, ...sVid.valor(), prompt: pVid.value.trim(), imagemMidia: c?.tipo === 'imagem' ? c.midia : undefined, duracao: 5 }), (r) => ed.adicionarMidia(r.midia)) : aviso('Descreva o clipe.', 'info'); });
      // acervo
      const sAc = await seletor('acervo', { comModelo: false });
      const pAc = h('input', { type: 'text', placeholder: 'Buscar vídeos de acervo (ex.: floresta à noite)' });
      const resAc = h('div.acervo');
      const bAc = h('button.botao.cheio', 'Buscar no acervo');
      bAc.addEventListener('click', async () => {
        if (!pAc.value.trim()) return; bAc.disabled = true;
        try {
          const l = await comProcesso('Buscando no acervo', () => api('/acervo/buscar', { metodo: 'POST', corpo: { provedor: sAc.valor().provedor, busca: pAc.value.trim(), tipo: 'video', orientacao: ed.projeto.altura > ed.projeto.largura ? 'vertical' : ed.projeto.altura === ed.projeto.largura ? 'quadrado' : 'horizontal', quantidade: 12 } }));
          resAc.replaceChildren(...(l.length ? l.map((it) => h('button.item', { title: `${it.autor || ''} · ${Math.round(it.duracao || 0)} s. Clique para baixar para o projeto.`, onclick: (ev) => rodar(ev.currentTarget, '/gerar/acervo', () => ({ projeto: ed.projeto.id, url: it.url, nome: pAc.value.trim(), autor: it.autor, pagina: it.pagina }), (r) => ed.adicionarMidia(r.midia)) }, h('img', { src: it.previa, loading: 'lazy' }))) : [h('p.dica', 'Nada encontrado.')]));
        } catch (err) { aviso(err.message, 'erro', 7000); }
        bAc.disabled = false;
      });
      // ----- editar o vídeo por pedido -----
      const sEd = await seletor('llm');
      const pEd = h('textarea', { rows: 3, placeholder: 'Diga o que fazer. Ex.: "tire as pausas, ponha legenda no estilo caixa, destaque as palavras fortes, cor de cinema e transições variadas" ou "corte a parte em que ele repete a frase".' });
      const bEd = h('button.botao.primario.cheio', '✦ Editar com IA');
      const ocupado = async (botao, fn) => { botao.disabled = true; estado.textContent = ''; try { await fn(); } catch (err) { aviso(err.message, 'erro', 8000); log('Erro: ' + err.message); } botao.disabled = false; };
      bEd.addEventListener('click', () => pEd.value.trim() ? ocupado(bEd, async () => {
        const r = await editarComIA(ed, { pedido: pEd.value.trim(), ...sEd.valor() }, log);
        if (r.explicacao) log(r.explicacao);
        for (const l of r.feito) log('• ' + l);
        aviso(r.feito.length ? `Edição aplicada (${r.feito.length} passo(s)). Ctrl+Z desfaz.` : 'A IA não propôs nenhuma mudança.', r.feito.length ? 'ok' : 'info');
      }) : aviso('Escreva o que você quer mudar no vídeo.', 'info'));
      const atalho = (rot, dica, fn, demora) => { const b = h('button.trans', { title: dica }, rot); b.addEventListener('click', () => ocupado(b, demora ? () => comProcesso(rot.replace(/^\S+\s/, ''), fn) : fn)); return b; };
      const atalhoPrevia = (cv, rot, dica, fn) => { const b = h('button.cartao-previa', { title: dica }, cv, h('span', rot)); b.addEventListener('click', () => ocupado(b, fn)); return b; };
      const ferramentas = h('div.grade-trans',
        atalho('✂ Tirar silêncios', 'Corta as pausas da fala e fecha os buracos', async () => { const r = await tirarSilencios(ed); aviso(r.trechos ? `${r.trechos} pausa(s) cortada(s): ${r.segundos.toFixed(1)} s a menos.` : 'Não achei pausas longas.', 'ok'); }, true),
        atalho('💬 Legendar a fala', 'Legenda palavra por palavra com o Whisper deste PC', async () => { log('Ouvindo o áudio…'); const n = await legendarFala(ed); aviso(`Legenda criada com ${n} palavras.`); }),
        atalho('🎬 Variar transições', 'Uma transição diferente em cada cena', async () => { const { aplicarOperacoes } = await import('./ia.js'); (await aplicarOperacoes(ed, [{ tipo: 'transicoes', transicao: 'variar' }])).forEach(log); }),
        atalho('🎥 Mexer a câmera', 'Movimento de câmera em todas as imagens', async () => { const { aplicarOperacoes } = await import('./ia.js'); (await aplicarOperacoes(ed, [{ tipo: 'movimento', movimento: 'variar' }])).forEach(log); }));
      const looks = h('div.grade-previas.tres', Object.entries(LOOKS).map(([idLook, l]) => atalhoPrevia(previaLook(l.filtros), l.nome, 'Aplica em todas as cenas (ou só no clipe selecionado)', async () => { const c = ed.clipe(); const n = aplicarLook(ed, idLook, c && (c.tipo === 'video' || c.tipo === 'imagem') ? [c] : null); aviso(`${l.nome}: ${n} clipe(s).`); })));
      caixa.append(
        h('h4', 'Editar com IA'), sEd.el, pEd, bEd,
        h('h4', 'Um clique'), ferramentas,
        h('h4', 'Correção de cor'), looks,
        estado,
        h('h4', 'Imagem'), sImg.el, pImg, bImg,
        h('h4', 'Fala (TTS)'), sVoz.el, voz.el, pVoz, bVoz,
        h('h4', 'Clipe de vídeo'), sVid.el, pVid, bVid,
        h('h4', 'Acervo gratuito'), sAc.el, pAc, bAc, resAc,
        h('p.dica', 'Para o vídeo inteiro de uma vez (roteiro, voz, cenas e legenda), use ', h('a', { href: `#/criar/${ed.projeto.id}` }, 'Criar com IA'), '.'));
    } catch (e) { caixa.append(h('p.dica', 'A parte de IA não carregou: ' + e.message)); }
    return [caixa];
  }

  let pintando = 0;
  async function pintar() {
    const vez = ++pintando;
    for (const b of barra.querySelectorAll('[data-aba]')) b.classList.toggle('on', b.dataset.aba === atual);
    if (atual !== 'sfx' && !tocador.paused) tocador.pause();
    if (atual === 'sfx') { if (corpo.dataset.aba === 'sfx') return; corpo.replaceChildren(h('p.dica', 'Carregando sons…')); try { const f = await abaSfx(); if (vez === pintando) { corpo.replaceChildren(...f); corpo.dataset.aba = 'sfx'; } } catch (e) { corpo.replaceChildren(h('p.erro', e.message)); } return; }
    if (atual === 'ia') { if (corpo.dataset.aba === 'ia') return; corpo.replaceChildren(h('p.dica', 'Carregando…')); const f = await abaIA(); if (vez === pintando) { corpo.replaceChildren(...f); corpo.dataset.aba = 'ia'; } return; }
    corpo.dataset.aba = atual;
    corpo.replaceChildren(...[atual === 'midia' ? abaMidia() : atual === 'legendas' ? abaLegendas() : atual === 'transicoes' ? abaTransicoes() : abaElementos()].flat(3).filter(Boolean));
  }
  ed.ouvintes.add(() => { if (atual === 'midia') pintar(); });
  pintar();
}
