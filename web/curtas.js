// Biblioteca → Curtas de referência: a biblioteca do Clacky que o usuário baixou, lida no lugar pelo servidor.
// Títulos, resumos e prompts aparecem exatamente como vieram, com o crédito do Clacky e do autor de cada item.
// "Usar esse estilo" leva o prompt original (citado) para a animação por código da tela Criar.
import { api, h, aviso, tarefa } from './api.js';
import { ckCab, ckSecao, ckCopiar, ckChips, ckBusca, ckModal, ckBate, ckClasseCat } from './prompts.js';
import { abasBiblioteca } from './cenas.js';

const NOME_FORMATO = { Biblico: 'Bíblico', Historia: 'História' };
const nomeFormato = (f) => NOME_FORMATO[f] || f;
const CAT_FORMATO = { Curiosidade: 'Curiosidade', Historia: 'História', Humor: 'Humor', Terror: 'Terror', Biblico: 'Histórias reais', Motion: 'Motion' };

/** Guarda a escolha e vai para Criar: a etapa Cenas abre no modo código com o prompt original já no campo do agente. */
// Estilo do modo "Imagens geradas" mais perto do visual de uma referência feita com gerador de imagem (regra nossa).
const estiloImagemDe = (item) => {
  const t = `${item.estilo} ${item.titulo}`;
  return /3d|low.?poly|ps2|render/i.test(t) ? '3d' : /anime/i.test(t) ? 'anime' : /quadrinho|hq|comic/i.test(t) ? 'hq' : /palito|stick/i.test(t) ? 'palito' : /foto|realista/i.test(t) ? 'foto' : 'pintura';
};

/**
 * Guarda a escolha e vai para Criar. Código: a etapa Cenas abre no modo código com o prompt citado SEM a história
 * da referência (promptEstilo). comoImagens: abre no modo Imagens geradas (referências feitas com gerador de imagem).
 * Nos dois, o Pré-roteiro recebe só a ESTRUTURA do roteiro (formatoRoteiro), nunca o assunto da referência.
 */
export function usarEstilo(item, { comoImagens = false } = {}) {
  const comum = { nome: item.titulo, autor: item.autor || '', refId: item.id, formato: item.formato || '', formatoRoteiro: item.formatoRoteiro || '', duracao: item.duracao || '', precisaWeb: !!item.precisaWeb };
  const dados = comoImagens
    ? { ...comum, modo: 'imagens', estilo: estiloImagemDe(item) }
    : {
      ...comum, modo: 'codigo', estilo: item.estiloSugerido || 'canvas',
      instrucaoClacky: item.promptEstilo ?? item.prompt ?? null, pacotesPython: item.pacotesPython || [], pacotesNpm: item.pacotesNpm || [],
      ferramentas: item.ferramentas.map((f) => ({ nome: f.nome, id: f.id || null, tipo: f.tipo })),
    };
  try { localStorage.setItem('ss.estiloCena', JSON.stringify(dados)); } catch { aviso('O navegador não deixou guardar a escolha.', 'erro'); return; }
  aviso(comoImagens ? `Referência "${item.titulo}" no modo Imagens geradas. Escreva o tema para começar.` : `Estilo "${item.estiloSugeridoNome || item.estiloSugerido}" escolhido com a referência "${item.titulo}". Escreva o tema para começar.`, 'ok', 6000);
  location.hash = '#/';
}

// Selo de viabilidade (classificação nossa em server/curtas-ajustes.json).
const SELO = { sim: ['Roda aqui', 'ok'], parcial: ['Roda em parte', 'parcial'], nao: ['Precisa de ferramenta paga', 'pago'] };
const MOTOR = { codigo: 'feito por código', 'imagens-ia': 'imagens de IA', 'video-ia': 'vídeo de IA', conversa: 'prompt em conversa' };
function seloViavel(item, extra = '') {
  const s = SELO[item.viavelLocal];
  return s ? h(`span.ck-selo.cr-viavel.${s[1]}${extra}`, { title: (item.avisos || []).join('\n') || MOTOR[item.motor] || '' }, s[0]) : null;
}
const iaGerada = (item) => item.motor === 'imagens-ia' || item.motor === 'video-ia';

// Pedidos curtos (texto nosso) para gerar a primeira cena fora do programa; o estilo vai como rótulo, entre aspas.
const pedidoImagem = (item, tema = '[SEU TEMA]') => `Crie uma imagem vertical 9:16 (1080x1920) para a primeira cena de um YouTube Short sobre ${tema}. Visual: "${item.estilo}". Um ponto de foco forte, luz com direção clara, sem texto na imagem, sem marcas e sem pessoas reais.`;
const pedidoClipe = (item, tema = '[SEU TEMA]') => `Clipe vertical 9:16 de 8 segundos para a primeira cena de um YouTube Short sobre ${tema}. Visual: "${item.estilo}". Câmera em movimento lento, um ponto de foco, sem texto, sem marcas e sem pessoas reais.`;
async function copiarEAbrir(texto, url, nome) {
  await ckCopiar(texto, `Pedido copiado. Cole no ${nome}.`);
  window.open(url, '_blank', 'noopener');
}

/**
 * Ferramentas do original sempre visíveis (só os nomes) e, recolhido embaixo (▸ "O que este computador já tem"),
 * o ok/falta de cada uma com o "Me guie". A conferência só roda quando o bloco é aberto.
 * ferramentas: [{ nome, id?, tipo? }] como vêm de /api/clacky/biblioteca.
 */
export function painelFerramentas(ferramentas, { titulo, projeto, modo, estilo } = {}) {
  const ids = [...new Set(ferramentas.filter((f) => f.id).map((f) => f.id))];
  const lista = h('div.cr-chips', ferramentas.map((f) => h('span.cr-chip', f.nome)));
  const dentro = h('div.cr-verif-corpo', h('p.dica', 'Conferindo…'));
  const bloco = h('details.cr-verif', h('summary', 'O que este computador já tem'), dentro);
  let conferido = false;
  bloco.addEventListener('toggle', () => { if (bloco.open && !conferido) { conferido = true; conferir(); } });
  async function conferir() {
    let estado = { itens: [] };
    try { if (ids.length) estado = await api('/requisitos', { metodo: 'POST', corpo: { extras: ids } }); }
    catch (e) { dentro.replaceChildren(h('p.erro', 'Não deu para conferir: ' + e.message)); conferido = false; return; }
    const porId = Object.fromEntries(estado.itens.map((x) => [x.id, x]));
    const linhas = ferramentas.map((f) => {
      if (!f.id || f.tipo === 'nativo') return { nome: f.nome, classe: 'ok', marca: '✓', texto: 'Já vem com o navegador ou o Node.' };
      const r = porId[f.id];
      if (!r) return { nome: f.nome, classe: 'opcional', marca: '○', texto: 'Opcional.' };
      if (r.ok) return { nome: f.nome, classe: 'ok', marca: '✓', texto: r.detalhe || 'Pronto.' };
      if (f.tipo === 'opcional' || f.id.startsWith('opc:')) return { nome: f.nome, classe: 'opcional', marca: '○', texto: /externo/.test(f.id) ? 'Opcional, ferramenta externa.' : 'Opcional, conecte em Conexões.' };
      if (r.opcional) return { nome: f.nome, classe: 'opcional', marca: '○', texto: 'Opcional: ' + (r.detalhe || r.porque) };
      return { nome: f.nome, classe: 'falta', marca: '!', texto: r.detalhe || r.porque };
    });
    const faltam = linhas.filter((l) => l.classe === 'falta').length;
    bloco.querySelector('summary').textContent = `O que este computador já tem${faltam ? ` · faltam ${faltam}` : ' · tudo certo'}`;
    dentro.replaceChildren(
      h('ul.reqs.cr-reqs', linhas.map((l) => h(`li.req.${l.classe}`, h('span.marca-req', l.marca), h('div', h('b', l.nome, l.classe === 'opcional' ? h('span.req-opc', ' · opcional') : null), h('small', l.texto))))),
      h('div.linha-botoes',
        h('small.dica', faltam ? `Faltam ${faltam} item(ns) obrigatório(s) neste computador.` : 'Tudo o que é obrigatório já está neste computador.'),
        h('span.esp'),
        ids.length ? h('button.botao.pequeno' + (faltam ? '.primario' : ''), { type: 'button', onclick: async () => { const { garantirRequisitos } = await import('./guia.js'); garantirRequisitos({ projeto, modo, estilo, extras: ids, titulo, sempre: true }).catch((e) => aviso(e.message, 'erro')); } }, faltam ? 'Me guie' : 'Ver detalhes') : null));
  }
  return h('div.cr-fers', lista, bloco);
}

function painel3d(item) {
  if (!item.tresD) return null;
  const { usaBlender, skills } = item.tresD;
  return h('div.cr-3d',
    h('h4', 'É 3D: o que precisa'),
    h('p.dica', usaBlender
      ? 'O original usa o Blender. Para fazer aqui, precisa do Blender instalado (blender.org) ou de uma skill que faça um visual parecido em three.js:'
      : 'O visual é 3D em código. Uma destas skills ajuda o Claude Code a chegar perto:'),
    h('ul.reqs.cr-reqs', skills.map((s) => h(`li.req.${s.instalada ? 'ok' : 'falta'}`, h('span.marca-req', s.instalada ? '✓' : '!'),
      h('div', h('b', 'skill ' + s.nome), h('small', s.instalada ? 'Instalada em ' + s.caminho : 'Não instalada. Ela fica em ' + s.caminho)),
      h('span.esp'), h('button.botao.pequeno', { onclick: () => ckCopiar(s.caminho, 'Caminho copiado.') }, 'Copiar caminho')))),
    h('div.linha-botoes', usaBlender ? h('a.botao.pequeno', { href: 'https://www.blender.org/download/', target: '_blank', rel: 'noopener' }, 'Baixar o Blender ↗') : null, h('a.botao.pequeno', { href: '#/skills' }, 'Ver as skills')));
}

async function gerarAqui(item) {
  const [{ seletor }, projetos] = await Promise.all([import('./provedores.js'), api('/projetos').catch(() => [])]);
  const s = await seletor('imagem');
  const selProj = h('select', projetos.length ? projetos.map((p) => h('option', { value: p.id }, p.nome)) : h('option', { value: '' }, 'Nenhum projeto: crie um em Criar'));
  const tema = h('input', { type: 'text', placeholder: 'Tema do vídeo (ex.: o farol que apagou sozinho)' });
  const texto = h('textarea', { rows: 5, value: pedidoImagem(item) });
  tema.addEventListener('input', () => { texto.value = pedidoImagem(item, tema.value.trim() || '[SEU TEMA]'); });
  const saida = h('p.dica');
  const bGerar = h('button.botao.primario', 'Gerar a imagem');
  let m;
  bGerar.addEventListener('click', async () => {
    if (!selProj.value) return aviso('Escolha um projeto para guardar a imagem.', 'erro');
    bGerar.disabled = true; saida.textContent = 'Gerando…';
    try {
      await tarefa('/gerar/imagem', { projeto: selProj.value, ...s.valor(), prompt: texto.value.trim(), nome: 'referencia-' + item.id }, (l) => { saida.textContent = l; }, null, { titulo: 'Gerando imagem da referência' });
      aviso('Imagem salva na mídia do projeto.'); m.fechar();
    } catch (e) { saida.textContent = 'Não deu certo: ' + e.message; bGerar.disabled = false; }
  });
  m = ckModal({
    kicker: 'Gerar aqui', titulo: 'Primeira cena com o seu gerador de imagem', sub: 'A imagem vai para a mídia do projeto escolhido.',
    corpo: h('div.ck-form', h('label', 'Gerador', s.el), h('label', 'Projeto', selProj), h('label', 'Tema', tema), h('label', 'Pedido', texto), saida),
    botoes: [bGerar, h('button.botao', { onclick: () => m.fechar() }, 'Cancelar')],
  });
}

// Uma linha discreta no rodapé do detalhe: material de terceiros, não do programa.
function credito(item) {
  return h('p.cr-credito', 'Fonte: ', item.autor ? h('b', item.autor) : 'autor não informado', ' · biblioteca de referência baixada por você',
    item.link ? [' · ', h('a', { href: item.link, target: '_blank', rel: 'noopener' }, 'post original ↗')] : null);
}

function detalhe(item, codexPronto) {
  const video = item.video
    ? h('video.cr-det-video', { src: item.video, poster: item.poster || undefined, autoplay: true, muted: true, loop: true, playsInline: true, controls: true })
    : item.poster ? h('img.cr-det-video', { src: item.poster, alt: '' }) : h('div.cr-det-video.cr-det-vazio', h('span', '🎬'), h('small', 'sem vídeo de prévia'));
  if (video.tagName === 'VIDEO') video.muted = true;
  const gerar = item.gerado ? h('div.cr-gerar',
    h('h4', 'Gerar as imagens fora'),
    h('p.dica', 'O original usa imagem ou vídeo gerado por IA. Copie um pedido curto e abra o site (troque [SEU TEMA]):'),
    h('div.linha-botoes',
      h('button.botao.pequeno', { onclick: () => copiarEAbrir(pedidoImagem(item), 'https://chatgpt.com/', 'ChatGPT') }, 'Gerar no ChatGPT ↗'),
      h('button.botao.pequeno', { onclick: () => copiarEAbrir(pedidoClipe(item), 'https://labs.google/fx/tools/flow', 'Flow') }, 'Gerar no Flow ↗'),
      codexPronto ? h('button.botao.pequeno.primario', { onclick: () => gerarAqui(item).catch((e) => aviso(e.message, 'erro')) }, 'Gerar aqui (ChatGPT pela assinatura)') : null)) : null;
  let m;
  m = ckModal({
    kicker: `${nomeFormato(item.formato)} · curta de referência`, titulo: item.titulo, sub: item.resumo,
    corpo: h('div.cr-det',
      h('div.cr-det-midia', video),
      h('div.cr-det-info',
        h('div.ck-tags', seloViavel(item), h('span.ck-tag', 'Estilo: ' + item.estilo), h('span.ck-tag.acento', 'No programa: ' + (item.estiloSugeridoNome || item.estiloSugerido)),
          item.motor ? h('span.ck-tag', MOTOR[item.motor] || item.motor) : null, item.duracao ? h('span.ck-tag', 'Duração do original: ' + item.duracao) : null),
        h('div.ck-tags', chipsGasto(item), h('small.dica', ' Estimativa: sai do limite da sua assinatura. Seguir o pré-vídeo à risca (estudar os quadros e comparar) pesa ~30% a mais.')),
        item.avisos?.length || item.historiaPropria ? h('ul.cr-avisos',
          item.historiaPropria ? h('li', 'O prompt traz uma história própria: ela fica de fora do pedido. A história do vídeo é sempre a sua (o roteiro).') : null,
          (item.avisos || []).map((a) => h('li', a))) : null,
        item.formatoRoteiro ? h('p.dica.cr-formato', h('b', 'Estrutura de roteiro que ele pede: '), item.formatoRoteiro, ' (vai para o Pré-roteiro, com o seu tema)') : null,
        item.motor === 'conversa' ? h('div.cr-gerar',
          h('h4', 'Prompt em conversa'),
          h('p.dica', 'Este prompt foi feito para colar no Claude Code e ir respondendo em etapas. Copie e cole numa conversa do Claude Code, ou use só como estilo aqui (as perguntas dele ficam de fora: o roteiro e a voz já vêm do ShortsStudio).'),
          h('div.linha-botoes', h('button.botao.pequeno.primario', { onclick: () => ckCopiar(item.prompt || '', 'Prompt copiado. Cole numa conversa do Claude Code.') }, 'Copiar para o Claude Code'))) : null,
        h('h4', 'Ferramentas do original'),
        painelFerramentas(item.ferramentas, { titulo: item.titulo }),
        painel3d(item),
        gerar,
        h('div.cr-prompt-cab', h('h4', item.prompt ? 'Prompt original · só leitura' : 'Prompt original'), h('span.esp'),
          item.prompt ? h('button.botao.pequeno', { onclick: () => ckCopiar(item.prompt, 'Prompt original copiado.') }, 'Copiar') : null),
        item.prompt ? h('pre.ck-texto.cr-prompt', item.prompt) : h('p.dica', 'Este item não tem prompt.txt na pasta.'),
        credito(item))),
    // Feito com gerador de imagem/vídeo: o caminho certo é o modo Imagens geradas (ou gerar fora); o modo código fica como alternativa.
    botoes: [iaGerada(item)
      ? h('button.botao.primario', { onclick: () => { m.fechar(); usarEstilo(item, { comoImagens: true }); } }, 'Usar com Imagens geradas')
      : h('button.botao.primario', { onclick: () => { m.fechar(); usarEstilo(item); } }, 'Usar esse estilo'),
      iaGerada(item) ? h('button.botao', { title: 'Tenta refazer o visual por código, sem gerador de imagem', onclick: () => { m.fechar(); usarEstilo(item); } }, 'Usar como estilo de código') : null,
      item.prompt ? h('button.botao', { onclick: () => ckCopiar(item.prompt, 'Prompt original copiado.') }, 'Copiar o prompt') : null,
      h('span.esp'), h('button.botao', { onclick: () => m.fechar() }, 'Fechar')],
  });
  m.el.classList.add('cr-modal');
}

// ---------------------------------------------------------------- tempo e tokens estimados
// Base: o consumo do estilo em que o curta roda (server/estilos.mjs → CONSUMO_ESTILO, via /api/conexoes).
// Ajustes: a comparação com o pré-vídeo e o esforço alto pesam ~30%; pesquisa na web e pacotes somam alguns minutos.
let CONSUMO = {}, CONSUMO_MODOS = {};
const numeros = (t) => (String(t || '').match(/\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));
const fmtMi = (v) => (v >= 1 ? v.toFixed(1).replace('.', ',').replace(',0', '') + ' mi' : Math.round(v * 1000) + ' mil');
export function gastoDe(item) {
  const base = item.motor === 'imagens-ia' || item.motor === 'video-ia' ? CONSUMO_MODOS.imagens : CONSUMO[item.estiloSugerido];
  if (!base) return null;
  const fator = item.motor === 'imagens-ia' || item.motor === 'video-ia' ? 1 : item.video ? 1.3 : 1.15;
  const [t1, t2] = numeros(base.tempo); const extraMin = (item.precisaWeb ? 5 : 0) + ((item.pacotesPython || []).length ? 5 : 0);
  const tempo = t1 ? `${Math.round(t1 * fator + extraMin)}–${Math.round((t2 || t1) * fator + extraMin)} min` : base.tempo;
  const [k1, k2] = numeros(base.tokens); const emMil = /mil/i.test(base.tokens);
  const tok = (v) => (emMil ? Math.round(v * fator) + ' mil' : fmtMi(v * fator));
  const tokens = k1 != null ? `≈ ${tok(k1)}${k2 != null ? '–' + tok(k2) : ''}` : base.tokens;
  const topoMi = emMil ? (k2 || k1 || 0) / 1000 * fator : (k2 || k1 || 0) * fator;
  const nivel = topoMi >= 2 ? 'muito' : topoMi >= 1 ? 'medio' : 'pouco';
  return { tempo, tokens, nivel, modelo: base.modelo, custo: base.custo };
}
const ROT_NIVEL = { muito: 'gasta muito token', medio: 'gasto médio de tokens', pouco: 'gasta pouco token' };
function chipsGasto(item, curto = false) {
  const g = gastoDe(item); if (!g) return null;
  if (curto) return h(`span.ck-selo.cr-gasto.${g.nivel}`, { title: `${g.tokens} tokens · ${ROT_NIVEL[g.nivel]}` }, `⏱ ${g.tempo}`);
  return [h('span.ck-tag.cr-gasto', '⏱ ' + g.tempo), h('span.ck-tag.cr-gasto', '🔤 ' + g.tokens + ' tokens'), h(`span.ck-tag.cr-gasto.${g.nivel}`, (g.nivel === 'muito' ? '⚠ ' : '') + ROT_NIVEL[g.nivel])];
}

function cartao(item, abrirDetalhe) {
  let video = null;
  const capa = h(`div.ck-capa.${ckClasseCat(CAT_FORMATO[item.formato] || 'Outros')}.cr-capa`, { onclick: abrirDetalhe, role: 'button', tabIndex: 0, title: item.resumo },
    h('div.ck-capa-cheia', item.poster ? h('img.cr-poster', { src: item.poster, alt: '', loading: 'lazy' }) : h('span.ck-capa-glifo', '✦')),
    h('div.ck-capa-topo', h('span.ck-selo', nomeFormato(item.formato)), seloViavel(item), item.video ? h('span.ck-selo.escuro', '▶') : null, chipsGasto(item, true)),
    h('div.cr-rodape', h('b', item.titulo), h('small', item.estilo)));
  capa.addEventListener('keydown', (e) => { if (e.key === 'Enter') abrirDetalhe(); });
  const art = h('article.ck-cartao.cr-cartao', capa,
    h('div.ck-acoes', h('button.botao.primario', { onclick: () => usarEstilo(item, { comoImagens: iaGerada(item) }) }, iaGerada(item) ? 'Usar com Imagens' : 'Usar esse estilo'), h('button.botao', { onclick: abrirDetalhe }, 'Ver')));
  if (item.video) {
    // O vídeo só é carregado ao passar o mouse, e toca mudo.
    art.addEventListener('mouseenter', () => {
      if (!video) {
        video = h('video.cr-video', { muted: true, loop: true, playsInline: true, preload: 'auto', src: item.video });
        video.muted = true;
        video.addEventListener('playing', () => video.classList.add('on'));
        capa.querySelector('.ck-capa-cheia').append(video);
      }
      video.play().catch(() => {});
    });
    art.addEventListener('mouseleave', () => { if (video) { video.pause(); video.classList.remove('on'); try { video.currentTime = 0; } catch { /* sem metadados ainda */ } } });
  }
  return art;
}

export async function abrir(tela, opcoes = {}) {
  const abas = () => (opcoes.abas ? opcoes.abas() : abasBiblioteca('curtas'));
  const [dados, conex] = await Promise.all([api('/clacky/biblioteca'), api('/conexoes').catch(() => ({ itens: [] }))]);
  const codexPronto = !!conex.itens?.find((x) => x.id === 'codex-imagem' && x.pronto);
  CONSUMO = Object.fromEntries((conex.estilosAgente || []).map((e) => [e.id, e.consumo])); CONSUMO_MODOS = conex.consumoModos || {};
  const cab = (n) => ckCab({ selo: `referência · ${n} curtas`, titulo: ['Curtas de ', h('em', 'referência')],
    sub: 'A biblioteca de referência que você baixou, lida direto da pasta. Os textos e prompts são de cada autor e aparecem como vieram, só para consulta.' },
  h('a.botao', { href: '#/biblioteca/guia' }, 'Guia de uso'), h('a.botao.primario', { href: '#/' }, '+ Nova criação'));
  if (!dados.disponivel) {
    tela.replaceChildren(h('div.ck-pagina', cab(0), abas(),
      h('div.vazio', h('b', 'Pasta da biblioteca não encontrada'), h('p', `Procurei em ${dados.pasta}. Para usar outra pasta, defina a variável SHORTS_REFS_CLACKY e abra o ShortsStudio de novo.`))));
    return;
  }
  // Bíblicos sem vídeo vão para o fim; o resto mantém a ordem da pasta.
  const fimDaFila = (i) => (i.formato === 'Biblico' && !i.video ? 1 : 0);
  const itens = dados.itens.map((i, n) => [i, n]).sort((a, b) => fimDaFila(a[0]) - fimDaFila(b[0]) || a[1] - b[1]).map(([i]) => i);
  const formatos = [...new Set(itens.map((i) => i.formato))];
  const filtro = { formato: '', busca: '', soVideo: false };
  const secao = ckSecao('Todos os curtas', itens.length); secao.el.classList.add('ck-secao-topo');
  const grade = h('div.ck-grade.cr-grade');
  const chkVideo = h('input', { type: 'checkbox', onchange: () => { filtro.soVideo = chkVideo.checked; pintar(); } });
  const filtros = h('div.ck-filtros',
    ckChips([['', `Todos (${itens.length})`], ...formatos.map((f) => [f, `${nomeFormato(f)} (${itens.filter((i) => i.formato === f).length})`])], '', (v) => { filtro.formato = v; pintar(); }),
    h('span.esp'), h('label.chip', chkVideo, 'Só com vídeo'),
    ckBusca('Buscar curta, estilo ou ferramenta', (v) => { filtro.busca = v; pintar(); }));

  function pintar() {
    const l = itens.filter((i) => (!filtro.formato || i.formato === filtro.formato) && (!filtro.soVideo || i.video)
      && ckBate(filtro.busca, i.titulo, i.resumo, i.estilo, i.autor, nomeFormato(i.formato), i.ferramentas.map((f) => f.nome)));
    secao.pintar(filtro.formato ? nomeFormato(filtro.formato) : 'Todos os curtas', l.length, l.length === itens.length ? `baixado em ${dados.baixadoEm || '—'}` : `de ${itens.length} curtas`);
    grade.replaceChildren(...(l.length ? l.map((i) => cartao(i, () => detalhe(i, codexPronto)))
      : [h('div.vazio', { style: { gridColumn: '1 / -1' } }, h('b', 'Nenhum curta com esses filtros'), 'Tente outro formato ou limpe a busca.')]));
  }

  tela.replaceChildren(h('div.ck-pagina', cab(itens.length), abas(), filtros, secao.el, grade));
  pintar();
  const ref = new URLSearchParams(location.hash.split('?')[1] || '').get('ref');
  if (ref) { const i = itens.find((x) => x.id === ref); if (i) detalhe(i, codexPronto); }
  return () => { document.querySelectorAll('.ck-modal').forEach((x) => x.remove()); document.querySelectorAll('.modal .caixa.guia').forEach((x) => x.closest('.modal').remove()); };
}
