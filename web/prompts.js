// Tela Prompts: biblioteca de prompts prontos para copiar e colar no Claude Code (ou usar no programa).
// Organização de biblioteca: destaque "Em cartaz" no topo, chips de categoria + seletor de visual, grade de cartões 9:16.
// Também exporta as peças comuns às telas Skills e Sons (ck*).
import { api, h, aviso } from './api.js';

// ================================================================ peças comuns
/** Selo em pílula com bolinha verde ("biblioteca · 83 prompts"). */
export const ckSelo = (texto) => h('span.ck-pilula', h('i.ck-pilula-ponto', { 'aria-hidden': 'true' }), texto);
/** Cabeçalho de página: selo, h1 grande (partes em h('em', …) saem em serif itálica verde) e subtítulo; botões à direita. */
export const ckCab = ({ selo, titulo, sub }, ...direita) => h('header.ck-cab',
  h('div.ck-cab-texto', selo ? ckSelo(selo) : null, h('h1.ck-h1', titulo), sub ? h('p', sub) : null), h('span.esp'), ...direita);
/** Título de seção com a contagem em serif itálica: "Curiosidade (27)". pintar(titulo, n, nota) atualiza. */
export function ckSecao(titulo, n, nota) {
  const el = h('div.ck-secao');
  const pintar = (t, q, nt) => el.replaceChildren(...[h('h2', t, q == null ? null : [' ', h('em.ck-n', `(${q})`)]), nt ? h('small', nt) : null].filter(Boolean));
  pintar(titulo, n, nota);
  return { el, pintar };
}

export async function ckCopiar(texto, ok = 'Copiado.') {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const t = h('textarea', { value: texto, style: { position: 'fixed', opacity: '0' } });
    document.body.append(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  aviso(ok);
}

const CLASSE_CAT = { 'História': 'historia', 'Curiosidade': 'curiosidade', 'Histórias reais': 'reais', 'Infantil': 'infantil', 'Humor': 'humor', 'Terror': 'terror', 'Outros': 'outros',
  'Animação 2D': 'anim2d', '3D': 'anim3d', 'Motion': 'motion', 'Edição de vídeo': 'edicao', 'Áudio': 'audio', 'Design': 'design' };
const CLASSE_VIS = { '2D': '2d', 'Pintado e papel': 'papel', '3D': '3d', '2D + 3D': '3d', 'Motion': 'motion' };
const GLIFO = { 'História': '“', 'Curiosidade': '?', 'Histórias reais': '§', 'Infantil': '✿', 'Humor': '!', 'Terror': '☾', 'Outros': '✦',
  'Animação 2D': '✎', '3D': '◆', 'Motion': '↯', 'Edição de vídeo': '✂', 'Áudio': '♪', 'Design': '◐' };
export const ckClasseCat = (cat) => 'ck-cat-' + (CLASSE_CAT[cat] || 'outros');

/** Capa vertical 9:16: degradê da categoria, textura do visual, selos no topo e o título grande embaixo (ou uma prévia animada). */
export function ckCapa({ categoria, visual, titulo, selos = [], previa = null, previaCheia = false, onclick, extraClasse = '' }) {
  return h(`div.ck-capa.${ckClasseCat(categoria)}${CLASSE_VIS[visual] ? '.ck-tex-' + CLASSE_VIS[visual] : ''}${extraClasse}`, { onclick },
    previa ? h(previaCheia ? 'div.ck-capa-cheia' : 'div.ck-capa-previa', previa) : h('span.ck-capa-glifo', GLIFO[categoria] || '✦'),
    h('div.ck-capa-topo', selos.filter(Boolean).map((s) => (typeof s === 'string' ? h('span.ck-selo', s) : s))),
    titulo ? h('div.ck-capa-titulo', titulo) : null);
}

export function ckEstrela(on, aoTrocar) {
  const b = h('button.ck-estrela', { type: 'button', title: on ? 'Tirar dos favoritos' : 'Favoritar', 'aria-pressed': String(!!on) }, on ? '★' : '☆');
  if (on) b.classList.add('on');
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const novo = !b.classList.contains('on');
    try { await aoTrocar(novo); b.classList.toggle('on', novo); b.textContent = novo ? '★' : '☆'; b.title = novo ? 'Tirar dos favoritos' : 'Favoritar'; b.setAttribute('aria-pressed', String(novo)); }
    catch (er) { aviso(er.message, 'erro'); }
  });
  return b;
}

/** Destaque "Em cartaz": troca sozinho a cada 8 s; traços embaixo para escolher. desenhar(item) → { kicker, titulo, desc, botoes, arte }. */
export function ckEmCartaz(itens, desenhar) {
  const el = h('section.ck-cartaz', { 'aria-label': 'Em cartaz' });
  if (!itens.length) return { el: null, parar() {} };
  let i = 0, relogio = null, pausado = false;
  const tracos = h('div.ck-tracos', itens.map((_, n) => h('button.ck-traco', { type: 'button', 'aria-label': `Destaque ${n + 1}`, onclick: () => { ir(n); reiniciar(); } })));
  function ir(n) {
    i = (n + itens.length) % itens.length;
    const d = desenhar(itens[i]);
    const texto = h('div.ck-cartaz-texto.ck-cartaz-anima',
      h('div.ck-kicker', 'Em cartaz · ', h('b', d.kicker)),
      h('h2.ck-cartaz-titulo', d.titulo),
      d.desc ? h('p.ck-cartaz-desc', d.desc) : null,
      h('div.ck-cartaz-botoes', d.botoes),
      itens.length > 1 ? tracos : null);
    el.replaceChildren(texto, h('div.ck-cartaz-arte.ck-cartaz-anima', d.arte));
    [...tracos.children].forEach((t, n) => t.classList.toggle('on', n === i));
  }
  const reiniciar = () => { clearInterval(relogio); if (itens.length > 1) relogio = setInterval(() => { if (!pausado && el.isConnected && !document.querySelector('.modal')) ir(i + 1); }, 8000); };
  el.addEventListener('mouseenter', () => { pausado = true; });
  el.addEventListener('mouseleave', () => { pausado = false; });
  ir(0); reiniciar();
  return { el, parar: () => clearInterval(relogio) };
}

/** Chips de escolha única. Devolve o elemento; aoTrocar(valor). */
export function ckChips(opcoes, atual, aoTrocar) {
  const el = h('div.ck-chips', { role: 'tablist' });
  const pintar = () => el.replaceChildren(...opcoes.map(([v, rot]) => h(`button.chip${v === atual ? '.on' : ''}`, { type: 'button', role: 'tab', 'aria-selected': String(v === atual), onclick: () => { atual = v; pintar(); aoTrocar(v); } }, rot)));
  pintar();
  return el;
}

export function ckSeletor(rotulo, opcoes, atual, aoTrocar) {
  const s = h('select', { 'aria-label': rotulo, onchange: () => aoTrocar(s.value) }, opcoes.map(([v, rot]) => h('option', { value: v, selected: v === atual }, rot)));
  return h('label.chip', h('span', rotulo), s);
}

export function ckBusca(placeholder, aoMudar) {
  const i = h('input', { type: 'search', placeholder, 'aria-label': placeholder });
  let t = null;
  i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => aoMudar(i.value.trim()), 120); });
  return h('div.ck-busca', i);
}

/** Modal no estilo das telas: cabeçalho (kicker, título, texto), corpo e rodapé com botões. Devolve { fechar }. */
export function ckModal({ kicker, titulo, sub, corpo, botoes = [], aoFechar }) {
  const fechar = () => { modal.remove(); document.removeEventListener('keydown', tecla); aoFechar?.(); };
  const tecla = (e) => { if (e.key === 'Escape') fechar(); };
  const modal = h('div.modal.ck-modal', { onclick: (e) => { if (e.target === modal) fechar(); } },
    h('div.caixa', { role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('div.ck-modal-cab', h('div', kicker ? h('div.ck-kicker', kicker) : null, h('h2', titulo), sub ? h('p', sub) : null), h('button.icone.ck-fechar', { title: 'Fechar', onclick: fechar }, '×')),
      h('div.ck-modal-corpo', corpo),
      botoes.length ? h('div.ck-modal-rodape', botoes) : null));
  document.body.append(modal);
  document.addEventListener('keydown', tecla);
  return { fechar, el: modal };
}

const normal = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const ckBate = (busca, ...campos) => !busca || normal(campos.flat().join(' ')).includes(normal(busca));

// ================================================================ tela Prompts
const ORIGENS = [['', 'Toda origem'], ['repertorio', 'Repertório'], ['guia', 'Do guia'], ['estilo', 'Estilos do programa'], ['meu', 'Meus prompts'], ['fav', '★ Favoritos']];
const ROT_ORIGEM = { repertorio: 'Repertório', guia: 'Guia', estilo: 'Estilo', meu: 'Meu' };

// abas da tela Prompts: os prompts prontos e os curtas com vídeo (cada um com o seu prompt)
function abasPrompts(atual) {
  return h('div.cn-abas', h(atual === 'curtas' ? 'a.on' : 'a', { href: '#/prompts' }, 'Curtas com vídeo e prompt'), h(atual === 'prompts' ? 'a.on' : 'a', { href: '#/prompts/prontos' }, 'Prompts prontos'));
}
export async function abrir(tela, idAberto) {
  if (!idAberto || idAberto === 'curtas') return (await import('./curtas.js')).abrir(tela, { abas: () => abasPrompts('curtas') });
  if (idAberto === 'prontos') idAberto = undefined;
  const [dados, maes] = await Promise.all([api('/prompts'), api('/prompts-mae').catch(() => null)]);
  let prompts = dados.prompts, favoritos = new Set(dados.favoritos);
  const filtro = { categoria: '', visual: '', origem: '', busca: '' };
  const { previaLegenda, previaTransicao } = await import('./editor/previas.js').catch(() => ({}));

  async function recarregar() { const d = await api('/prompts'); prompts = d.prompts; favoritos = new Set(d.favoritos); pintarGrade(); }
  const favoritar = async (p, sim) => { const r = await api(`/prompts/${encodeURIComponent(p.id)}/favorito`, { metodo: 'POST', corpo: { favorito: sim } }); favoritos = new Set(r.favoritos); if (filtro.origem === 'fav') pintarGrade(); };

  async function usarMae(pm) {
    try { localStorage.setItem('ss.promptMae', pm.id); } catch { /* segue */ }
    try { const proj = await api('/projetos', { metodo: 'POST', corpo: { nome: pm.nome } }); location.hash = `#/criar/${proj.id}?etapa=brief`; } catch (e) { aviso(e.message, 'erro'); }
  }
  async function usarNoCriar(p) {
    try {
      if (p.origem === 'estilo' && p.estilo) { try { localStorage.setItem('ss.estiloCena', JSON.stringify({ modo: p.modo || 'codigo', estilo: p.estilo, nome: p.titulo })); } catch { /* segue */ } }
      const proj = await api('/projetos', { metodo: 'POST', corpo: { nome: p.titulo } });
      location.hash = p.origem === 'estilo' ? `#/criar/${proj.id}?etapa=cenas` : `#/criar/${proj.id}`;
    } catch (e) { aviso(e.message, 'erro'); }
  }

  // prévia animada só para alguns cartões (o resto é degradê com título), para não pesar a grade
  const TRANS = ['iris', 'chicote', 'zoom', 'cortinaE', 'glitch', 'pulo', 'queima'];
  function previaDe(p, n) {
    if (p.origem === 'estilo' && p.estilo) { const img = h('img', { src: `/cenas-previas/${p.modo === 'imagens' ? 'img-' : ''}${p.estilo}.jpg`, alt: '', loading: 'lazy', style: { width: '100%', height: '100%', objectFit: 'cover' } }); img.addEventListener('error', () => img.remove()); return img; }
    try {
      if (p.modo === 'fundo' && previaLegenda) return previaLegenda('gradiente');
      if (p.visual === 'Motion' && previaLegenda) return previaLegenda(['classico', 'karaoke', 'neon', 'pulo', 'caixa'][n % 5]);
    } catch { /* prévia é enfeite */ }
    return null;
  }
  const capa = (p, n, extra = '') => ckCapa({
    categoria: p.categoria, visual: p.visual, titulo: p.titulo, extraClasse: extra,
    selos: [h('span.ck-selo', p.categoria), h('span.ck-selo.escuro', ROT_ORIGEM[p.origem] || p.origem), p.mae ? h('span.ck-selo.ambar', 'Prompt mãe') : null],
    previa: previaDe(p, n), onclick: () => verPrompt(p),
  });

  function verPrompt(p) {
    const ehMeu = p.origem === 'meu';
    let m;
    const botoes = [
      h('button.botao.primario', { onclick: () => ckCopiar(p.texto, 'Prompt copiado. Cole no Claude Code.') }, 'Copiar prompt'),
      h('button.botao', { onclick: () => { m.fechar(); usarNoCriar(p); } }, 'Usar esse prompt'),
      ckEstrela(favoritos.has(p.id), (sim) => favoritar(p, sim)),
      h('span.esp'),
      ehMeu ? h('button.botao.fantasma', { onclick: () => { m.fechar(); editarPrompt(p); } }, 'Editar') : h('button.botao.fantasma', { onclick: () => { m.fechar(); editarPrompt({ ...p, id: null, titulo: p.titulo + ' (minha versão)' }); } }, 'Duplicar como meu'),
      ehMeu ? h('button.botao.perigo', { onclick: async () => { if (!confirm(`Apagar o prompt "${p.titulo}"?`)) return; try { await api(`/prompts/${p.id}`, { metodo: 'DELETE' }); m.fechar(); aviso('Prompt apagado.'); recarregar(); } catch (e) { aviso(e.message, 'erro'); } } }, 'Apagar') : null,
    ];
    const info = [h('span.ck-tag', p.categoria), h('span.ck-tag', 'Visual: ' + p.visual), h('span.ck-tag.acento', { repertorio: 'Repertório (técnica de fora, prompt nosso)', guia: 'Do guia (prompts mãe e passo a passo)', estilo: 'Estilo do programa', meu: 'Meu prompt' }[p.origem])];
    if (p.skills?.length) info.push(...p.skills.map((s) => h('a.ck-tag', { href: '#/skills', title: 'Ver na tela Skills' }, 'skill ' + s)));
    m = ckModal({
      kicker: `${p.categoria} · ${p.origem === 'estilo' ? (p.grupo || 'Estilo') : (p.secao || ROT_ORIGEM[p.origem])}`, titulo: p.titulo, sub: p.descricao,
      corpo: [h('div.ck-tags', info), h('pre.ck-texto', p.texto),
        h('small.dica', p.origem === 'estilo' ? '"Usar no Criar" cria um projeto e abre a etapa Cenas, onde você escolhe este estilo. Para colar no Claude Code, troque o que está entre colchetes.' : 'Troque o que está entre colchetes. "Usar no Criar" cria um projeto novo com este nome.')],
      botoes,
      aoFechar: () => { if (location.hash.startsWith('#/prompts/')) history.replaceState(null, '', '#/prompts'); },
    });
  }

  function editarPrompt(p = {}) {
    const titulo = h('input', { type: 'text', value: p.titulo || '', maxLength: 90, placeholder: 'Ex.: Terror de elevador' });
    const cat = h('select', dados.categorias.map((c) => h('option', { value: c, selected: c === (p.categoria || 'Outros') }, c)));
    const vis = h('select', dados.visuais.map((c) => h('option', { value: c, selected: c === (p.visual || 'Outros') }, c)));
    const desc = h('input', { type: 'text', value: p.descricao || '', maxLength: 300, placeholder: 'Uma linha: para que serve' });
    const texto = h('textarea', { rows: 14, value: p.texto || '', placeholder: 'O prompt inteiro. Use [COLCHETES] no que muda a cada vídeo.' });
    let m;
    const salvar = async () => {
      const corpo = { titulo: titulo.value, categoria: cat.value, visual: vis.value, descricao: desc.value, texto: texto.value };
      try {
        const r = p.id && p.origem === 'meu' ? await api(`/prompts/${p.id}`, { metodo: 'PUT', corpo }) : await api('/prompts', { metodo: 'POST', corpo });
        m.fechar(); aviso('Prompt salvo em Meus prompts.'); await recarregar(); verPrompt(r);
      } catch (e) { aviso(e.message, 'erro'); }
    };
    m = ckModal({
      kicker: 'Meus prompts', titulo: p.id && p.origem === 'meu' ? 'Editar prompt' : 'Novo prompt',
      corpo: h('div.ck-form', h('label', 'Título', titulo), h('div.ck-lado', h('label', 'Categoria', cat), h('label', 'Visual', vis)), h('label', 'Descrição curta', desc), h('label', 'Texto do prompt', texto)),
      botoes: [h('button.botao.primario', { onclick: salvar }, 'Salvar'), h('button.botao', { onclick: () => m.fechar() }, 'Cancelar')],
    });
    setTimeout(() => titulo.focus(), 30);
  }

  // ---------- destaque
  const destaques = [...prompts.filter((p) => favoritos.has(p.id)).slice(0, 2), ...prompts.filter((p) => p.mae), ...prompts.filter((p) => ['estilo-papercraft', 'estilo-cartoon3d', 'estilo-tracado'].includes(p.id))]
    .filter((p, n, l) => l.findIndex((x) => x.id === p.id) === n).slice(0, 7);
  const cartaz = ckEmCartaz(destaques, (p) => {
    let arte;
    try { arte = previaTransicao ? previaTransicao(TRANS[destaques.indexOf(p) % TRANS.length]) : null; } catch { arte = null; }
    return {
      kicker: p.categoria + (p.mae ? ' · prompt mãe' : ''), titulo: p.titulo, desc: p.descricao,
      botoes: [h('button.botao.primario.grande', { onclick: () => ckCopiar(p.texto, 'Prompt copiado. Cole no Claude Code.') }, 'Copiar prompt'), h('button.botao.grande', { onclick: () => verPrompt(p) }, 'Ver o prompt')],
      arte: [ckCapa({ categoria: p.categoria, visual: p.visual, titulo: '', previa: arte, previaCheia: true, selos: ['Prévia'], extraClasse: '.ck-atras' }), capa(p, 0)],
    };
  });

  // ---------- filtros
  const secao = ckSecao('Todos os prompts', prompts.length); secao.el.classList.add('ck-secao-topo');
  const grade = h('div.ck-grade');
  const cats = [['', 'Todos'], ...dados.categorias.map((c) => [c, c])];
  const vis = [['', 'Todo visual'], ...dados.visuais.map((c) => [c, c])];
  const filtros = h('div.ck-filtros',
    ckChips(cats, '', (v) => { filtro.categoria = v; pintarGrade(); }),
    h('span.esp'),
    ckSeletor('Visual', vis, '', (v) => { filtro.visual = v; pintarGrade(); }),
    ckSeletor('Origem', ORIGENS, '', (v) => { filtro.origem = v; pintarGrade(); }),
    ckBusca('Buscar prompt', (v) => { filtro.busca = v; pintarGrade(); }));

  function pintarGrade() {
    const l = prompts.filter((p) => (!filtro.categoria || p.categoria === filtro.categoria) && (!filtro.visual || p.visual === filtro.visual)
      && (!filtro.origem || (filtro.origem === 'fav' ? favoritos.has(p.id) : p.origem === filtro.origem))
      && ckBate(filtro.busca, p.titulo, p.descricao, p.texto, p.categoria, p.skills || []));
    const nomeSecao = filtro.categoria || (filtro.origem === 'fav' ? 'Favoritos' : filtro.origem === 'meu' ? 'Meus prompts' : 'Todos os prompts');
    secao.pintar(nomeSecao, l.length, l.length === prompts.length ? null : `de ${prompts.length} prompts`);
    grade.replaceChildren(...(l.length ? l.map((p, n) => h('article.ck-cartao',
      capa(p, n),
      h('div.ck-meta', h('span.ck-kicker', p.categoria + ' · ' + p.visual), h('b', p.titulo), h('small', p.descricao)),
      h('div.ck-acoes', h('button.botao.primario', { onclick: () => usarNoCriar(p) }, 'Usar esse prompt'), h('button.botao', { title: 'Copiar o prompt', onclick: () => ckCopiar(p.texto, 'Prompt copiado. Cole no Claude Code.') }, 'Copiar'), h('span.esp'), ckEstrela(favoritos.has(p.id), (sim) => favoritar(p, sim)))))
      : [h('div.vazio', { style: { gridColumn: '1 / -1' } }, h('b', 'Nenhum prompt com esses filtros'), filtro.origem === 'meu' ? 'Crie o seu em "+ Novo prompt".' : 'Tente outra categoria ou limpe a busca.')]));
  }

  // ---------- prompts mãe de roteiro do programa (se a rota existir)
  let secaoMaes = null;
  const listaMaes = Array.isArray(maes) ? maes : (maes?.prompts || maes?.itens || null);
  if (listaMaes?.length) {
    const CAT_TIPO = { historia: 'História', terror: 'Terror', curiosidade: 'Curiosidade', real: 'Histórias reais', resumo: 'História', infantil: 'Infantil', livre: 'Outros' };
    secaoMaes = [ckSecao('Prompts mãe de roteiro', listaMaes.length, 'Os pedidos que o programa usa para escrever o roteiro. Edite em Configurações.').el,
      h('div.ck-grade', listaMaes.map((pm) => {
        const cat = CAT_TIPO[pm.tipo] || 'Outros';
        const item = { id: 'mae-' + pm.id, titulo: pm.nome, categoria: cat, visual: 'Outros', descricao: pm.situacao || '', texto: pm.texto || '', origem: 'guia', secao: 'Prompt mãe de roteiro do programa' };
        return h('article.ck-cartao',
          ckCapa({ categoria: cat, visual: 'Outros', titulo: pm.nome, selos: [cat, pm.segundos ? h('span.ck-selo.escuro', `${pm.segundos} s`) : null], onclick: () => verPrompt(item) }),
          h('div.ck-meta', h('span.ck-kicker', 'Roteiro · ' + cat), h('b', pm.nome), h('small', pm.situacao || '')),
          h('div.ck-acoes', h('button.botao.primario', { onclick: () => usarMae(pm) }, 'Usar esse prompt'), h('button.botao', { onclick: () => ckCopiar(pm.texto || '', 'Prompt mãe copiado.') }, 'Copiar')));
      }))];
  }

  tela.replaceChildren(h('div.ck-pagina',
    ckCab({ selo: `biblioteca · ${prompts.length} prompts`, titulo: ['Prompts ', h('em', 'prontos'), ' para colar'], sub: 'No Claude Code ou direto no programa. Troque o que está entre colchetes.' },
      h('button.botao.primario', { onclick: () => editarPrompt() }, '+ Novo prompt')),
    abasPrompts('prompts'), cartaz.el, filtros, secao.el, grade, secaoMaes));
  pintarGrade();

  if (idAberto) { const p = prompts.find((x) => x.id === idAberto); if (p) verPrompt(p); }
  return () => { cartaz.parar(); document.querySelectorAll('.ck-modal').forEach((m) => m.remove()); };
}
