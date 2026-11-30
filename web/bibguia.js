// Biblioteca → Guia: como usar o ShortsStudio do tema ao vídeo publicado (texto nosso).
// O guia de referência baixado (texto de terceiros) fica num botão à parte, mostrado como veio, só leitura e com o crédito.
import { api, h, aviso } from './api.js';
import { ckCab, ckModal, ckCopiar } from './prompts.js';
import { abasBiblioteca } from './cenas.js';
import { CAPITULOS, SITE_GUIA, urlCapitulo } from './guiaShorts.js';

const PASSOS = [
  { titulo: 'Deixe o computador pronto (uma vez só)', texto: [
    'Abra Ajustes → Conexões e ligue pelo menos um serviço de texto (o Claude Code pela sua assinatura é o mais completo) e um de voz (o Kokoro roda neste computador, sem custo).',
    'Em Ajustes → Configurações, o cartão "Ambiente local" mostra se FFmpeg, Python, Claude Code e yt-dlp foram encontrados. O que estiver em vermelho precisa ser instalado antes.',
    'Se você tem um canal, cadastre em Canais: nome, nicho, paleta e frase de estilo. O programa usa isso como tom e restrições em todo roteiro.',
  ], link: ['#/conexoes', 'Abrir Conexões'] },
  { titulo: 'Escolha o tema', texto: [
    'Na tela Criar, escreva o assunto do vídeo em uma frase e escolha o tipo (história, curiosidade, terror…), o formato (9:16 para Shorts) e a legenda.',
    'Sem ideia? "Gerar 20 histórias" propõe premissas prontas e você só escolhe uma. A tela Pesquisa ajuda a ver o que está funcionando no seu nicho.',
    'Quer partir de um visual que você já viu dar certo? Em Biblioteca → Curtas de referência, abra um curta e clique em "Usar esse estilo": o próximo vídeo já começa com ele.',
  ], link: ['#/', 'Ir para Criar'] },
  { titulo: 'Roteiro', texto: [
    'Na etapa Roteiro, peça à IA ou escreva/cole o seu. Uma frase por linha: cada linha vira uma cena.',
    'Releia em voz alta. Frase curta funciona melhor no celular, e os primeiros 2 segundos precisam prender quem está rolando a tela.',
  ] },
  { titulo: 'Voz', texto: [
    'Na etapa Voz, escolha o serviço e a voz e clique em "Gerar a narração", ou envie um áudio seu.',
    'O programa mede o tempo de cada frase e de cada palavra. Esses tempos guiam as cenas e a legenda, então gere a voz antes das cenas.',
  ] },
  { titulo: 'Cenas', texto: [
    'Escolha como as cenas são feitas: vídeos de acervo (rápido e grátis), imagens geradas, animação por código (o Claude Code desenha e anima no estilo escolhido), os seus arquivos ou só fundo e legenda.',
    'Na animação por código, "O que precisa?" confere tudo o que o estilo pede e, com "Me guie", resolve um item por vez. Ela leva de 15 minutos a mais de uma hora e gasta do limite da sua assinatura: veja as estimativas de tempo e tokens antes de começar.',
    'Com uma referência escolhida, o campo "Ver / editar o prompt" já vem preenchido. Dá para ajustar o texto só para este vídeo.',
  ], link: ['#/biblioteca/skills', 'Ver as skills e os estilos'] },
  { titulo: 'Montagem e editor', texto: [
    'A etapa Montagem junta narração, cenas e legenda numa linha do tempo. Depois, abra o editor para acertar cortes, trocar uma cena, mexer na legenda e pôr música e efeitos.',
    'Os sons ficam em Recursos → Sons, com a licença de cada um. Confira o vídeo inteiro no celular antes de exportar: texto pequeno e coisas importantes no canto direito (onde ficam os botões do Shorts) se perdem.',
  ] },
  { titulo: 'Capa, título e descrição', texto: [
    'Recursos → Thumbnails monta a capa e o pedido para gerar no seu gerador de imagem. Na publicação, a tela de publicar traz título, descrição e hashtags do projeto para você revisar antes de enviar.',
  ], link: ['#/thumbnails', 'Abrir Thumbnails'] },
  { titulo: 'Exportar e publicar', texto: [
    'No editor, exporte o MP4. Em Publicar, conecte o Postiz (ele cuida do login nas redes) e agende para YouTube, TikTok e Instagram, ou use "Baixar o MP4" e publique à mão.',
    'Depois de alguns dias, Publicar → Analytics mostra como cada vídeo foi. Anote o que funcionou e repita o formato no próximo.',
  ], link: ['#/publicacao', 'Abrir Publicação'] },
];

async function guiaClacky() {
  let d;
  try { d = await api('/clacky/guia'); } catch (e) { aviso(e.message, 'erro'); return; }
  if (!d.disponivel) { aviso(`Não achei o guia de referência em ${d.pasta}.`, 'erro', 6000); return; }
  let m;
  m = ckModal({
    kicker: 'Referência de terceiros', titulo: 'Guia de referência (texto original)', sub: 'Texto original, como foi baixado. Só leitura, para consulta.',
    corpo: [h('pre.ck-texto.cr-guia-txt', d.texto), h('small.dica', `Fonte: biblioteca de referência baixada por você (${d.pasta}\\Guia\\GUIA.txt).`)],
    botoes: [h('button.botao', { onclick: () => ckCopiar(d.texto, 'Guia copiado.') }, 'Copiar'), h('span.esp'), h('button.botao.primario', { onclick: () => m.fechar() }, 'Fechar')],
  });
}

// ---------------------------------------------------------------- Guia Shorts com IA (resumo do site, dados em guiaShorts.js)
// O app usa rotas por hash (#/...), então o índice rola até o capítulo por script em vez de âncora #id.
const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function guiaShorts() {
  const caps = CAPITULOS.map((c, n) => {
    const itens = c.topicos.map((t) => h('li', t));
    const corpo = h('div.gs-corpo',
      h('p.gs-frase', c.frase),
      h('ul.gs-topicos', itens),
      c.noApp?.length ? h('p.gs-noapp', h('b', 'No ShortsStudio: '), c.noApp.map(([href, t], i) => [i ? ' · ' : '', h('a', { href }, t)])) : null,
      h('a.botao.pequeno.gs-site', { href: urlCapitulo(c), target: '_blank', rel: 'noopener' }, 'Ler no site ↗'));
    const el = h('details.gs-cap', { id: 'gs-' + c.id, open: n === 0 },
      h('summary', h('span.gs-num', String(n + 1)), h('span.gs-tit', c.titulo), h('small.gs-qtd', `${c.topicos.length} tópicos`)), corpo);
    return { c, el, itens };
  });
  const contagem = h('small.gs-contagem');
  const busca = h('input', { type: 'search', placeholder: 'Buscar no guia (ex.: créditos, legenda, Whisper)', 'aria-label': 'Buscar no guia' });
  const vazio = h('p.dica.gs-vazio', { hidden: true }, 'Nada encontrado. Tente outra palavra.');
  let abertosAntes = null; // lembra quais capítulos estavam abertos antes da busca
  busca.addEventListener('input', () => {
    const q = semAcento(busca.value.trim());
    if (q && !abertosAntes) abertosAntes = caps.map((x) => x.el.open);
    let total = 0;
    caps.forEach((x, i) => {
      if (!q) { x.el.hidden = false; x.itens.forEach((li) => { li.hidden = false; }); if (abertosAntes) x.el.open = abertosAntes[i]; return; }
      const doCap = semAcento(`${x.c.titulo} ${x.c.frase}`).includes(q);
      let n = 0;
      x.itens.forEach((li) => { const ok = doCap || semAcento(li.textContent).includes(q); li.hidden = !ok; if (ok) n++; });
      x.el.hidden = !n; x.el.open = !!n; total += n;
    });
    if (!q) abertosAntes = null;
    vazio.hidden = !q || total > 0;
    contagem.textContent = q ? `${total} tópico${total === 1 ? '' : 's'}` : '';
  });
  const irPara = (x) => (e) => { e.preventDefault(); x.el.hidden = false; x.el.open = true; x.el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return h('section.gs',
    h('div.gs-cab', h('h2', 'Guia Shorts com IA'), h('p.dica', 'Resumo do guia ', h('a', { href: SITE_GUIA, target: '_blank', rel: 'noopener' }, 'mastof.github.io/shorts'), ', na ordem do site. Cada capítulo leva à página completa.')),
    h('nav.gs-indice', { 'aria-label': 'Capítulos' }, caps.map((x, n) => h('a.chip', { href: '#/biblioteca/guia', onclick: irPara(x) }, `${n + 1}. ${x.c.titulo}`))),
    h('div.gs-busca', h('div.ck-busca', busca), contagem),
    vazio,
    h('div.gs-caps', caps.map((x) => x.el)));
}

export async function abrir(tela) {
  tela.replaceChildren(h('div.ck-pagina.bg-pagina',
    ckCab({ selo: 'guia · do tema ao vídeo publicado', titulo: ['Como fazer um Short ', h('em', 'do começo ao fim')], sub: 'O guia Shorts com IA resumido e, logo abaixo, os passos no ShortsStudio.' },
      h('button.botao', { onclick: guiaClacky }, 'Guia de referência (texto original)'), h('a.botao.primario', { href: '#/' }, '+ Nova criação')),
    abasBiblioteca('guia'),
    guiaShorts(),
    h('div.gs-cab.gs-uso', h('h2', 'Passo a passo no ShortsStudio'), h('p.dica', 'Como fazer um Short do começo ao fim no programa, na ordem em que você vai usar.')),
    h('ol.bg-passos', PASSOS.map((p, n) => h('li.bg-passo',
      h('span.bg-num', String(n + 1)),
      h('div', h('h3', p.titulo), p.texto.map((t) => h('p', t)), p.link ? h('a.botao.pequeno', { href: p.link[0] }, p.link[1] + ' →') : null)))),
    h('p.dica.bg-nota', 'Dica: tudo o que você cria fica em Biblioteca → Projetos. Duplicar um projeto que deu certo e trocar só o tema é o jeito mais rápido de manter um formato.')));
}
