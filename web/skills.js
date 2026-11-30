// Tela Skills: catálogo das skills instaladas em ~/.claude/skills, no modelo de biblioteca (em cartaz, chips, grade).
// Cruza com os estilos de vídeo do programa (os prompts de estilo trazem as skills que cada estilo usa).
import { api, h, aviso } from './api.js';
import { ckCab, ckSecao, ckCopiar, ckCapa, ckEmCartaz, ckChips, ckBusca, ckModal, ckBate } from './prompts.js';

const CATEGORIAS = ['Animação 2D', '3D', 'Motion', 'Edição de vídeo', 'Áudio', 'Design', 'Outros'];
// Categoria pelo nome conhecido; o resto é deduzido da descrição.
const POR_NOME = {
  'line-art-animation': 'Animação 2D', 'directing-stickman-videos': 'Animação 2D', 'stick-figure': 'Animação 2D', anidoodle: 'Animação 2D', animate: 'Animação 2D',
  pixelfx: 'Animação 2D', 'sakuga-vfx': 'Animação 2D', 'dan-koe': 'Animação 2D', 'minimalistic-graphics': 'Animação 2D', 'rossark-motion-skill': 'Animação 2D', kurzgesagt: 'Animação 2D',
  'cartoon-3d-short': '3D', 'zach-d-films': '3D', 'zach-3d-films': '3D', 'low-poly': '3D', minecraft: '3D', breakdown: '3D', 'map-route': '3D', papercraft: '3D', manimgx: '3D',
  'remotion-best-practices': 'Motion', 'remotion-create': 'Motion', 'remotion-markup': 'Motion', 'remotion-render': 'Motion', gsap: 'Motion', 'animation-systems': 'Motion',
  'motion-prompt': 'Motion', graph: 'Motion', 'html-explainer-video': 'Motion', brag: 'Motion', 'brag-slim': 'Motion',
  'ffmpeg-skill': 'Edição de vídeo', 'video-use': 'Edição de vídeo', 'video-to-superprompt': 'Edição de vídeo', watch: 'Edição de vídeo',
  'landing-page-design': 'Design', 'stitch-extract-design-md': 'Design', 'stitch-generate-design': 'Design',
};
function categoriaDe(s) {
  if (POR_NOME[s.pasta]) return POR_NOME[s.pasta];
  const t = `${s.pasta} ${s.nome} ${s.descricao}`.toLowerCase();
  if (/\b(audio|áudio|sound|som|voice|voz|tts|music|música)\b/.test(t)) return 'Áudio';
  if (/\b(3d|three\.js|voxel|low-poly|blender)\b/.test(t)) return '3D';
  if (/\b(ffmpeg|edit|edição|cut|caption|legenda|footage)\b/.test(t)) return 'Edição de vídeo';
  if (/\b(motion|remotion|gsap|easing|explainer)\b/.test(t)) return 'Motion';
  if (/\b(2d|svg|sprite|pixel|stick|drawn|ink|doodle|cartoon)\b/.test(t)) return 'Animação 2D';
  if (/\b(design|ui|landing|typography|layout)\b/.test(t)) return 'Design';
  return 'Outros';
}
const VISUAL = { 'Animação 2D': '2D', '3D': '3D', Motion: 'Motion', 'Edição de vídeo': 'Outros', 'Áudio': 'Outros', Design: 'Pintado e papel', Outros: 'Outros' };
const PEDIDO = {
  'Animação 2D': 'uma cena animada em 2D que ilustre [O ASSUNTO], com movimento o tempo todo',
  '3D': 'uma cena 3D que mostre [O ASSUNTO], com a câmera sempre em movimento',
  Motion: 'motion graphics que expliquem [O ASSUNTO] (texto grande, formas e números animados)',
  'Edição de vídeo': 'a edição do vídeo [ARQUIVO] (cortes, legenda e áudio no ponto)',
  'Áudio': 'o áudio de [O VÍDEO] (voz, música e efeitos bem abaixo da voz)',
  Design: 'a identidade visual de [O CANAL] (paleta, tipografia e capa do vídeo)',
  Outros: '[O QUE VOCÊ QUER]',
};
const comoUsar = (s, cat) => `Use a skill "${s.nome || s.pasta}" para fazer ${PEDIDO[cat]} em um YouTube Short vertical 9:16 (1080x1920, 30 fps, até 60 segundos), em português do Brasil. Sem marcas, personagens ou músicas de terceiros. Mostre 3 quadros antes do render final e entregue um MP4 nesta pasta.`;
const resumir = (t, n = 150) => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf('. ') + 1, c.lastIndexOf(' '))) + '…'; };

export async function abrir(tela, idAberto) {
  const [skills, dadosPrompts, comunidade] = await Promise.all([api('/skills'), api('/prompts').catch(() => ({ prompts: [] })), api('/clacky/skills').catch(() => ({ disponivel: false, skills: [] }))]);
  // skill → estilos do programa que a usam
  const estilos = dadosPrompts.prompts.filter((p) => p.origem === 'estilo' && p.skills?.length);
  const usosDe = (s) => estilos.filter((p) => p.skills.includes(s.pasta) || p.skills.includes(s.nome));
  const lista = skills.map((s) => ({ ...s, categoria: categoriaDe(s), usos: usosDe(s) }))
    .sort((a, b) => b.usos.length - a.usos.length || a.pasta.localeCompare(b.pasta));
  const filtro = { categoria: '', busca: '', soUsadas: false };

  function detalhes(s) {
    const pedido = comoUsar(s, s.categoria);
    let m;
    m = ckModal({
      kicker: `${s.categoria}${s.licenca ? ' · ' + s.licenca : ''}`, titulo: s.nome || s.pasta,
      corpo: [
        h('p', s.descricao || 'Sem descrição no SKILL.md.'),
        h('div.ck-tags', h('span.ck-tag', 'Pasta: ~/.claude/skills/' + s.pasta), s.licenca ? h('span.ck-tag', 'Licença: ' + s.licenca) : h('span.ck-tag', 'Licença não informada')),
        h('h4', s.usos.length ? `Usada em ${s.usos.length} estilo(s) do programa` : 'Ainda não é usada por nenhum estilo do programa'),
        s.usos.length ? h('div.ck-tags', s.usos.map((p) => h('a.ck-tag.acento', { href: `#/prompts/${p.id}`, onclick: () => m.fechar() }, p.titulo))) : h('small.dica', 'Dá para usar à mão, colando o pedido abaixo no Claude Code.'),
        h('h4', 'Como usar (para colar no Claude Code)'), h('pre.ck-texto', pedido),
      ],
      botoes: [h('button.botao.primario', { onclick: () => ckCopiar(pedido, 'Pedido copiado. Cole no Claude Code.') }, 'Copiar como usar'),
        h('button.botao', { onclick: () => ckCopiar('~/.claude/skills/' + s.pasta, 'Caminho copiado.') }, 'Copiar a pasta')],
      aoFechar: () => { if (location.hash.startsWith('#/skills/')) history.replaceState(null, '', '#/skills'); },
    });
  }

  const capa = (s, extra = '') => ckCapa({
    categoria: s.categoria, visual: VISUAL[s.categoria], titulo: s.nome || s.pasta, extraClasse: extra,
    selos: [h('span.ck-selo', s.categoria), s.usos.length ? h('span.ck-selo.ambar', `${s.usos.length} estilo${s.usos.length > 1 ? 's' : ''}`) : null],
    onclick: () => detalhes(s),
  });

  const destaques = lista.filter((s) => s.usos.length).slice(0, 6);
  const cartaz = ckEmCartaz(destaques.length ? destaques : lista.slice(0, 5), (s) => ({
    kicker: s.categoria, titulo: s.nome || s.pasta, desc: resumir(s.descricao, 220),
    botoes: [h('button.botao.primario.grande', { onclick: () => ckCopiar(comoUsar(s, s.categoria), 'Pedido copiado. Cole no Claude Code.') }, 'Copiar como usar'), h('button.botao.grande', { onclick: () => detalhes(s) }, 'Ver detalhes')],
    arte: [ckCapa({ categoria: s.categoria, visual: VISUAL[s.categoria], titulo: s.usos.map((p) => p.titulo).slice(0, 2).join(' · ') || s.licenca || '', selos: ['Usada em'], extraClasse: '.ck-atras' }), capa(s)],
  }));

  const secao = ckSecao('Todas as skills', lista.length); secao.el.classList.add('ck-secao-topo');
  const grade = h('div.ck-grade');
  const presentes = CATEGORIAS.filter((c) => lista.some((s) => s.categoria === c));
  const chkUsadas = h('input', { type: 'checkbox', onchange: () => { filtro.soUsadas = chkUsadas.checked; pintar(); } });
  const filtros = h('div.ck-filtros',
    ckChips([['', 'Todas'], ...presentes.map((c) => [c, c])], '', (v) => { filtro.categoria = v; pintar(); }),
    h('span.esp'), h('label.chip', chkUsadas, 'Usadas nos estilos'),
    ckBusca('Buscar skill', (v) => { filtro.busca = v; pintar(); }));

  function pintar() {
    const l = lista.filter((s) => (!filtro.categoria || s.categoria === filtro.categoria) && (!filtro.soUsadas || s.usos.length) && ckBate(filtro.busca, s.pasta, s.nome, s.descricao, s.usos.map((p) => p.titulo)));
    secao.pintar(filtro.categoria || (filtro.soUsadas ? 'Usadas nos estilos' : 'Todas as skills'), l.length, l.length === lista.length ? null : `de ${lista.length} skills instaladas`);
    grade.replaceChildren(...(l.length ? l.map((s) => h('article.ck-cartao',
      capa(s),
      h('div.ck-meta', h('span.ck-kicker', [s.categoria, s.licenca].filter(Boolean).join(' · ')), h('b', s.nome || s.pasta), h('small', resumir(s.descricao, 110))),
      s.usos.length ? h('div.ck-tags', s.usos.slice(0, 2).map((p) => h('a.ck-tag.acento', { href: `#/prompts/${p.id}`, title: 'Ver o prompt do estilo' }, p.titulo)), s.usos.length > 2 ? h('span.ck-tag', `+${s.usos.length - 2}`) : null) : null,
      h('div.ck-acoes', h('button.botao.primario', { onclick: () => ckCopiar(comoUsar(s, s.categoria), 'Pedido copiado. Cole no Claude Code.') }, 'Copiar como usar'), h('button.botao', { onclick: () => detalhes(s) }, 'Detalhes'))))
      : [h('div.vazio', { style: { gridColumn: '1 / -1' } }, h('b', lista.length ? 'Nenhuma skill com esses filtros' : 'Nenhuma skill instalada'), lista.length ? 'Tente outra categoria ou limpe a busca.' : 'As skills ficam em ~/.claude/skills.')]));
  }

  tela.replaceChildren(h('div.ck-pagina',
    ckCab({ selo: `skills · ${lista.length} instaladas`, titulo: ['Skills que ', h('em', 'dão vida'), ' aos estilos'], sub: `As ${lista.length} skills instaladas em ~/.claude/skills e em quais estilos do programa cada uma entra.` },
      h('a.botao', { href: '#/prompts/prontos' }, 'Ver os prompts de estilo')),
    cartaz.el, filtros, secao.el, grade, secaoComunidade(comunidade)));
  pintar();
  if (idAberto) { const s = lista.find((x) => x.pasta === idAberto); if (s) detalhes(s); else aviso('Skill não encontrada: ' + idAberto, 'erro'); }
  return () => { cartaz.parar(); document.querySelectorAll('.ck-modal').forEach((m) => m.remove()); };
}

// Skills da comunidade, da biblioteca do Clacky que o usuário baixou: nome, autor, categoria e resumo como vieram, com os links.
function secaoComunidade(c) {
  if (!c?.disponivel || !c.skills?.length) return null;
  const filtro = { categoria: '', busca: '' };
  const cats = [...new Set(c.skills.map((s) => s.categoria))];
  const sec = ckSecao('Skills da comunidade', c.skills.length, 'Textos como vieram de cada autor. Instalar é por sua conta: confira o repositório antes.');
  const lista = h('div.cr-sk-lista');
  const pintar = () => {
    const l = c.skills.filter((s) => (!filtro.categoria || s.categoria === filtro.categoria) && ckBate(filtro.busca, s.nome, s.autor, s.resumo, s.categoria));
    lista.replaceChildren(...(l.length ? l.map((s) => h('article.cr-sk',
      h('div.cr-sk-topo', h('b', s.nome), h('span.ck-tag', s.categoria), s.instalada ? h('span.ck-tag.ok', { title: '~/.claude/skills/' + s.pastaLocal }, '✓ instalada') : null),
      h('small.dica', 'por ' + (s.autor || 'autor não informado') + ''),
      h('p', s.resumo),
      h('div.linha-botoes',
        s.x_url ? h('a.botao.pequeno', { href: s.x_url, target: '_blank', rel: 'noopener' }, 'Post ↗') : null,
        s.instalar ? h('a.botao.pequeno', { href: s.instalar, target: '_blank', rel: 'noopener' }, 'Instalar ↗') : null,
        s.instalar ? h('button.botao.pequeno.fantasma', { onclick: () => ckCopiar(s.instalar, 'Link copiado.') }, 'Copiar link') : null)))
      : [h('div.vazio', h('b', 'Nenhuma skill com esses filtros'))]));
  };
  const el = h('section.cr-comunidade', sec.el,
    h('div.ck-filtros', ckChips([['', 'Todas'], ...cats.map((x) => [x, x])], '', (v) => { filtro.categoria = v; pintar(); }), h('span.esp'),
      h('small.dica', `${c.skills.filter((s) => s.instalada).length} de ${c.skills.length} já instaladas`),
      ckBusca('Buscar skill da comunidade', (v) => { filtro.busca = v; pintar(); })),
    lista);
  pintar();
  return el;
}
