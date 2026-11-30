// Tela Thumbnails: catálogo de formatos de capa, prompt pronto para copiar (ChatGPT, Gemini, Midjourney, inglês),
// "Melhorar com IA", "Gerar aqui" com o gerador conectado e um checklist antes de publicar.
import { api, h, aviso, tarefa } from './api.js';
import { seletor } from './provedores.js';
import { ckCab, ckSecao } from './prompts.js';

const CHAVE_FIX = 'th-fixados';
const CHAVE_ULT = 'th-ultimo';
let cache = null;
const dados = async () => (cache ||= await api('/thumbnails/formatos'));
const consulta = () => new URLSearchParams(location.hash.split('?')[1] || '');

function lerLocal(chave, padrao) { try { const v = JSON.parse(localStorage.getItem(chave)); return v ?? padrao; } catch { return padrao; } }
function gravarLocal(chave, v) { try { localStorage.setItem(chave, JSON.stringify(v)); } catch { /* sem armazenamento: segue sem lembrar */ } }
const fixados = () => new Set(lerLocal(CHAVE_FIX, []));
function alternarFixado(id) { const s = fixados(); s.has(id) ? s.delete(id) : s.add(id); gravarLocal(CHAVE_FIX, [...s]); return s.has(id); }

// SVG do catálogo (escrito pelo próprio programa, sem dados do usuário).
function esquema(f, classe = 'th-esquema') { const d = h(`div.${classe}`); d.innerHTML = f.svg; return d; }

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const t = h('textarea', { value: texto, style: { position: 'fixed', opacity: 0 } }); document.body.append(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  aviso('Prompt copiado.');
}

const cabecalho = (aba, d) => h('div',
  ckCab({ selo: 'thumbnails · 70 formatos com exemplos reais', titulo: ['Capas que ', h('em', 'chamam atenção')], sub: 'Escolha um formato de capa e leve o prompt pronto para o ChatGPT, Gemini ou Midjourney.' }),
  h('div.abas-pagina', [['', 'Formatos (70)'], ['esquemas', 'Esquemas próprios'], ['checklist', 'Checklist']].map(([r, n]) => h(`button${aba === (r || 'formatos') ? '.on' : ''}`, { onclick: () => { location.hash = '#/thumbnails' + (r ? '/' + r : ''); } }, n))));

export async function abrir(tela, id) {
  const d = await dados();
  if (id === 'checklist') return checklist(tela, d);
  if (id === 'referencias') { location.replace('#/thumbnails'); return; }
  if (id === 'esquemas') return catalogo(tela, d);
  if (id) return detalhe(tela, d, decodeURIComponent(id));
  return (await import('./thumbRefs.js')).referencias(tela, cabecalho, d);
}

// ---------------------------------------------------------------- catálogo
function catalogo(tela, d) {
  const estado = lerLocal('th-filtros', {}) || {};
  let gatilho = estado.gatilho || '', elemento = estado.elemento || '', nicho = estado.nicho || '', soFixados = !!estado.soFixados, busca = '';
  const gNome = Object.fromEntries(d.gatilhos.map((g) => [g.id, g.nome]));
  const barraG = h('div.filtros.th-filtros');
  const selEl = h('select', { onchange: () => { elemento = selEl.value; pintar(); } }, h('option', { value: '' }, 'todos'), d.elementos.map((e) => h('option', { value: e, selected: e === elemento }, e)));
  const selNi = h('select', { onchange: () => { nicho = selNi.value; pintar(); } }, h('option', { value: '' }, 'todos'), d.nichos.map((n) => h('option', { value: n, selected: n === nicho }, n)));
  const campoBusca = h('input', { type: 'search', placeholder: 'Buscar formato' });
  campoBusca.addEventListener('input', () => { busca = campoBusca.value.trim().toLowerCase(); pintar(); });
  const dicaG = h('p.dica.th-dica-gatilho');
  const grade = h('div.th-grade');
  const contagem = h('small.dica');
  const secao = ckSecao('Todos os formatos', d.formatos.length); secao.el.classList.add('ck-secao-topo');
  const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function pintar() {
    gravarLocal('th-filtros', { gatilho, elemento, nicho, soFixados });
    const fix = fixados();
    barraG.replaceChildren(
      h(`button.chip${!gatilho ? '.on' : ''}`, { onclick: () => { gatilho = ''; pintar(); } }, 'Todos'),
      ...d.gatilhos.map((g) => h(`button.chip.th-g-${g.id}${gatilho === g.id ? '.on' : ''}`, { title: g.dica, onclick: () => { gatilho = gatilho === g.id ? '' : g.id; pintar(); } }, h('i.th-ponto'), g.nome)),
      h('span.th-sep'),
      h('label.chip', h('span', 'Elemento'), selEl), h('label.chip', h('span', 'Nicho'), selNi),
      h(`button.chip${soFixados ? '.on' : ''}`, { onclick: () => { soFixados = !soFixados; pintar(); } }, `★ Fixados (${fix.size})`));
    dicaG.textContent = gatilho ? `${gNome[gatilho]}: ${d.gatilhos.find((g) => g.id === gatilho).dica}` : 'Filtre pelo tipo de atenção que a capa provoca, pelos elementos que você tem e pelo nicho do canal.';
    const b = semAcento(busca);
    const vis = d.formatos.filter((f) => (!gatilho || f.gatilho === gatilho) && (!elemento || f.elementos.includes(elemento)) && (!nicho || f.nichos.includes(nicho)) && (!soFixados || fix.has(f.id))
      && (!b || semAcento(`${f.nome} ${f.descricao} ${f.elementos.join(' ')} ${f.nichos.join(' ')}`).includes(b)));
    // fixados primeiro
    vis.sort((a, z) => (fix.has(z.id) - fix.has(a.id)));
    contagem.textContent = `${vis.length} de ${d.formatos.length} formatos`;
    secao.pintar(gatilho ? gNome[gatilho] : soFixados ? 'Fixados' : 'Todos os formatos', vis.length);
    grade.replaceChildren(...(vis.length ? vis.map((f) => cartao(f, fix.has(f.id), gNome, pintar)) : [h('div.vazio.th-vazio', h('b', soFixados && !fix.size ? 'Nenhum formato fixado' : 'Nada com esses filtros'), soFixados && !fix.size ? 'Clique na estrela de um formato para fixá-lo aqui.' : 'Tire um filtro ou mude a busca.')]));
  }
  tela.replaceChildren(h('div.pagina.th-pagina', cabecalho('esquemas', d), barraG, h('div.th-linha-info', dicaG, h('span.esp'), contagem, campoBusca), secao.el, grade));
  pintar();
}

function cartao(f, fixado, gNome, aoMudar) {
  const abrirF = () => { location.hash = `#/thumbnails/${f.id}`; };
  const estrela = h(`button.th-estrela${fixado ? '.on' : ''}`, { title: fixado ? 'Desafixar' : 'Fixar nos favoritos', 'aria-label': 'Fixar', onclick: (e) => { e.stopPropagation(); alternarFixado(f.id); aoMudar(); } }, fixado ? '★' : '☆');
  return h('article.th-cartao', { tabIndex: 0, onclick: abrirF, onkeydown: (e) => { if (e.key === 'Enter') abrirF(); } },
    h('div.th-quadro', f.exemplo ? h('img.th-exemplo', { src: f.exemplo, alt: 'Exemplo: ' + f.nome, loading: 'lazy' }) : esquema(f)),
    h('div.th-corpo',
      h('div.th-titulo-linha', h('b', f.nome), h(`span.th-selo.th-g-${f.gatilho}`, h('i.th-ponto'), gNome[f.gatilho]), estrela),
      h('p', f.descricao),
      h('div.th-tags', f.elementos.map((e) => h('span.th-tag', e)))));
}

// ---------------------------------------------------------------- detalhe + prompt
async function detalhe(tela, d, id) {
  const f = d.formatos.find((x) => x.id === id);
  if (!f) { tela.replaceChildren(h('div.pagina', h('div.vazio', h('b', 'Formato não encontrado'), h('a.botao', { href: '#/thumbnails' }, 'Voltar ao catálogo')))); return; }
  const g = d.gatilhos.find((x) => x.id === f.gatilho);
  const ult = lerLocal(CHAVE_ULT, {}) || {};
  const lista = await api('/projetos').catch(() => []);
  const canal = await api('/thumbnails/canal').catch(() => null);
  const idInicial = consulta().get('projeto') || (lista.some((p) => p.id === ult.projeto) ? ult.projeto : '');

  // ----- entradas
  const selProj = h('select', h('option', { value: '' }, '— Sem projeto (digitar o tema) —'), lista.map((p) => h('option', { value: p.id, selected: p.id === idInicial }, p.nome)));
  const tema = h('input', { type: 'text', placeholder: 'Tema do vídeo, ex.: o farol que acendia sozinho' });
  const texto = h('input', { type: 'text', maxLength: 40, placeholder: f.exemploTexto ? `Texto da capa, ex.: ${f.exemploTexto}` : 'Texto da capa (opcional, até 4 palavras)' });
  const contaPal = h('small.dica.th-conta');
  let proporcao = ult.proporcao === '9:16' ? '9:16' : '16:9';
  const chipsProp = h('div.th-prop');
  const usarCanal = h('input', { type: 'checkbox', checked: ult.usarCanal !== false });
  const infoTema = h('small.dica');

  const pintarProp = () => chipsProp.replaceChildren(...[['16:9', 'Vídeo longo 16:9'], ['9:16', 'Capa de Shorts 9:16']].map(([v, n]) => h(`button.chip${proporcao === v ? '.on' : ''}`, { onclick: () => { proporcao = v; pintarProp(); remontar(); } }, n)));
  pintarProp();

  // ----- saída
  const VERSOES = [['chatgpt', 'ChatGPT / DALL·E'], ['gemini', 'Gemini (Nano Banana)'], ['midjourney', 'Midjourney'], ['ingles', 'Inglês genérico']];
  let versao = VERSOES.some(([v]) => v === ult.versao) ? ult.versao : 'chatgpt';
  let prompts = null;
  const abasV = h('div.th-versoes');
  const caixaPrompt = h('textarea.th-prompt', { readOnly: true, rows: 12 });
  const notaV = h('small.dica');
  const bCopiar = h('button.botao.primario', { onclick: () => prompts && copiar(caixaPrompt.value) }, 'Copiar prompt');
  const NOTAS = { chatgpt: 'Cole no ChatGPT (gera imagens com o modelo de imagem dele).', gemini: 'Cole no Gemini e peça a imagem (Nano Banana).', midjourney: 'Uma linha com parâmetros --ar e --no. Cole depois de /imagine.', ingles: 'Para Leonardo, Ideogram, Flux, Stable Diffusion, Pollinations e afins.' };
  function pintarVersao() {
    abasV.replaceChildren(...VERSOES.map(([v, n]) => h(`button${versao === v ? '.on' : ''}`, { onclick: () => { versao = v; salvarUlt(); pintarVersao(); } }, n)));
    caixaPrompt.value = prompts ? prompts[versao] : '';
    notaV.textContent = NOTAS[versao];
  }
  const erroPrompt = h('p.erro.th-erro');

  function salvarUlt() { gravarLocal(CHAVE_ULT, { projeto: selProj.value, proporcao, usarCanal: usarCanal.checked, versao }); }
  const corpoPedido = () => ({ formato: f.id, projeto: selProj.value || undefined, tema: tema.value.trim() || undefined, texto: texto.value.trim(), proporcao, usarCanal: usarCanal.checked });

  let relogio = null, pedidoN = 0;
  function remontar() {
    clearTimeout(relogio);
    relogio = setTimeout(async () => {
      salvarUlt();
      const n = ++pedidoN;
      const pal = texto.value.trim() ? texto.value.trim().split(/\s+/).length : 0;
      contaPal.textContent = pal ? `${pal} palavra(s)${pal > 4 ? ' · passe para 4 ou menos' : ''}` : '';
      contaPal.classList.toggle('erro', pal > 4);
      try {
        const r = await api('/thumbnails/prompt', { metodo: 'POST', corpo: corpoPedido() });
        if (n !== pedidoN) return;
        prompts = r; erroPrompt.textContent = '';
        infoTema.textContent = selProj.value && !tema.value.trim() ? `Tema do projeto: "${r.tema}"${r.titulo && r.titulo !== r.tema ? ` · título: "${r.titulo}"` : ''}` : '';
        bCopiar.disabled = false;
      } catch (e) { if (n !== pedidoN) return; prompts = null; erroPrompt.textContent = e.message; bCopiar.disabled = true; }
      pintarVersao();
    }, 220);
  }
  for (const el of [tema, texto]) el.addEventListener('input', remontar);
  for (const el of [selProj, usarCanal]) el.addEventListener('change', () => { remontar(); carregarThumbs(); });

  // ----- Melhorar com IA
  const selLlm = await seletor('llm');
  escolherMaisBarato(selLlm.el);
  const saidaIA = h('div.th-ia');
  const bMelhorar = h('button.botao', { onclick: melhorarIA }, '✦ Melhorar com IA');
  let melhorado = null;
  async function melhorarIA() {
    const v = selLlm.valor();
    if (!v.provedor) return aviso('Conecte um modelo de texto em Conexões.', 'erro');
    bMelhorar.disabled = true;
    try {
      const r = await tarefa('/thumbnails/melhorar', { ...corpoPedido(), ...v, prompt: prompts?.ingles }, null, null, { titulo: 'Melhorando o prompt da thumbnail' });
      melhorado = r; pintarIA();
    } catch (e) { aviso(e.message, 'erro'); }
    bMelhorar.disabled = false;
  }
  function pintarIA() {
    if (!melhorado) { saidaIA.replaceChildren(); return; }
    const bloco = (rotulo, txt) => txt ? h('div.th-bloco-ia', h('div.th-bloco-cab', h('b', rotulo), h('span.esp'), h('button.botao.pequeno', { onclick: () => copiar(txt) }, 'Copiar')), h('p', txt)) : null;
    saidaIA.replaceChildren(
      melhorado.textos?.length ? h('div', h('h4', 'Textos sugeridos para a capa'), h('div.th-textos', melhorado.textos.map((t) => h('button.chip', { title: 'Usar este texto', onclick: () => { texto.value = t; remontar(); aviso(`Texto "${t}" aplicado. Os prompts foram refeitos.`, 'info'); } }, t)))) : null,
      bloco('Prompt melhorado (inglês · Midjourney, Flux, Pollinations…)', melhorado.prompt_en),
      bloco('Prompt melhorado (português · ChatGPT, Gemini)', melhorado.prompt_pt));
  }

  // ----- Gerar aqui
  const selImg = await seletor('imagem');
  const bGerar = h('button.botao.primario', { onclick: gerar }, 'Gerar aqui');
  const galeria = h('div.th-galeria');
  async function carregarThumbs() {
    if (!selProj.value) { galeria.replaceChildren(h('small.dica', 'Escolha um projeto para guardar e ver as thumbnails geradas.')); return; }
    try {
      const l = await api(`/thumbnails/projeto/${selProj.value}`);
      galeria.replaceChildren(...(l.length ? l.slice(0, 8).map((m) => h('a.th-miniatura', { href: m.url, target: '_blank', rel: 'noopener', title: m.nome }, h('img', { src: m.url, alt: m.nome, loading: 'lazy' }))) : [h('small.dica', 'Nenhuma thumbnail gerada neste projeto ainda.')]));
    } catch (e) { galeria.replaceChildren(h('small.erro', e.message)); }
  }
  async function gerar() {
    if (!selProj.value) return aviso('Escolha um projeto: a imagem fica guardada na mídia dele.', 'erro');
    const v = selImg.valor();
    if (!v.provedor) return aviso('Conecte um gerador de imagem em Conexões.', 'erro');
    const prompt = melhorado?.prompt_en || prompts?.ingles;
    if (!prompt) return aviso('Monte o prompt antes (tema ou projeto).', 'erro');
    bGerar.disabled = true;
    try {
      await tarefa('/thumbnails/gerar', { projeto: selProj.value, ...v, prompt, proporcao, formato: f.id }, null, null, { titulo: 'Gerando a thumbnail' });
      aviso('Thumbnail guardada na mídia do projeto.');
      carregarThumbs();
    } catch (e) { aviso(e.message, 'erro'); }
    bGerar.disabled = false;
  }

  const swatches = canal?.paleta ? h('span.th-paleta', (canal.paleta.match(/#[0-9a-f]{3,8}\b/gi) || []).map((c) => h('i', { style: { background: c }, title: c }))) : null;
  const nichos = h('div.th-tags', f.nichos.map((n) => h('span.th-tag', n)));

  tela.replaceChildren(h('div.pagina.th-pagina',
    h('a.th-voltar', { href: '#/thumbnails/esquemas' }, '← Esquemas próprios'),
    h('div.th-detalhe',
      h('aside.th-ficha',
        f.exemplo ? h('div.th-quadro.grande', h('img.th-exemplo', { src: f.exemplo, alt: 'Exemplo: ' + f.nome })) : null,
        f.exemplo ? h('small.dica', `Exemplo gerado pelo ShortsStudio com o tema "${f.exemploPrompt.tema}".`) : null,
        h('div.th-quadro.grande', esquema(f, 'th-esquema')),
        h('h4', 'Recriar no ChatGPT'),
        h('pre.th-prompt-ex', f.exemploPrompt.chatgpt),
        h('div.linha-botoes', h('button.botao.pequeno.primario', { onclick: () => navigator.clipboard.writeText(f.exemploPrompt.chatgpt).then(() => aviso('Prompt copiado. Cole no ChatGPT ou no Gemini.')).catch(() => aviso('Selecione o texto para copiar.', 'info')) }, 'Copiar prompt do exemplo'), h('a.botao.pequeno', { href: 'https://chatgpt.com/', target: '_blank', rel: 'noopener' }, 'Abrir o ChatGPT')),
        h('div.th-titulo-linha', h('h2', f.nome), h(`span.th-selo.th-g-${f.gatilho}`, h('i.th-ponto'), g?.nome)),
        h('p', f.descricao),
        h('h4', 'Por que chama atenção'), h('p.dica', g?.dica),
        h('h4', 'Quando usar'), nichos,
        h('h4', 'Elementos'), h('div.th-tags', f.elementos.map((e) => h('span.th-tag', e))),
        h('h4', 'Composição'), h('p.dica', f.cena.replaceAll('{tema}', 'o tema')),
        h('p.dica.th-aviso-esq', 'O desenho é um esquema da composição, não a imagem final.')),
      h('section.th-trabalho',
        h('div.cartao',
          h('h3', '1 · Do que é a thumbnail'),
          h('label.campo', h('span', 'Projeto'), selProj),
          h('label.campo', h('span', 'Tema'), h('div', tema, infoTema)),
          h('label.campo', h('span', 'Texto na capa'), h('div', texto, contaPal, f.texto === 'central' ? h('small.dica', 'Neste formato o texto faz parte da ideia. Vazio, a ferramenta escolhe 2 a 4 palavras.') : null)),
          h('div.campo', h('span', 'Proporção'), chipsProp),
          h('label.campo', h('span', 'Canal ativo'), h('span.th-canal', usarCanal, canal ? h('span', `Usar estilo e paleta de "${canal.nome}"`) : h('span.dica', 'Nenhum canal ativo (crie um em Canais)'), swatches))),
        h('div.cartao',
          h('div.cartao-titulo', h('h3', '2 · Prompt pronto'), h('span.esp'), bCopiar),
          h('div.abas-pagina.th-abas-v', abasV), caixaPrompt, notaV, erroPrompt),
        h('div.cartao',
          h('div.cartao-titulo', h('h3', '3 · Melhorar com IA'), h('small.dica', 'opcional')),
          h('p.dica', 'Reescreve o prompt mais concreto e sugere 3 textos curtos para a capa. Use o modelo mais barato: é um pedido pequeno.'),
          h('div.th-linha-acao', selLlm.el, bMelhorar), saidaIA),
        h('div.cartao',
          h('div.cartao-titulo', h('h3', '4 · Gerar aqui'), h('small.dica', 'opcional')),
          h('p.dica', 'Gera com o gerador de imagem conectado e guarda como thumb-*.jpg na mídia do projeto escolhido. ', h('b', 'O gerador gratuito (Pollinations) pode pôr marca d\'água'), ' e erra letras: para a capa final, prefira copiar o prompt para o ChatGPT ou Gemini, ou ponha o texto depois num editor.'),
          h('div.th-linha-acao', selImg.el, bGerar), galeria)))));
  pintarVersao();
  remontar();
  carregarThumbs();
}

// Deixa escolhido o modelo de texto mais barato do provedor (haiku, flash-lite, mini…).
function escolherMaisBarato(el) {
  const [prov, modelo] = el.querySelectorAll('select');
  if (!modelo) return;
  const ORDEM = [/haiku/i, /flash-?lite|lite/i, /mini|nano|small/i, /flash/i, /sonnet/i];
  const aplicar = () => {
    const ops = [...modelo.options];
    for (const re of ORDEM) { const o = ops.find((x) => re.test(`${x.value} ${x.textContent}`)); if (o) { modelo.value = o.value; return; } }
  };
  aplicar();
  prov?.addEventListener('change', () => setTimeout(aplicar, 0));
}

// ---------------------------------------------------------------- checklist
function checklist(tela, d) {
  const marcados = new Set(lerLocal('th-check', []));
  const lista = h('ol.th-check');
  const progresso = h('small.dica');
  function pintar() {
    lista.replaceChildren(...d.checklist.map((c, i) => h(`li${marcados.has(i) ? '.feito' : ''}`,
      h('label', h('input', { type: 'checkbox', checked: marcados.has(i), onchange: (e) => { e.target.checked ? marcados.add(i) : marcados.delete(i); gravarLocal('th-check', [...marcados]); pintar(); } }),
        h('span', h('b', c.titulo), h('small', c.texto))))));
    progresso.textContent = `${marcados.size} de ${d.checklist.length} conferidos`;
  }
  tela.replaceChildren(h('div.pagina.estreita.th-pagina', cabecalho('checklist', d),
    h('div.cartao', h('div.cartao-titulo', h('h3', 'Antes de publicar a capa'), h('span.esp'), progresso,
      h('button.botao.pequeno', { onclick: () => { marcados.clear(); gravarLocal('th-check', []); pintar(); } }, 'Limpar')), lista),
    h('p.dica', 'Dica: faça esta checagem com a capa já no tamanho de celular. Os itens marcados ficam salvos só neste navegador.')));
  pintar();
}
