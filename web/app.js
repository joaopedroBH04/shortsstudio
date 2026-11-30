// Roteador, barra lateral e a tela Criar (entrada única, plano visual p. 14).
import { api, h, aviso, separarFrases, lerArquivoTexto } from './api.js';
import { cartaoProjeto } from './cartoes.js';

// Tema: escuro por padrão; a escolha fica em Configurações (localStorage 'ss.tema').
document.documentElement.dataset.tema = (() => { try { return localStorage.getItem('ss.tema'); } catch { return null; } })() || 'escuro';

const tela = document.getElementById('tela');
let sair = null; // limpeza da tela atual

const lerPref = (k, padrao) => { try { return JSON.parse(localStorage.getItem('ss:' + k)) ?? padrao; } catch { return padrao; } };
const gravarPref = (k, v) => { try { localStorage.setItem('ss:' + k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
const ehLinkDeVideo = (t) => /^(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|instagram\.com|twitch\.tv)\//i.test(t.trim()) || /^https?:\/\/\S+\.(mp4|mov|mkv|webm)(\?\S*)?$/i.test(t.trim());
const ehLink = (t) => /^https?:\/\/\S+$/i.test(t.trim());

// ---------------------------------------------------------------- Criar
async function telaCriar() {
  const [lista, conex, canaisDados] = await Promise.all([api('/projetos'), api('/conexoes').catch(() => ({ tiposConteudo: [] })), api('/canais').catch(() => ({ canais: [] }))]);
  const canalAtivo = canaisDados.canais.find((c) => c.id === canaisDados.ativo);
  const { MODELOS_LEGENDA } = await import('./editor/modelos.js');
  const hora = new Date().getHours();
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  let modo = lerPref('modo', 'tema'); // tema | roteiro | longo | vazio
  let autoRoteiro = lerPref('autoRoteiro', false); // a IA escreve o roteiro sozinha ao criar (desligado: o usuário decide)
  let arquivo = null;
  const pref = { tipo: lerPref('tipo', canalAtivo?.tipo || 'historia'), formato: lerPref('formato', 'short'), legenda: lerPref('legenda', canalAtivo?.legenda || 'classico'), limpar: lerPref('limpar', true) };

  const texto = h('textarea', { rows: 2, placeholder: '' });
  const escolhido = h('div');
  const arq = h('input', { type: 'file', accept: 'video/*', style: { display: 'none' } });
  const selTipo = h('select', { title: 'Tipo de vídeo' }, (conex.tiposConteudo || []).map((t) => h('option', { value: t.id, selected: t.id === pref.tipo }, t.nome)));
  const selFormato = h('select', { title: 'Formato' }, [['short', '9:16'], ['quadrado', '1:1'], ['paisagem', '16:9']].map(([v, t]) => h('option', { value: v, selected: v === pref.formato }, t)));
  const selLeg = h('select', { title: 'Estilo de legenda' }, MODELOS_LEGENDA.map((m) => h('option', { value: m.id, selected: m.id === pref.legenda }, m.nome)));
  const chipLimpar = h('button.chip', { title: 'Tirar silêncios e pausas da fala' }, '✂ Limpeza');
  const pintarLimpar = () => chipLimpar.classList.toggle('on', !!pref.limpar);
  chipLimpar.addEventListener('click', () => { pref.limpar = !pref.limpar; gravarPref('limpar', pref.limpar); pintarLimpar(); }); pintarLimpar();
  selTipo.addEventListener('change', () => gravarPref('tipo', selTipo.value));
  selFormato.addEventListener('change', () => gravarPref('formato', selFormato.value));
  selLeg.addEventListener('change', () => gravarPref('legenda', selLeg.value));

  const bIr = h('button.botao.primario.ir', { title: 'Ir (Enter)', 'aria-label': 'Ir' }, '→');
  const chipsTema = [h('label.chip', '◇ ', selTipo), h('button.chip', { type: 'button', title: 'A IA propõe 20 histórias e você só escolhe', onclick: async () => { const { abrirIdeias } = await import('./ideias.js'); const t0 = texto.value.trim(); abrirIdeias({ tema: /^https?:/i.test(t0) ? '' : t0, tipo: selTipo.value, aoEscolher: (t, x) => { texto.value = t; preRoteiro = { texto: ((x) => [x.titulo && 'Título: ' + x.titulo, 'Premissa: ' + x.ideia, x.problema && 'Problema: ' + x.problema, x.virada && 'Virada/final: ' + x.virada].filter(Boolean).join('\n'))(x), ideia: t, titulo: x.titulo || '' }; texto.focus(); } }); } }, '💡 Gerar 20 histórias')];
  const chipAuto = h('button.chip', { type: 'button', title: 'Ligado: ao criar, a IA já escreve o roteiro. Desligado: você abre a etapa Roteiro e decide (gerar, escrever ou colar o seu).' }, '✦ Roteiro automático');
  const pintarAuto = () => { chipAuto.classList.toggle('on', !!autoRoteiro); if (modo === 'tema') nota.textContent = autoRoteiro ? 'A IA escreve o roteiro, narra, gera as cenas e monta a linha do tempo. Você aprova cada etapa.' : 'Abre a etapa Roteiro: peça à IA, escreva ou cole o seu. Depois a narração, as cenas e a montagem.'; };
  chipAuto.addEventListener('click', () => { autoRoteiro = !autoRoteiro; gravarPref('autoRoteiro', autoRoteiro); pintarAuto(); });
  chipsTema.push(chipAuto);
  const chipsRoteiro = [h('label.chip', '◇ ', selTipo.cloneNode(true)), h('button.chip', { type: 'button', title: 'Carregar um .txt com o roteiro', onclick: async () => { const t = await lerArquivoTexto(); if (t != null) { texto.value = t; texto.focus(); } } }, '⇪ Arquivo .txt'),
    h('button.chip', { type: 'button', title: 'Quebra parágrafos em uma frase por linha (cada linha vira uma cena)', onclick: () => { texto.value = separarFrases(texto.value); } }, '¶ Uma frase por linha')];
  chipsRoteiro[0].querySelector('select').addEventListener('change', (e) => { selTipo.value = e.target.value; gravarPref('tipo', selTipo.value); });
  let preRoteiro = null; // vem da história escolhida; vale enquanto o tema for o mesmo
  const chipsLongo = [h('button.chip', { onclick: () => arq.click() }, '⇪ Upload')];
  const chipsComuns = [h('label.chip', '▭ ', selFormato), h('label.chip', 'Aa ', selLeg)];
  const rodape = h('div.entrada-rodape');
  const caixa = h('div.entrada', escolhido, texto, rodape);
  const nota = h('p.nota-entrada');
  const abas = h('div.modo-entrada');

  function pintarModo() {
    gravarPref('modo', modo);
    abas.replaceChildren(...[['tema', 'Tema para vídeo'], ['roteiro', 'Meu roteiro'], ['longo', 'Cortes de vídeo longo'], ['vazio', 'Projeto vazio']].map(([m, t]) => h(`button${m === modo ? '.on' : ''}`, { onclick: () => { modo = m; pintarModo(); } }, t)));
    texto.rows = modo === 'roteiro' ? 8 : 2;
    if (modo === 'roteiro') chipsRoteiro[0].querySelector('select').value = selTipo.value;
    texto.placeholder = modo === 'tema' ? 'Descreva um tema ou cole o link de uma notícia/artigo para a IA ler' : modo === 'roteiro' ? 'Cole aqui o seu roteiro. Uma frase por linha: cada linha vira uma cena.\n(Ctrl+Enter para criar)' : modo === 'longo' ? 'Cole o link do seu vídeo no YouTube, ou envie o arquivo' : 'Nome do projeto (opcional)';
    texto.style.display = '';
    rodape.replaceChildren(...(modo === 'tema' ? chipsTema : modo === 'roteiro' ? chipsRoteiro : modo === 'longo' ? chipsLongo : []), ...(modo === 'vazio' ? [h('label.chip', '▭ ', selFormato)] : chipsComuns), ...(modo === 'longo' || modo === 'tema' ? [chipLimpar] : []), bIr);
    chipLimpar.style.display = modo === 'longo' ? '' : 'none';
    nota.textContent = modo === 'tema' ? '' : modo === 'roteiro' ? 'O seu texto vira o roteiro como está: a IA não reescreve nada. Depois é só narrar, gerar as cenas e montar.'
      : modo === 'longo' ? 'A IA ouve o vídeo, escolhe os melhores trechos e entrega vários Shorts com legenda, mais a versão longa sem pausas. Use só vídeos seus ou que você tem direito de usar.'
        : 'Abre o editor com a linha do tempo vazia.';
    pintarArquivo();
    if (modo === 'tema') pintarAuto();
  }
  function pintarArquivo() {
    escolhido.replaceChildren(...(arquivo && modo === 'longo' ? [h('div.arquivo-escolhido', '🎞 ', h('b', arquivo.name), h('small', ` ${(arquivo.size / 1e6).toFixed(0)} MB`), h('span.esp'), h('button.mini', { onclick: () => { arquivo = null; pintarArquivo(); } }, '×'))] : []));
  }
  arq.addEventListener('change', () => { if (arq.files[0]) { arquivo = arq.files[0]; modo = 'longo'; pintarModo(); } });
  // soltar um arquivo de vídeo na caixa
  caixa.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); caixa.classList.add('soltando'); } });
  caixa.addEventListener('dragleave', () => caixa.classList.remove('soltando'));
  caixa.addEventListener('drop', (e) => { caixa.classList.remove('soltando'); const f = e.dataTransfer?.files?.[0]; if (f && /^video\//.test(f.type)) { e.preventDefault(); arquivo = f; modo = 'longo'; pintarModo(); } });

  async function ir() {
    const t = texto.value.trim();
    // Link de vídeo colado em "Tema" vira cortes; link de artigo continua como fonte do roteiro.
    if (modo === 'tema' && t && ehLinkDeVideo(t)) { modo = 'longo'; pintarModo(); }
    bIr.disabled = true;
    try {
      if (modo === 'longo') {
        if (!arquivo && !(t && ehLink(t))) throw new Error('Cole o link do vídeo ou envie o arquivo.');
        const { iniciarCortes } = await import('./cortes.js');
        await iniciarCortes({ arquivo, link: arquivo ? null : t, legenda: selLeg.value, limpar: pref.limpar });
        return;
      }
      if (modo === 'vazio') {
        const p = await api('/projetos', { metodo: 'POST', corpo: { nome: t || 'Projeto sem nome', formato: selFormato.value } });
        location.hash = `#/editor/${p.id}`; return;
      }
      if (modo === 'roteiro') {
        const rot = separarFrases(texto.value);
        if (!rot) throw new Error('Cole o seu roteiro (uma frase por linha).');
        const p = await api('/projetos', { metodo: 'POST', corpo: { nome: rot.split('\n')[0].slice(0, 48), formato: selFormato.value } });
        const completo = await api(`/projetos/${p.id}`);
        completo.roteiro = { tema: rot.split('\n')[0].slice(0, 120), links: '', texto: rot, preRoteiro: '', proprio: true };
        completo.nomeado = true;
        completo.preferencias = { tipo: selTipo.value, legenda: selLeg.value };
        await api(`/projetos/${p.id}`, { metodo: 'PUT', corpo: completo });
        location.hash = `#/criar/${p.id}?etapa=roteiro`; return;
      }
      if (!t) throw new Error('Descreva o tema do vídeo (ou cole um link de notícia).');
      const p = await api('/projetos', { metodo: 'POST', corpo: { nome: ehLink(t) ? 'Vídeo a partir de link' : t.slice(0, 48), formato: selFormato.value } });
      const completo = await api(`/projetos/${p.id}`);
      completo.roteiro = ehLink(t) ? { tema: '', links: t, texto: '' } : { tema: t, links: '', texto: '', preRoteiro: preRoteiro && preRoteiro.ideia === t ? preRoteiro.texto : '' };
      if (preRoteiro && preRoteiro.ideia === t && preRoteiro.titulo) completo.nome = preRoteiro.titulo.slice(0, 48);
      completo.nomeado = !ehLink(t);
      completo.preferencias = { tipo: selTipo.value, legenda: selLeg.value };
      await api(`/projetos/${p.id}`, { metodo: 'PUT', corpo: completo });
      location.hash = `#/criar/${p.id}?etapa=roteiro${autoRoteiro ? '&auto=1' : ''}`;
    } catch (e) { aviso(e.message, 'erro'); } finally { bIr.disabled = false; }
  }
  bIr.addEventListener('click', ir);
  texto.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (modo === 'roteiro' ? (e.ctrlKey || e.metaKey) : !e.shiftKey) { e.preventDefault(); ir(); } });

  const recentes = lista.slice(0, 4);
  import('./mascote.js').then(({ mascote }) => { const lugar = document.getElementById('cq-home-lugar'); if (lugar) lugar.replaceWith(mascote({ tamanho: 84, humor: 'feliz' })); }).catch(() => {});
  tela.replaceChildren(h('div.pagina',
    h('div.cq-home', h('span#cq-home-lugar'), h('div', h('b', saudacao), h('p.saudacao', 'O que vamos criar hoje?'))),
    h('div.criar-centro',
      h('h1', 'Transforme ideias em vídeos'),
      h('p', 'Cole um link, envie um vídeo ou descreva o tema.'),
      abas, caixa, arq, nota),
    h('div.secao-cab', h('h2', 'Recentes'), h('a', { href: '#/biblioteca' }, 'Ver biblioteca →')),
    recentes.length ? h('div.projetos', recentes.map((p) => cartaoProjeto(p, { acoes: false })))
      : h('div.vazio', h('b', 'Nenhum projeto ainda'), 'O que você criar aparece aqui.')));
  pintarModo();
  setTimeout(() => texto.focus(), 50);
}

// ---------------------------------------------------------------- roteador
const PAGINAS = {
  biblioteca: (id) => (id === 'skills' || id === 'cenas' ? import('./skillsBib.js').then((m) => m.abrir(tela)) : id === 'curtas' ? (location.replace('#/prompts'), null) : id === 'guia' ? import('./bibguia.js').then((m) => m.abrir(tela)) : import('./paginas.js').then((m) => m.biblioteca(tela))),
  canais: () => import('./paginas.js').then((m) => m.canais(tela)),
  pesquisa: (id) => import('./pesquisa.js').then((m) => m.abrir(tela, id)),
  assets: (id) => import('./assets.js').then((m) => m.abrir(tela, id)),
  thumbnails: (id) => import('./thumbnails.js').then((m) => m.abrir(tela, id)),
  prompts: (id) => import('./prompts.js').then((m) => m.abrir(tela, id)),
  skills: (id) => import('./skills.js').then((m) => m.abrir(tela, id)),
  sons: (id) => import('./sons.js').then((m) => m.abrir(tela, id)),
  publicacao: () => import('./paginas.js').then((m) => m.publicacao(tela)),
  agentes: () => import('./paginas.js').then((m) => m.agentes(tela)),
  configuracoes: () => import('./paginas.js').then((m) => m.configuracoes(tela)),
  analytics: () => import('./metricas.js').then((m) => m.abrirMetricas(tela)),
  metricas: () => import('./metricas.js').then((m) => m.abrirMetricas(tela)),
  conexoes: () => import('./conexoes.js').then((m) => m.abrirConexoes(tela)),
  cortes: (id) => import('./cortes.js').then((m) => m.abrirCortes(tela, id)),
  motion: (id) => import('./motion.js').then((m) => m.abrir(tela, id)),
  versoes: (id) => import('./versoes.js').then((m) => m.abrir(tela, id)),
};

// Abas juntas: cada grupo mostra uma barra de subabas no topo da página.
const GRUPOS = {
  recursos: [['prompts', 'Prompts'], ['assets', 'Assets'], ['thumbnails', 'Thumbnails'], ['skills', 'Skills'], ['sons', 'Sons']],
  publicar: [['publicacao', 'Publicação'], ['analytics', 'Analytics']],
  ajustes: [['conexoes', 'Conexões'], ['agentes', 'Agentes & API'], ['configuracoes', 'Configurações']],
};
const grupoDe = (nome) => (nome === 'metricas' ? 'publicar' : Object.keys(GRUPOS).find((g) => GRUPOS[g].some(([r]) => r === nome)));
function subabas(nome) {
  const g = grupoDe(nome); if (!g) return;
  const atual = nome === 'metricas' ? 'analytics' : nome;
  const barra = h('div.subabas', GRUPOS[g].map(([r, t]) => h(`a${r === atual ? '.on' : ''}`, { href: '#/' + r }, t)));
  const pag = tela.querySelector('.pagina') || tela.firstElementChild;
  if (pag) pag.prepend(barra); else tela.prepend(barra);
}

// Claquetinha: na marca, nas esperas, listas vazias e no painel de processos.
import('./mascote.js').then(({ mascote, espalharMascote }) => {
  document.getElementById('marca-mascote')?.replaceWith(mascote({ tamanho: 30 }));
  espalharMascote();
}).catch(() => { /* o app funciona sem o mascote */ });

async function rota() {
  if (sair) { try { await sair(); } catch { /* segue */ } sair = null; }
  const caminho = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [nome = '', id] = caminho.split('/');
  const ativo = nome || 'inicio';
  document.body.dataset.rota = ativo;
  document.body.classList.remove('menu-aberto');
  for (const a of document.querySelectorAll('#nav a[data-rota]')) a.classList.toggle('on', a.dataset.rota === (ativo === 'criar' || ativo === 'cortes' ? 'inicio' : grupoDe(ativo) || ativo));
  tela.replaceChildren(h('p.carregando', 'Carregando…'));
  tela.scrollTop = 0;
  try {
    if (nome === 'editor' && id) sair = await (await import('./editor/editor.js')).abrirEditor(tela, id);
    else if (nome === 'editor') {
      // "Editor" na barra lateral abre o projeto mais recente.
      const l = await api('/projetos');
      if (l.length) { location.replace(`#/editor/${l[0].id}`); return; }
      tela.replaceChildren(h('div.pagina', h('div.vazio', h('b', 'Nenhum projeto para editar'), h('p', 'Crie um vídeo ou abra um projeto vazio.'), h('a.botao.primario', { href: '#/' }, 'Criar'))));
    } else if (nome === 'criar' && id) sair = await (await import('./criar.js')).abrirCriar(tela, id);
    else if (nome === 'campanhas') { location.replace('#/biblioteca'); return; }
    else if (PAGINAS[nome]) { const r = await PAGINAS[nome](id); if (typeof r === 'function') sair = r; subabas(nome); }
    else await telaCriar();
  } catch (e) {
    console.error(e);
    tela.replaceChildren(h('div.pagina', h('h1', 'Algo deu errado'), h('p.erro', e.message), h('a.botao', { href: '#/' }, 'Voltar')));
    aviso(e.message, 'erro');
  }
}
window.addEventListener('hashchange', rota);

// busca global: Enter leva à biblioteca filtrada; "/" foca a busca
const busca = document.getElementById('busca-global');
busca.addEventListener('keydown', (e) => { if (e.key === 'Enter') { location.hash = `#/biblioteca?q=${encodeURIComponent(busca.value.trim())}`; } });
window.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.body.dataset.rota !== 'editor') { e.preventDefault(); busca.focus(); }
});
document.getElementById('nova').addEventListener('click', (e) => { e.preventDefault(); if (location.hash === '#/' || location.hash === '') rota(); else location.hash = '#/'; });
document.getElementById('abrir-menu').addEventListener('click', () => document.body.classList.toggle('menu-aberto'));
// Recolher/mostrar a barra lateral no computador: só os ícones, mais espaço para o editor. Lembra a escolha.
{
  const bRec = document.getElementById('recolher-lateral');
  for (const a of document.querySelectorAll('#lateral .nav-item')) if (!a.title) a.title = a.textContent.trim();
  document.getElementById('nova').title = 'Nova criação';
  const aplicar = (sim) => {
    document.body.classList.toggle('lateral-recolhida', sim);
    bRec.title = sim ? 'Mostrar a barra lateral (Ctrl+B)' : 'Recolher a barra lateral (Ctrl+B)';
    bRec.setAttribute('aria-label', bRec.title);
    gravarPref('lateralRecolhida', sim);
    window.dispatchEvent(new Event('resize')); // editor e linha do tempo se ajustam ao espaço novo
  };
  aplicar(!!lerPref('lateralRecolhida', false));
  bRec.addEventListener('click', () => aplicar(!document.body.classList.contains('lateral-recolhida')));
  window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) { e.preventDefault(); bRec.click(); } });
}
// fechar o menu lateral: botão ✕, toque no fundo escuro ou Esc
const fecharMenu = () => document.body.classList.remove('menu-aberto');
document.getElementById('fechar-menu')?.addEventListener('click', fecharMenu);
document.getElementById('menu-fundo')?.addEventListener('click', fecharMenu);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) fecharMenu(); });

// Fontes usadas nas legendas e nos textos (as mesmas na prévia e na exportação).
const FONTES = [['Bricolage Grotesque', 'bricolage', '200 800'], ['Luckiest Guy', 'luckiestguy', '400'], ['Anton', 'anton', '400'], ['Montserrat', 'montserrat', '100 900'], ['Nunito', 'nunito900', '900'], ['Cinzel', 'cinzel', '400 900']];
await Promise.all(FONTES.map(async ([nome, arq, peso]) => {
  try { const f = new FontFace(nome, `url(/fonts/${arq}.woff2)`, { weight: peso }); await f.load(); document.fonts.add(f); } catch { /* segue com a fonte do sistema */ }
}));
rota();
