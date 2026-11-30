// Tela Sons: efeitos e músicas livres de direitos para montar os vídeos, no modelo de biblioteca.
// Tocar (o servidor responde com Range), copiar o crédito, usar em um projeto (copia para a mídia dele) e enviar som próprio.
import { api, h, aviso, processo, fmtTempo } from './api.js';
import { ckCab, ckSecao, ckCopiar, ckClasseCat, ckEmCartaz, ckChips, ckSeletor, ckBusca, ckModal, ckBate } from './prompts.js';

// cor da capa de cada categoria de som (reaproveita os degradês das outras telas)
const CAPA = { Efeitos: 'Outros', 'Músicas': 'História', Ambiente: 'Curiosidade', 'Transição/whoosh': 'Motion', Impacto: 'Humor', 'UI/clique': 'Animação 2D', Natureza: 'Curiosidade', Terror: 'Terror', 'Comédia': 'Infantil' };
const ORIGENS = [['', 'Toda origem'], ['importado', 'Importados (com licença)'], ['importado-cc0', 'Pacote de efeitos CC0 (1.269)'], ['gerado', 'Gerados aqui'], ['enviado', 'Enviados por mim']];
const licCurta = (s) => (/^CC0/i.test(s.licenca) ? 'CC0 · domínio público' : /CC BY/i.test(s.licenca) ? (/CC BY[- ]SA/i.test(s.licenca) ? 'CC BY-SA' : 'CC BY') + ' · crédito obrigatório' : s.origem === 'gerado' ? 'Gerado aqui · uso livre' : s.licenca.split(/[,(]/)[0].trim().slice(0, 40));
const fmtDur = (s) => (s >= 60 ? fmtTempo(s).replace(/\.\d$/, '') : `${(s || 0).toFixed(s < 10 ? 1 : 0)} s`);

function svgOnda(picos, cor) {
  const ns = 'http://www.w3.org/2000/svg';
  const n = Math.max(1, picos.length), larg = 100 / n;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 40'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  (picos.length ? picos : new Array(48).fill(0.15)).forEach((v, i) => {
    const r = document.createElementNS(ns, 'rect');
    const alt = Math.max(1.2, Math.sqrt(v) * 38);
    r.setAttribute('x', (i * larg + larg * 0.18).toFixed(2)); r.setAttribute('width', (larg * 0.64).toFixed(2));
    r.setAttribute('y', ((40 - alt) / 2).toFixed(2)); r.setAttribute('height', alt.toFixed(2)); r.setAttribute('rx', '0.6'); r.setAttribute('fill', cor);
    svg.append(r);
  });
  return svg;
}
function onda(som) {
  const feito = h('div.ck-onda-feito', svgOnda(som.onda || [], '#ffffff'));
  const el = h('div.ck-onda', svgOnda(som.onda || [], 'rgba(255,255,255,.38)'), feito);
  el._feito = feito;
  return el;
}

export async function abrir(tela) {
  let dados = await api('/sons');
  if (!dados.sons.length) {
    // biblioteca ainda vazia: prepara (importa os sons com licença deste PC e gera os básicos)
    const proc = processo('Preparando a biblioteca de sons');
    try { await api('/sons/preparar', { metodo: 'POST' }); proc.ok(); dados = await api('/sons'); } catch (e) { proc.erro(e.message); }
  }
  let sons = dados.sons;
  const filtro = { categoria: '', origem: '', busca: '' };

  // ---------- um tocador só para a tela
  const audio = new Audio();
  audio.preload = 'none';
  let atual = null; // id tocando
  const ondas = new Map(); // id → [elementos de onda]
  const botoesPlay = new Map(); // id → [botões]
  function marcar() {
    for (const [id, l] of botoesPlay) for (const b of l) { const on = id === atual && !audio.paused; b.textContent = on ? '❚❚' : '▶'; b.title = on ? 'Pausar' : 'Tocar'; b.closest('.ck-som')?.classList.toggle('tocando', on); }
  }
  function progresso() {
    const f = audio.duration ? audio.currentTime / audio.duration : 0;
    for (const [id, l] of ondas) for (const o of l) o._feito.style.clipPath = `inset(0 ${id === atual ? (100 - f * 100).toFixed(1) : 100}% 0 0)`;
  }
  audio.addEventListener('timeupdate', progresso);
  audio.addEventListener('play', marcar); audio.addEventListener('pause', marcar);
  audio.addEventListener('ended', () => { audio.currentTime = 0; progresso(); marcar(); });
  audio.addEventListener('error', () => { if (atual) aviso('Não consegui tocar este som.', 'erro'); });
  function tocar(som) {
    if (atual === som.id && !audio.paused) { audio.pause(); return; }
    if (atual !== som.id) { atual = som.id; audio.src = som.url; progresso(); }
    audio.play().catch((e) => { if (e.name !== 'AbortError') aviso('Não consegui tocar: ' + e.message, 'erro'); });
  }
  const registrar = (mapa, id, el) => { if (!mapa.has(id)) mapa.set(id, []); mapa.get(id).push(el); return el; };
  const play = (som) => registrar(botoesPlay, som.id, h('button.ck-play', { type: 'button', title: 'Tocar', onclick: (e) => { e.stopPropagation(); tocar(som); } }, '▶'));
  const ondaDe = (som) => registrar(ondas, som.id, onda(som));
  const limparRegistros = () => { for (const m of [ondas, botoesPlay]) for (const [id, l] of m) m.set(id, l.filter((x) => x.isConnected)); };

  const textoCredito = (s) => s.creditoObrigatorio ? s.credito : `${s.nome}: ${s.licenca}. ${s.credito || ''}`.trim();

  // ---------- usar em um projeto
  async function usarEmProjeto(som) {
    let projs = [];
    try { projs = await api('/projetos'); } catch (e) { aviso(e.message, 'erro'); return; }
    const lista = h('div.ck-lista-proj');
    let m;
    const pintarLista = (busca = '') => lista.replaceChildren(...(projs.filter((p) => ckBate(busca, p.nome)).slice(0, 60).map((p) => h('button', { type: 'button', onclick: () => usar(p) },
      p.capa ? h('img', { src: p.capa, alt: '' }) : h('span.ck-mini'), h('b', p.nome), h('small', new Date(p.alterado).toLocaleDateString('pt-BR'))))));
    async function usar(p) {
      try {
        const r = await api(`/sons/${som.id}/usar`, { metodo: 'POST', corpo: { projeto: p.id } });
        m.fechar();
        aviso(`"${som.nome}" entrou na mídia de "${r.projeto.nome}". Arraste para a trilha no editor.`);
        if (som.creditoObrigatorio) creditoModal(som, `Este som exige crédito. Cole na descrição de "${r.projeto.nome}":`);
      } catch (e) { aviso(e.message, 'erro'); }
    }
    const busca = ckBusca('Buscar projeto', (v) => pintarLista(v));
    m = ckModal({
      kicker: 'Usar em um projeto', titulo: som.nome, sub: 'O arquivo é copiado para a pasta de mídia do projeto e aparece na lista de mídia do editor.',
      corpo: projs.length ? [busca, lista] : h('div.vazio', h('b', 'Nenhum projeto ainda'), 'Crie um vídeo primeiro.'),
      botoes: [h('button.botao', { onclick: () => m.fechar() }, 'Cancelar'), h('a.botao.fantasma', { href: '#/', onclick: () => m.fechar() }, 'Criar um projeto')],
    });
    pintarLista();
  }

  function creditoModal(som, sub) {
    let m;
    m = ckModal({
      kicker: som.licenca, titulo: 'Crédito obrigatório', sub: sub || 'Ponha este texto na descrição do vídeo que usar o som.',
      corpo: h('div.ck-credito', h('b', som.nome), h('pre', som.credito)),
      botoes: [h('button.botao.primario', { onclick: () => { ckCopiar(som.credito, 'Crédito copiado.'); m.fechar(); } }, 'Copiar crédito'), h('button.botao', { onclick: () => m.fechar() }, 'Fechar')],
    });
  }

  function detalhes(som) {
    let m;
    m = ckModal({
      kicker: `${som.categoria} · ${fmtDur(som.duracao)}`, titulo: som.nome,
      corpo: [
        h(`div.ck-cartaz-onda.${ckClasseCat(CAPA[som.categoria])}`, ondaDe(som), h('div.ck-som-baixo', play(som), h('span.ck-dur', fmtDur(som.duracao)))),
        h('h4', 'Licença'), som.creditoObrigatorio ? h('div.ck-credito', h('b', `${som.licenca}: o crédito é obrigatório`), h('pre', som.credito)) : h('p', som.licenca + (som.credito ? '. ' + som.credito : '')),
        som.tags?.length ? [h('h4', 'Etiquetas'), h('div.ck-tags', som.tags.map((t) => h('span.ck-tag', t)))] : null,
      ],
      botoes: [
        h('button.botao.primario', { onclick: () => { m.fechar(); usarEmProjeto(som); } }, 'Usar em um projeto'),
        h('button.botao', { onclick: () => ckCopiar(textoCredito(som), 'Crédito copiado.') }, 'Copiar crédito'),
        h('a.botao.fantasma', { href: som.url, download: som.arquivo }, 'Baixar arquivo'),
        h('span.esp'),
        som.origem === 'enviado' ? h('button.botao.perigo', { onclick: async () => {
          if (!confirm(`Apagar "${som.nome}" da biblioteca? O arquivo sai da pasta sons/ (projetos que já usam continuam com a cópia deles).`)) return;
          try { await api(`/sons/${som.id}`, { metodo: 'DELETE' }); m.fechar(); if (atual === som.id) audio.pause(); aviso('Som apagado.'); await recarregar(); } catch (e) { aviso(e.message, 'erro'); }
        } }, 'Apagar') : null,
      ],
    });
  }

  // ---------- enviar som próprio
  function enviar() {
    const arq = h('input', { type: 'file', accept: '.mp3,.wav,.ogg,.m4a,.aac,.flac,audio/*' });
    const nome = h('input', { type: 'text', maxLength: 80, placeholder: 'Ex.: Sino da igreja' });
    const cat = h('select', dados.categorias.map((c) => h('option', { value: c }, c)));
    const lic = h('input', { type: 'text', maxLength: 200, placeholder: 'Obrigatória. Ex.: CC0, CC BY 4.0, gravado por mim' });
    const cred = h('textarea', { rows: 3, maxLength: 600, placeholder: 'Autor, obra e link (obrigatório em CC BY)' });
    const tags = h('input', { type: 'text', placeholder: 'Etiquetas separadas por vírgula' });
    arq.addEventListener('change', () => { if (arq.files[0] && !nome.value) nome.value = arq.files[0].name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '); });
    let m;
    async function mandar() {
      const a = arq.files[0];
      if (!a) return aviso('Escolha um arquivo de áudio.', 'erro');
      if (!lic.value.trim()) { lic.focus(); return aviso('A licença é obrigatória: só entram sons que você pode usar.', 'erro'); }
      const q = new URLSearchParams({ nome: a.name, titulo: nome.value.trim(), categoria: cat.value, licenca: lic.value.trim(), credito: cred.value.trim(), tags: tags.value });
      const proc = processo('Enviando ' + a.name);
      try {
        await new Promise((resolve, reject) => {
          const x = new XMLHttpRequest();
          x.open('POST', `/api/sons/enviar?${q}`);
          x.upload.onprogress = (e) => proc.progresso(e.loaded / Math.max(1, e.total));
          x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch { /* sem JSON */ } x.status < 300 ? resolve(j) : reject(new Error(j?.erro || `Falha no envio (${x.status})`)); };
          x.onerror = () => reject(new Error('Falha no envio'));
          x.send(a);
        });
        proc.ok('Som na biblioteca.'); m.fechar(); await recarregar();
      } catch (e) { proc.erro(e.message); aviso(e.message, 'erro'); }
    }
    m = ckModal({
      kicker: 'Enviar som próprio', titulo: 'Novo som na biblioteca', sub: 'Só envie o que você tem direito de usar. A licença fica registrada junto do arquivo.',
      corpo: h('div.ck-form', h('label', 'Arquivo (MP3, WAV, OGG, M4A, AAC ou FLAC)', arq), h('div.ck-lado', h('label', 'Nome', nome), h('label', 'Categoria', cat)), h('label', 'Licença', lic), h('label', 'Crédito', cred), h('label', 'Etiquetas', tags)),
      botoes: [h('button.botao.primario', { onclick: mandar }, 'Enviar'), h('button.botao', { onclick: () => m.fechar() }, 'Cancelar')],
    });
  }

  async function recarregar() { dados = await api('/sons'); sons = dados.sons; pintar(); }

  // ---------- destaque
  const ids = ['classic-horror-1', 'trilha-caramelo', 'riser', 'whoosh-longo', 'boom-cinematico', 'glitch'];
  const destaques = ids.map((id) => sons.find((s) => s.id === id)).filter(Boolean);
  const cartaz = ckEmCartaz(destaques.length ? destaques : sons.slice(0, 5), (s) => ({
    kicker: s.categoria, titulo: s.nome,
    desc: `${fmtDur(s.duracao)} · ${s.licenca}${s.tags?.length ? ' · ' + s.tags.slice(0, 4).join(', ') : ''}`,
    botoes: [
      h('button.botao.primario.grande', { onclick: () => tocar(s) }, '▶ Ouvir'),
      h('button.botao.grande', { onclick: () => usarEmProjeto(s) }, 'Usar em um projeto'),
      h('button.botao.grande', { onclick: () => (s.creditoObrigatorio ? creditoModal(s) : ckCopiar(textoCredito(s), 'Crédito copiado.')) }, 'Copiar crédito'),
      s.creditoObrigatorio ? h('div.ck-credito', { style: { flexBasis: '100%' } }, h('b', 'Crédito obrigatório (' + s.licenca + ')'), h('pre', s.credito)) : null,
    ],
    arte: h(`div.ck-cartaz-onda.${ckClasseCat(CAPA[s.categoria])}`, h('div.ck-kicker', { style: { color: 'rgba(255,255,255,.8)' } }, s.origem === 'gerado' ? 'Gerado pelo ShortsStudio' : 'Importado com licença'), ondaDe(s),
      h('div.ck-som-baixo', play(s), h('span.ck-dur', fmtDur(s.duracao)))),
  }));

  // ---------- filtros e grade
  const secao = ckSecao('Todos os sons', sons.length); secao.el.classList.add('ck-secao-topo');
  const grade = h('div.ck-grade.ck-grade-sons');
  const bate = (s) => {
    const c = filtro.categoria;
    const naCat = !c || s.categoria === c || (c === 'Efeitos' && s.categoria !== 'Músicas') || (s.tags || []).some((t) => t.toLowerCase() === c.toLowerCase().split('/')[0]);
    return naCat && (!filtro.origem || s.origem === filtro.origem) && ckBate(filtro.busca, s.nome, s.categoria, s.tags || [], s.licenca, s.credito);
  };
  const filtros = h('div.ck-filtros',
    ckChips([['', 'Todos'], ...dados.categorias.map((c) => [c, c])], '', (v) => { filtro.categoria = v; pintar(); }),
    h('span.esp'),
    ckSeletor('Origem', ORIGENS, '', (v) => { filtro.origem = v; pintar(); }),
    ckBusca('Buscar som', (v) => { filtro.busca = v; pintar(); }));

  function cartao(s) {
    return h('article.ck-cartao.ck-som',
      h(`div.ck-capa-som.${ckClasseCat(CAPA[s.categoria])}`, { onclick: () => detalhes(s), title: 'Ver detalhes' },
        h('div.ck-capa-topo', { style: { position: 'static' } }, h('span.ck-selo', s.categoria), s.creditoObrigatorio ? h('span.ck-selo.ambar', 'Crédito obrigatório') : h('span.ck-selo.escuro', s.origem === 'gerado' ? 'Gerado' : s.origem === 'enviado' ? 'Meu' : 'CC0')),
        ondaDe(s),
        h('div.ck-som-baixo', play(s), h('span.ck-dur', fmtDur(s.duracao)))),
      h('div.ck-meta', h('span.ck-kicker', licCurta(s)), h('b', s.nome), s.tags?.length ? h('small', s.tags.slice(0, 4).join(' · ')) : null),
      h('div.ck-acoes', h('button.botao.primario', { onclick: () => usarEmProjeto(s) }, 'Usar'), h('button.botao', { onclick: () => (s.creditoObrigatorio ? creditoModal(s) : ckCopiar(textoCredito(s), 'Crédito copiado.')) }, 'Crédito')));
  }
  // muitos sons (1300+): desenha de 120 em 120 para a tela abrir rápido
  let limite = 120;
  function pintar(manterLimite) {
    if (!manterLimite) limite = 120;
    const l = sons.filter(bate);
    secao.pintar(filtro.categoria || 'Todos os sons', l.length, l.length === sons.length ? null : `de ${sons.length} sons`);
    const mais = l.length > limite ? h('div', { style: { gridColumn: '1 / -1', textAlign: 'center', padding: '8px 0 24px' } },
      h('button.botao', { onclick: () => { limite += 240; pintar(true); } }, `Mostrar mais (${l.length - limite} restantes)`)) : null;
    grade.replaceChildren(...(l.length ? [...l.slice(0, limite).map(cartao), mais].filter(Boolean) : [h('div.vazio', { style: { gridColumn: '1 / -1' } }, h('b', sons.length ? 'Nenhum som com esses filtros' : 'A biblioteca está vazia'), sons.length ? 'Tente outra categoria ou limpe a busca.' : 'Envie um som próprio.')]));
    limparRegistros(); marcar(); progresso();
  }

  const nCC = sons.filter((s) => s.creditoObrigatorio).length;
  tela.replaceChildren(h('div.ck-pagina',
    ckCab({ selo: `biblioteca · ${sons.length} sons`, titulo: ['Sons ', h('em', 'livres'), ' de direitos'], sub: `${sons.length} efeitos e músicas livres de direitos, na pasta sons/ do programa.` }, h('button.botao.primario', { onclick: enviar }, '+ Enviar som')),
    cartaz.el,
    nCC ? h('div.ck-aviso-cc', h('b', '⚠ Crédito obrigatório'), `${nCC} som(ns) da biblioteca são CC BY: quem usar precisa pôr o crédito na descrição do vídeo. Eles têm o selo amarelo.`) : null,
    filtros, secao.el, grade));
  pintar();
  return () => { cartaz.parar(); audio.pause(); audio.removeAttribute('src'); document.querySelectorAll('.ck-modal').forEach((m) => m.remove()); };
}
