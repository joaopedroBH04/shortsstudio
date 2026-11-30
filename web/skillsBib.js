// Biblioteca → Skills: as skills que fazem as cenas, num catálogo com capa, filtros por categoria e cartões em 3 colunas.
// Junta as skills instaladas neste PC (/api/skills) com as da comunidade (/api/clacky/skills, com o link e o autor).
// Cada cartão: se um estilo do programa usa a skill → "Usar esse estilo"; se está instalada → "Copiar pedido";
// se não está → "Copiar para instalar" (pedido pronto para colar no Claude Code).
import { api, h, aviso } from './api.js';
import { abasBiblioteca } from './cenas.js';

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const resumir = (t, n = 170) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…'; };
const chave = (s) => semAcento(s).replace(/[^a-z0-9]+/g, '');

function categoriaLocal(s) {
  const t = semAcento(`${s.pasta} ${s.nome} ${s.descricao}`);
  if (/\b(3d|three|voxel|low-poly|blender|minecraft|papercraft)\b/.test(t)) return '3D';
  if (/\b(ffmpeg|edit|cut|caption|footage|video-use)\b/.test(t)) return 'Edição';
  if (/\b(motion|remotion|gsap|easing|explainer|graph|map)\b/.test(t)) return 'Motion';
  if (/\b(design|landing|ui|layout|typography|artifact)\b/.test(t)) return 'Design';
  if (/\b(2d|svg|sprite|pixel|stick|drawn|ink|doodle|cartoon|line art|animate)\b/.test(t)) return '2D';
  if (/\b(video|short|reel|film)\b/.test(t)) return 'Vídeo';
  return 'Outros';
}

async function copiar(texto, msg) {
  try { await navigator.clipboard.writeText(texto); aviso(msg); } catch { aviso('Não deu para copiar: selecione o texto.', 'info'); }
}

export async function abrir(tela) {
  const [locais, comunidade, prompts] = await Promise.all([
    api('/skills').catch(() => []), api('/clacky/skills').catch(() => ({ skills: [] })), api('/prompts').catch(() => ({ prompts: [] })),
  ]);
  const listaLocal = Array.isArray(locais) ? locais : (locais.skills || []);
  // estilos do programa que usam cada skill (para o botão "Usar esse estilo")
  const estilosPorSkill = {};
  for (const p of (prompts.prompts || []).filter((x) => x.origem === 'estilo' && x.estilo && x.skills?.length)) for (const s of p.skills) (estilosPorSkill[chave(s)] ||= []).push(p);
  const usoDe = (...nomes) => { for (const n of nomes) { const k = chave(n); if (estilosPorSkill[k]) return estilosPorSkill[k][0]; } return null; };

  const itens = [];
  const vistos = new Set();
  for (const c of comunidade.skills || []) {
    const local = c.pastaLocal ? listaLocal.find((l) => l.pasta === c.pastaLocal) : null;
    if (local) vistos.add(local.pasta);
    itens.push({ nome: c.nome, categoria: c.categoria || 'Outros', texto: c.resumo, autor: c.autor, link: c.x_url || c.instalar, instalar: c.instalar, instalada: !!c.instalada, pasta: c.pastaLocal, estilo: usoDe(c.pastaLocal || '', c.id, c.nome) });
  }
  for (const l of listaLocal) {
    if (vistos.has(l.pasta)) continue;
    itens.push({ nome: l.nome || l.pasta, categoria: categoriaLocal(l), texto: l.descricao, autor: '', link: null, instalar: null, instalada: true, pasta: l.pasta, estilo: usoDe(l.pasta, l.nome || '') });
  }
  // as que já movem um estilo do programa primeiro, depois as instaladas, depois o resto
  itens.sort((a, b) => (b.estilo ? 2 : 0) + (b.instalada ? 1 : 0) - ((a.estilo ? 2 : 0) + (a.instalada ? 1 : 0)));
  const cats = ['Tudo', ...['Vídeo', '3D', 'Edição', 'Motion', 'Design', 'YouTube', '2D', 'Outros'].filter((c) => itens.some((i) => i.categoria === c))];
  let cat = 'Tudo', busca = '';

  const chips = h('div.sk-chips');
  const grade = h('div.sk-grade', { id: 'sk-grade' });
  const campo = h('input', { type: 'search', placeholder: 'Buscar skill' });
  campo.addEventListener('input', () => { busca = semAcento(campo.value.trim()); pintar(); });

  function cartao(i) {
    const principal = i.estilo
      ? h('button.botao.primario', { onclick: () => { try { localStorage.setItem('ss.estiloCena', JSON.stringify({ modo: i.estilo.modo || 'codigo', estilo: i.estilo.estilo, nome: i.estilo.titulo })); } catch { /* segue */ } aviso(`Estilo "${i.estilo.titulo}" escolhido: o próximo vídeo começa com ele.`); location.hash = '#/'; } }, 'Usar esse estilo')
      : i.instalada
        ? h('button.botao.primario', { onclick: () => copiar(`Use a skill "${i.pasta || i.nome}" para fazer um YouTube Short vertical 9:16 (1080x1920, 30 fps, até 60 s) sobre [O ASSUNTO], em português do Brasil. Sem marcas ou personagens de terceiros. Mostre 3 quadros antes do render final.`, 'Pedido copiado. Cole no Claude Code.') }, 'Copiar pedido')
        : h('button.botao.primario', { onclick: () => copiar(`Instale a skill de ${i.instalar || i.link} no meu Claude Code (pasta ~/.claude/skills), confira se ela carrega e me diga como usar.`, 'Pedido de instalação copiado. Cole no Claude Code.') }, 'Copiar para instalar');
    return h('article.sk-cartao',
      h('div.sk-topo', h('span.sk-cat', i.categoria), i.instalada ? h('span.sk-ok', '✓ instalada') : null),
      h('h3', i.nome),
      h('p', resumir(i.texto)),
      h('small.sk-autor', i.estilo ? `move o estilo "${i.estilo.titulo}"` : i.autor ? `por ${i.autor}` : 'neste computador'),
      h('div.sk-botoes', principal, i.link ? h('a.botao.sk-link', { href: i.link, target: '_blank', rel: 'noopener', title: 'Abrir a página da skill' }, '↗') : null));
  }

  function pintar() {
    chips.replaceChildren(...cats.map((c) => h(`button.sk-chip${c === cat ? '.on' : ''}`, { onclick: () => { cat = c; pintar(); } }, c)));
    const vis = itens.filter((i) => (cat === 'Tudo' || i.categoria === cat) && (!busca || semAcento(`${i.nome} ${i.texto} ${i.autor} ${i.categoria}`).includes(busca)));
    grade.replaceChildren(...(vis.length ? vis.map(cartao) : [h('div.vazio', { style: { gridColumn: '1 / -1' } }, h('b', 'Nenhuma skill com esse filtro'), 'Troque a categoria ou a busca.')]));
  }

  const mascoteLugar = h('div.sk-mascote');
  import('./mascote.js').then(({ mascote }) => mascoteLugar.append(mascote({ tamanho: 190, humor: 'feliz' }))).catch(() => {});
  const instaladas = itens.filter((i) => i.instalada).length;
  tela.replaceChildren(h('div.pagina.sk-pagina',
    abasBiblioteca('skills'),
    h('section.sk-hero',
      h('div',
        h('span.sk-kicker', h('i'), `skills para o Claude Code · ${instaladas} de ${itens.length} instaladas`),
        h('h1', 'Cada estilo de cena', h('br'), h('em', 'vem de uma skill.')),
        h('p', 'Uma skill é um pacote de instruções que ensina o Claude Code a desenhar e animar de um jeito. Escolha uma, use o estilo que ela move ou copie o pedido para instalar.'),
        h('div.sk-acoes', h('button.botao.primario', { onclick: () => grade.scrollIntoView({ behavior: 'smooth' }) }, 'Ver as skills'), h('a.botao', { href: '#/prompts' }, 'Ver curtas com prompt'))),
      mascoteLugar),
    h('div.sk-barra', chips, h('span.esp'), campo),
    grade));
  pintar();
}
