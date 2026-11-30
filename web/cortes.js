// Cortes com IA: vídeo longo (arquivo ou link do SEU vídeo) → vários Shorts com legenda + a versão longa sem pausas.
// Cada resultado é um projeto comum do ShortsStudio: abre no editor e exporta como qualquer outro.
import { api, h, aviso, tarefa, processo, fmtTempo } from './api.js';
import { seletor } from './provedores.js';

let pendente = null; // fonte escolhida na tela Criar, entregue a esta tela

function enviarFonte(arquivo, aoProgresso) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/cortes/fonte?nome=${encodeURIComponent(arquivo.name)}`);
    x.upload.onprogress = (e) => aoProgresso?.(e.loaded / Math.max(1, e.total));
    x.onload = () => { try { const j = JSON.parse(x.responseText); x.status < 300 ? resolve(j) : reject(new Error(j.erro || 'Falha no envio')); } catch { reject(new Error('Falha no envio')); } };
    x.onerror = () => reject(new Error('Falha no envio'));
    x.send(arquivo);
  });
}

/** Chamado pela tela Criar: guarda a escolha e abre a tela de configuração dos cortes. */
export async function iniciarCortes({ arquivo, link, legenda, limpar }) {
  pendente = { arquivo, link, legenda, limpar };
  location.hash = '#/cortes';
}

export async function abrirCortes(tela, loteId) {
  if (loteId) return mostrarLote(tela, loteId);
  const lotes = await api('/cortes').catch(() => []);
  const { MODELOS_LEGENDA } = await import('./editor/modelos.js');
  const escolha = pendente; pendente = null;
  let fonte = null;

  // ----- origem
  const link = h('input', { type: 'text', placeholder: 'Link do seu vídeo (YouTube, Vimeo...)', value: escolha?.link || '' });
  const arq = h('input', { type: 'file', accept: 'video/*', style: { display: 'none' } });
  let arquivo = escolha?.arquivo || null;
  const nomeArq = h('div');
  const pintarArq = () => nomeArq.replaceChildren(...(arquivo ? [h('div.arquivo-escolhido', '🎞 ', h('b', arquivo.name), h('small', ` ${(arquivo.size / 1e6).toFixed(0)} MB`), h('span.esp'), h('button.mini', { onclick: () => { arquivo = null; pintarArq(); } }, '×'))] : []));
  arq.addEventListener('change', () => { if (arq.files[0]) { arquivo = arq.files[0]; link.value = ''; pintarArq(); } });
  pintarArq();

  // ----- opções
  const sLlm = await seletor('llm');
  const quantos = h('select', [3, 5, 8, 10].map((n) => h('option', { value: n, selected: n === 5 }, `${n} Shorts`)));
  const duracao = h('select', [['15-30', '15 a 30 s'], ['30-60', '30 a 60 s'], ['60-90', '60 a 90 s']].map(([v, t]) => h('option', { value: v, selected: v === '30-60' }, t)));
  const legenda = h('select', MODELOS_LEGENDA.map((m) => h('option', { value: m.id, selected: m.id === (escolha?.legenda || 'classico') }, m.nome)));
  const chk = (rot, padrao) => { const c = h('input', { type: 'checkbox', checked: padrao }); return [c, h('label.chave', c, ' ' + rot)]; };
  const [cRosto, lRosto] = chk('Enquadrar no rosto (vídeo horizontal vira 9:16 seguindo quem fala)', true);
  const [cGancho, lGancho] = chk('Gancho na tela nos primeiros segundos', true);
  const [cLimpar, lLimpar] = chk('Tirar pausas e silêncios', escolha?.limpar ?? true);
  const [cLongo, lLongo] = chk('Gerar também a versão longa editada (para o YouTube)', true);

  const bGerar = h('button.botao.primario.grande', '✦ Gerar cortes');
  bGerar.addEventListener('click', async () => {
    bGerar.disabled = true;
    const geral = processo('Cortes com IA', { etapas: ['Vídeo', 'Transcrição', 'Trechos', 'Enquadrar', 'Montar'] });
    try {
      geral.etapa(0, arquivo ? 'Enviando o vídeo' : 'Baixando o vídeo');
      if (arquivo) fonte = await enviarFonte(arquivo, (f) => geral.progresso(f * 0.2, `Enviando ${Math.round(f * 100)}%`));
      else if (link.value.trim()) fonte = await tarefa('/gerar/cortes-link', { url: link.value.trim() }, null, null, { titulo: 'Baixando o vídeo' });
      else throw new Error('Envie o vídeo ou cole o link.');
      geral.etapa(1, 'Ouvindo o vídeo (pode levar alguns minutos)');
      const r = await tarefa('/gerar/cortes', {
        fonte: fonte.fonte, ...sLlm.valor(), quantos: +quantos.value, duracao: duracao.value, legenda: legenda.value,
        gancho: cGancho.checked, rosto: cRosto.checked, limpar: cLimpar.checked, longo: cLongo.checked,
      }, (l) => { if (/trecho|escolh/i.test(l)) geral.etapa(2, l); else if (/rosto|enquadr/i.test(l)) geral.etapa(3, l); else if (/projeto|mont/i.test(l)) geral.etapa(4, l); }, null, { titulo: 'Gerando os cortes' });
      geral.ok(`${r.cortes.length} Shorts prontos para editar.`);
      location.hash = `#/cortes/${r.lote}`;
    } catch (e) { geral.erro(e.message); aviso(e.message, 'erro', 9000); }
    bGerar.disabled = false;
  });

  const campo = (rot, el) => h('label.campo', h('span', rot), el);
  tela.replaceChildren(h('div.pagina',
    h('div.cab-pagina', h('div', h('h1', 'Cortes com IA'), h('p', 'Do vídeo longo para vários Shorts com legenda, e a versão longa sem pausas.'))),
    h('div.colunas',
      h('div',
        h('div.cartao', h('h3', 'Vídeo'), campo('Link', link), h('div.linha-botoes', h('button.botao', { onclick: () => arq.click() }, '⇪ Enviar arquivo'), arq), nomeArq,
          h('p.dica', 'Use só vídeos seus ou que você tem direito de recortar e republicar.')),
        h('div.cartao', h('h3', 'Como cortar'), campo('Quantidade', quantos), campo('Duração', duracao), campo('Legenda', legenda), campo('Modelo de texto', sLlm.el),
          lRosto, h('br'), lGancho, h('br'), lLimpar, h('br'), lLongo,
          h('div.linha-botoes', h('span.esp'), bGerar))),
      h('aside.lateral', h('h3', 'Como funciona'),
        h('ol.passos', h('li', 'A fala é transcrita palavra por palavra neste computador (Whisper).'), h('li', 'O modelo de texto escolhe os trechos com gancho forte e ideia completa, e dá uma nota de 0 a 100.'), h('li', 'Cada trecho vira um projeto 9:16 com legenda, enquadrado no rosto, sem as pausas.'), h('li', 'Você ajusta no editor, exporta e publica.')),
        h('p.dica', 'A nota é uma estimativa do modelo, não garantia de alcance.'))),
    lotes.length ? h('div', h('div.secao-cab', h('h2', 'Cortes anteriores')), h('div', lotes.slice(0, 8).map((l) => h('a.linha-item', { href: `#/cortes/${l.id}` }, h('b', l.nomeFonte || 'Vídeo'), h('small', `${l.cortes?.length || 0} Shorts${l.longo ? ' + longo' : ''} · ${new Date(l.criado).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`))))) : null));
  if (escolha && (escolha.arquivo || escolha.link)) aviso('Confira as opções e clique em "Gerar cortes".', 'info');
}

// ----- resultados de um lote
async function mostrarLote(tela, id) {
  const lote = await api(`/cortes/${id}`);
  const projs = await api('/projetos');
  const porId = Object.fromEntries(projs.map((p) => [p.id, p]));
  const { exportarDados } = await import('./editor/exportar.js');
  const { abrirPublicar } = await import('./publicar.js');
  const exportar = async (pid, botao) => {
    if (botao) botao.disabled = true;
    try {
      const p = await api(`/projetos/${pid}`);
      const r = await exportarDados(p, { titulo: `Exportando: ${p.nome.slice(0, 40)}` });
      aviso(`MP4 pronto: ${(r.bytes / 1e6).toFixed(1)} MB.`);
      return r;
    } finally { if (botao) botao.disabled = false; }
  };
  const cartao = (c, i) => {
    const p = porId[c.projeto];
    if (!p) return h('div.vazio', 'Projeto apagado');
    const bExp = h('button.botao.pequeno', 'Exportar MP4');
    bExp.addEventListener('click', () => exportar(p.id, bExp).catch((e) => aviso(e.message, 'erro')));
    return h('article.projeto',
      h(`a.capa${p.capa ? '.com-imagem' : ''}`, { href: `#/editor/${p.id}`, style: { aspectRatio: '9 / 16', ...(p.capa ? { backgroundImage: `url("${p.capa}")` } : {}) } },
        h('span.selo-status', `#${i + 1}`), c.pontuacao != null ? h('span.selo-pontos', String(c.pontuacao)) : null, h('span.selo-duracao', fmtTempo(p.duracao).replace(/\.\d$/, ''))),
      h('div.sobre', h('b.nome', c.titulo || p.nome), h('small', `${fmtTempo(c.inicio).replace(/\.\d$/, '')} → ${fmtTempo(c.fim).replace(/\.\d$/, '')} do original`), c.motivo ? h('p.motivo', c.motivo) : null),
      h('div.acoes', h('a.botao.pequeno.primario', { href: `#/editor/${p.id}` }, 'Editar'), bExp, h('button.botao.pequeno', { onclick: () => abrirPublicar(p.id) }, 'Publicar')));
  };
  const bTodos = h('button.botao.primario', 'Exportar todos');
  bTodos.addEventListener('click', async () => {
    bTodos.disabled = true;
    const ids = [...lote.cortes.map((c) => c.projeto), ...(lote.longo ? [lote.longo.projeto] : [])].filter((x) => porId[x]);
    const geral = processo('Exportando o lote');
    try { for (const [n, pid] of ids.entries()) { geral.progresso(n / ids.length, `${n + 1} de ${ids.length}`); await exportar(pid); } geral.ok(`${ids.length} MP4 prontos.`); }
    catch (e) { geral.erro(e.message); }
    bTodos.disabled = false;
  });
  const longo = lote.longo && porId[lote.longo.projeto];
  tela.replaceChildren(h('div.pagina',
    h('div.cab-pagina', h('div', h('h1', lote.nomeFonte || 'Cortes'), h('p', `${lote.cortes.length} Shorts${longo ? ' e a versão longa' : ''} · ${new Date(lote.criado).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`)), h('span.esp'), h('a.botao', { href: '#/cortes' }, 'Novo corte'), bTodos),
    h('div.cortes-res', lote.cortes.map(cartao)),
    longo ? h('div', h('div.secao-cab', h('h2', 'Versão longa')), h('div.cartao', h('div.cartao-titulo', h('h3', lote.longo.titulo || longo.nome), h('span.esp'),
      h('a.botao.pequeno.primario', { href: `#/editor/${longo.id}` }, 'Editar'), h('button.botao.pequeno', { onclick: (e) => exportar(longo.id, e.target).catch((er) => aviso(er.message, 'erro')) }, 'Exportar MP4'), h('button.botao.pequeno', { onclick: () => abrirPublicar(longo.id) }, 'Publicar')),
      lote.longo.descricao ? h('p', lote.longo.descricao) : null,
      lote.longo.capitulos?.length ? h('pre.log', lote.longo.capitulos.map((c) => (typeof c === 'string' ? c : `${fmtTempo(c.t).replace(/\.\d$/, '')} ${c.titulo}`)).join('\n')) : null,
      h('small.dica', `${fmtTempo(longo.duracao).replace(/\.\d$/, '')} depois de tirar as pausas.`))) : null));
}
