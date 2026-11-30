// Tela Pesquisa (plano p. 19): tendências e virais viram hipóteses editoriais, sem prometer viralização.
// Fonte automática: YouTube Data API v3 com a chave da conexão "youtube-dados". Nenhum dado fictício:
// métrica ausente fica nula (nunca zero) e cada número guarda a fonte e a data da coleta.
// Dados em data/pesquisa.json (gravação atômica). Exportação: research.json.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS, novoId, lerJson, RESPONDIDO } from './util.mjs';

const ARQ = path.join(PASTA_DADOS, 'pesquisa.json');
const YT = 'https://www.googleapis.com/youtube/v3';
const FONTE_YT = 'YouTube Data API v3';

// ---------------------------------------------------------------- armazenamento
const vazio = () => ({ versao: 1, ultimaBusca: null, concorrentes: [], salvos: [], analises: [], testes: [] });
async function ler() {
  try { return { ...vazio(), ...JSON.parse(await fsp.readFile(ARQ, 'utf8')) }; } catch { return vazio(); }
}
async function gravar(d) {
  await fsp.mkdir(PASTA_DADOS, { recursive: true });
  const tmp = ARQ + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(d, null, 1));
  await fsp.rename(tmp, ARQ);
}
// Mudanças em fila: duas rotas ao mesmo tempo não se atropelam no arquivo.
let fila = Promise.resolve();
function mudar(fn) {
  const r = fila.then(async () => { const d = await ler(); const v = await fn(d); await gravar(d); return v; });
  fila = r.catch(() => {});
  return r;
}

// ---------------------------------------------------------------- funções puras (testadas em data/teste/pesquisa/)
export const num = (x) => (x === '' || x == null || !isFinite(Number(x)) ? null : Number(x));
export const segundosIso = (iso) => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m && iso !== 'P' && iso !== 'PT' ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };

/** Mediana dos valores conhecidos (nulos ficam de fora). Sem valores: null. */
export function mediana(valores) {
  const v = valores.filter((x) => x != null && isFinite(x)).map(Number).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Views por dia desde a publicação (mínimo de 1 dia no divisor, para vídeo de horas não explodir). */
export function viewsPorDia(views, publicadoMs, agora = Date.now()) {
  if (views == null || !publicadoMs) return null;
  const dias = Math.max(1, (agora - publicadoMs) / 864e5);
  return Math.round(views / dias);
}

/** Compara os vídeos dentro do próprio canal: mediana de views e quem passou de `fator` × a mediana. */
export function analisarCanal(videos, fator = 2) {
  const med = mediana(videos.map((v) => v.views));
  const marcados = videos.map((v) => ({ ...v, razao: med && v.views != null ? Math.round((v.views / med) * 10) / 10 : null, acima: !!(med && v.views != null && v.views >= fator * med) }));
  return { mediana: med, comViews: videos.filter((v) => v.views != null).length, acima: marcados.filter((v) => v.acima).length, videos: marcados };
}

/** Aceita @nome, link youtube.com/@nome, link /channel/UC… ou o id UC… */
export function lerCanal(texto) {
  const t = String(texto || '').trim();
  const uc = /(UC[A-Za-z0-9_-]{22})/.exec(t)?.[1];
  if (uc) return { id: uc };
  const arroba = /@([\p{L}\p{N}_.-]+)/u.exec(t)?.[1] || (/^[A-Za-z0-9_.-]{3,30}$/.test(t) ? t : null);
  if (arroba) return { handle: '@' + arroba };
  return null;
}

export function idDoYouTube(texto) {
  const t = String(texto || '').trim();
  const m = /(?:youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(t) || /^([A-Za-z0-9_-]{11})$/.exec(t);
  return m ? m[1] : null;
}
export function redeDe(url) {
  if (idDoYouTube(url) || /youtube\.com|youtu\.be/i.test(url)) return 'youtube';
  if (/tiktok\.com/i.test(url)) return 'tiktok';
  if (/instagram\.com/i.test(url)) return 'instagram';
  if (/facebook\.com|fb\.watch/i.test(url)) return 'facebook';
  if (/kwai/i.test(url)) return 'kwai';
  return 'outra';
}

export function extrairJson(texto) {
  const s = String(texto || '');
  const cerca = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  const bruto = cerca ? cerca[1] : s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1);
  try { return JSON.parse(bruto); } catch { throw new Error('O modelo não devolveu JSON válido. Tente de novo ou troque de modelo.'); }
}

/** Limpa a resposta da IA: evidência só com links que estavam nas referências; campos sempre texto. */
export function normalizarAnalise(j, linksValidos) {
  const ok = new Set(linksValidos);
  const txt = (x, n = 600) => String(x ?? '').trim().slice(0, n);
  const hipoteses = (Array.isArray(j?.hipoteses) ? j.hipoteses : []).slice(0, 8).map((x) => ({
    padrao: txt(x.padrao), evidencia: (Array.isArray(x.evidencia) ? x.evidencia : [x.evidencia]).map((l) => txt(l, 300)).filter((l) => ok.has(l)),
    ressalva: txt(x.ressalva), teste: { a: txt(x.teste?.a), b: txt(x.teste?.b), metrica: txt(x.teste?.metrica, 120) },
  })).filter((x) => x.padrao);
  const ideias = (Array.isArray(j?.ideias) ? j.ideias : []).slice(0, 10).map((x) => ({ tema: txt(x.tema, 200), gancho: txt(x.gancho, 300), formato: txt(x.formato, 120) })).filter((x) => x.tema);
  if (!hipoteses.length && !ideias.length) throw new Error('O modelo respondeu sem hipóteses nem ideias. Tente de novo ou troque de modelo.');
  return { hipoteses, ideias };
}

// ---------------------------------------------------------------- YouTube
async function chaveYT() {
  const { cfgDe } = await import('./gerar.mjs');
  return String((await cfgDe('youtube-dados')).chave || '').trim();
}
// Mesmas mensagens de metricas.mjs para chave e cota.
async function yt(caminho, params, chave) {
  if (!chave) throw new Error('Falta a chave do YouTube. Em Conexões, cole a chave gratuita no cartão "YouTube (números públicos)".');
  const u = new URL(YT + caminho);
  for (const [k, v] of Object.entries({ ...params, key: chave })) if (v != null && v !== '') u.searchParams.set(k, v);
  let r; try { r = await fetch(u, { signal: AbortSignal.timeout(30000) }); } catch { throw new Error('Não consegui falar com o YouTube. Confira a internet.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const motivo = j.error?.errors?.[0]?.reason || '';
    if (/quota/i.test(motivo)) throw new Error('A cota diária gratuita da chave do YouTube acabou. Ela volta à meia-noite do horário do Pacífico.');
    if (r.status === 400 && /key/i.test(j.error?.message || '')) throw new Error('A chave do YouTube não é válida. Confira em Conexões.');
    if (r.status === 403) throw new Error('O YouTube recusou a chave (' + (j.error?.message || motivo || '403') + '). Confira se a "YouTube Data API v3" está ativada no projeto da chave.');
    throw new Error('O YouTube respondeu ' + r.status + ': ' + (j.error?.message || 'sem detalhe'));
  }
  return j;
}

// Converte um item de videos.list no formato da tela. Estatística escondida pelo dono = null.
function itemDeVideo(it, coletado, fonte) {
  const s = it.statistics || {}, sn = it.snippet || {};
  const publicado = sn.publishedAt ? Date.parse(sn.publishedAt) : null;
  const views = num(s.viewCount);
  return {
    ytId: it.id, rede: 'youtube', url: `https://www.youtube.com/watch?v=${it.id}`,
    titulo: sn.title || '', canal: sn.channelTitle || '', canalId: sn.channelId || null, publicado,
    duracao: segundosIso(it.contentDetails?.duration), capa: sn.thumbnails?.medium?.url || sn.thumbnails?.high?.url || `https://i.ytimg.com/vi/${it.id}/mqdefault.jpg`,
    idioma: sn.defaultAudioLanguage || sn.defaultLanguage || null,
    views, likes: num(s.likeCount), comentarios: num(s.commentCount), viewsPorDia: viewsPorDia(views, publicado, coletado),
    coletado, fonte,
  };
}
async function detalhes(ids, chave, coletado, fonte) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await yt('/videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(','), maxResults: 50 }, chave);
    for (const it of j.items || []) out.push(itemDeVideo(it, coletado, fonte));
  }
  // mantém a ordem pedida
  return ids.map((id) => out.find((x) => x.ytId === id)).filter(Boolean);
}

const DURACOES = { curto: 'short', medio: 'medium', longo: 'long', qualquer: 'any' };
async function buscar(b) {
  const q = String(b.q || '').trim();
  if (!q) throw new Error('Escreva a palavra-chave da busca.');
  const dias = [7, 30, 90].includes(Number(b.dias)) ? Number(b.dias) : 30;
  const regiao = /^[A-Z]{2}$/.test(b.regiao || '') ? b.regiao : 'BR';
  const idioma = /^[a-z]{2}$/.test(b.idioma || '') ? b.idioma : 'pt';
  const duracao = DURACOES[b.duracao] ? b.duracao : 'curto';
  const chave = await chaveYT();
  const coletado = Date.now();
  const params = { part: 'id', type: 'video', q, regionCode: regiao, relevanceLanguage: idioma, publishedAfter: new Date(coletado - dias * 864e5).toISOString(), videoDuration: DURACOES[duracao], order: 'viewCount', maxResults: Math.min(50, Math.max(5, Number(b.quantos) || 25)) };
  const s = await yt('/search', params, chave);
  const ids = (s.items || []).map((x) => x.id?.videoId).filter(Boolean);
  const itens = ids.length ? await detalhes(ids, chave, coletado, `${FONTE_YT} · search.list + videos.list`) : [];
  const busca = { id: novoId(8), tipo: 'busca', params: { q, regiao, idioma, dias, duracao }, coletado, fonte: `${FONTE_YT} · search.list (order=viewCount)`, custo: 100 + Math.ceil(ids.length / 50), itens };
  await mudar((d) => { d.ultimaBusca = busca; });
  return busca;
}
async function emAlta(b) {
  const regiao = /^[A-Z]{2}$/.test(b.regiao || '') ? b.regiao : 'BR';
  const chave = await chaveYT();
  const coletado = Date.now();
  const j = await yt('/videos', { part: 'snippet,statistics,contentDetails', chart: 'mostPopular', regionCode: regiao, maxResults: 50 }, chave);
  const itens = (j.items || []).map((it) => itemDeVideo(it, coletado, `${FONTE_YT} · videos.list chart=mostPopular`));
  const busca = { id: novoId(8), tipo: 'emalta', params: { regiao }, coletado, fonte: `${FONTE_YT} · videos.list (chart=mostPopular, ${regiao})`, custo: 1, itens };
  await mudar((d) => { d.ultimaBusca = busca; });
  return busca;
}

// ---------------------------------------------------------------- concorrentes
async function adicionarConcorrente(b) {
  const alvo = lerCanal(b.canal);
  if (!alvo) throw new Error('Informe o canal como @nome, o link do canal ou o id que começa com UC.');
  const chave = await chaveYT();
  const c = await yt('/channels', { part: 'snippet,statistics,contentDetails', ...(alvo.id ? { id: alvo.id } : { forHandle: alvo.handle }) }, chave);
  const it = c.items?.[0];
  if (!it) throw new Error('Não achei esse canal no YouTube. Confira o @nome (copie da página do canal).');
  return mudar((d) => {
    let k = d.concorrentes.find((x) => x.id === it.id);
    if (!k) { k = { id: it.id, adicionado: Date.now(), videos: [], mediana: null }; d.concorrentes.push(k); }
    Object.assign(k, dadosDoCanal(it));
    return k;
  });
}
function dadosDoCanal(it) {
  const s = it.statistics || {};
  return {
    nome: it.snippet?.title || '', handle: it.snippet?.customUrl || null, capa: it.snippet?.thumbnails?.default?.url || null,
    inscritos: s.hiddenSubscriberCount ? null : num(s.subscriberCount), totalVideos: num(s.videoCount), totalViews: num(s.viewCount),
    uploads: it.contentDetails?.relatedPlaylists?.uploads || null, url: `https://www.youtube.com/channel/${it.id}`,
    lidoEm: Date.now(), fonte: `${FONTE_YT} · channels.list`,
  };
}

function atualizarConcorrentes(b) {
  return import('./gerar.mjs').then(({ criarTarefa }) => criarTarefa('Atualizar concorrentes', async ({ log, progresso }) => {
    const chave = await chaveYT();
    if (!chave) throw new Error('Falta a chave do YouTube. Em Conexões, cole a chave gratuita no cartão "YouTube (números públicos)".');
    const quantos = Math.min(50, Math.max(5, Number(b.quantos) || 30));
    const todos = (await ler()).concorrentes;
    const alvos = b.id ? todos.filter((x) => x.id === b.id) : todos;
    if (!alvos.length) throw new Error('Adicione pelo menos um canal concorrente.');
    let custo = 0;
    for (const [i, k] of alvos.entries()) {
      progresso(i / alvos.length, `Canal ${i + 1} de ${alvos.length}: ${k.nome || k.id}`);
      const c = await yt('/channels', { part: 'snippet,statistics,contentDetails', id: k.id }, chave); custo++;
      const it = c.items?.[0];
      if (!it) { log(`Não achei mais o canal "${k.nome}" (removido ou privado).`); continue; }
      const dados = dadosDoCanal(it);
      const lista = await yt('/playlistItems', { part: 'contentDetails', playlistId: dados.uploads, maxResults: quantos }, chave); custo++;
      const ids = (lista.items || []).map((x) => x.contentDetails?.videoId).filter(Boolean);
      const coletado = Date.now();
      const vids = ids.length ? await detalhes(ids, chave, coletado, `${FONTE_YT} · playlistItems.list + videos.list`) : []; custo += Math.ceil(ids.length / 50);
      const a = analisarCanal(vids);
      await mudar((d) => {
        const alvo = d.concorrentes.find((x) => x.id === k.id); if (!alvo) return;
        Object.assign(alvo, dados, { videos: a.videos, mediana: a.mediana, acima: a.acima, coletado });
      });
      log(`${dados.nome}: ${vids.length} vídeo(s), mediana ${a.mediana ?? '—'} views, ${a.acima} acima de 2× a mediana.`);
    }
    progresso(1, 'Pronto');
    log(`Custo aproximado: ${custo} unidade(s) da cota.`);
    return { canais: alvos.length, custo };
  }));
}

// ---------------------------------------------------------------- salvos
const CAMPOS_REF = ['rede', 'url', 'ytId', 'titulo', 'canal', 'canalId', 'publicado', 'duracao', 'capa', 'idioma', 'views', 'likes', 'comentarios', 'viewsPorDia', 'coletado', 'fonte'];
function salvar(b) {
  const url = String(b.url || '').trim();
  if (!/^https?:\/\//i.test(url)) throw new Error('Cole o link completo da referência (começando com https://).');
  const ref = { id: novoId(8), criado: Date.now(), nota: String(b.nota || '').slice(0, 2000), etiquetas: etiquetas(b.etiquetas), origem: ['tendencias', 'emalta', 'concorrentes', 'manual'].includes(b.origem) ? b.origem : 'manual' };
  for (const k of CAMPOS_REF) ref[k] = b[k] ?? null;
  ref.url = url; ref.rede = ref.rede || redeDe(url); ref.ytId = ref.ytId || idDoYouTube(url);
  if (ref.ytId && !ref.capa) ref.capa = `https://i.ytimg.com/vi/${ref.ytId}/mqdefault.jpg`;
  ref.titulo = String(ref.titulo || '').trim().slice(0, 200) || url.slice(0, 80);
  for (const k of ['views', 'likes', 'comentarios', 'duracao', 'viewsPorDia']) ref[k] = num(ref[k]);
  ref.publicado = num(ref.publicado) || (b.publicado ? Date.parse(b.publicado) || null : null);
  // Referência à mão: números que o usuário anotou valem com a data de hoje e a fonte "anotado à mão".
  if (ref.origem === 'manual') {
    const temNumero = ['views', 'likes', 'comentarios'].some((k) => ref[k] != null);
    ref.coletado = temNumero ? Date.now() : null;
    ref.fonte = temNumero ? 'anotado à mão' : null;
    ref.viewsPorDia = viewsPorDia(ref.views, ref.publicado, ref.coletado || Date.now());
  }
  if (b.teste === true) ref.teste = true;
  return mudar((d) => {
    const igual = d.salvos.find((x) => (ref.ytId && x.ytId === ref.ytId) || x.url === ref.url);
    if (igual) throw new Error('Essa referência já está nos Salvos.');
    d.salvos.unshift(ref);
    return ref;
  });
}
const etiquetas = (x) => (Array.isArray(x) ? x : String(x || '').split(',')).map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 12);

// ---------------------------------------------------------------- análise por IA
function pedidoAnalise(refs, perfil) {
  const linha = (r) => [
    `- [${r.rede}] "${r.titulo}" — canal: ${r.canal || '—'}`,
    `  views: ${r.views ?? 'sem dado'} · curtidas: ${r.likes ?? 'sem dado'} · comentários: ${r.comentarios ?? 'sem dado'} · views/dia: ${r.viewsPorDia ?? 'sem dado'}`,
    `  duração: ${r.duracao != null ? r.duracao + ' s' : 'sem dado'} · publicado: ${r.publicado ? new Date(r.publicado).toISOString().slice(0, 10) : 'sem dado'} · coletado: ${r.coletado ? new Date(r.coletado).toISOString().slice(0, 10) : 'sem dado'} (${r.fonte || 'sem fonte'})`,
    r.nota ? `  nota do usuário: ${r.nota.slice(0, 300)}` : null,
    `  link: ${r.url}`,
  ].filter(Boolean).join('\n');
  const porRede = {};
  for (const r of refs) (porRede[r.rede] ||= []).push(r);
  const blocos = Object.entries(porRede).map(([rede, l]) => `Rede ${rede} (${l.length} referência(s)):\n${l.map(linha).join('\n')}`).join('\n\n');
  return {
    sistema: 'Você é um analista editorial de vídeos curtos. Escreve em português do Brasil. Transforma dados públicos em hipóteses testáveis, sem prometer viralização. Responde somente com JSON válido.',
    mensagem: `Abaixo estão referências que o usuário salvou, com números públicos no momento da coleta. Você só tem títulos, números, duração e datas: não viu os vídeos.

Tarefa:
1. Proponha de 2 a 5 hipóteses editoriais (padrões que podem explicar o desempenho). Para cada uma:
   - "padrao": o padrão em uma frase;
   - "evidencia": lista com os LINKS exatos das referências que apoiam o padrão (copie da lista, não invente links);
   - "ressalva": por que a hipótese pode estar errada (amostra pequena, canal grande, data, assunto do momento, só olhamos o título…);
   - "teste": um teste A×B para o canal do usuário, com "a", "b" e "metrica" (ex.: "retenção", "views em 24 h", "curtidas por mil views").
2. Proponha de 3 a 6 ideias ORIGINAIS de Short para o canal do usuário ("tema", "gancho" = primeira frase falada, "formato").

Regras:
- Compare números só dentro da mesma rede e leve em conta o tamanho do canal e a idade do vídeo.
- "sem dado" quer dizer métrica ausente: não trate como zero.
- Não copie nem parafraseie de perto os títulos de terceiros; não reaproveite roteiro, trecho ou personagem deles. As ideias têm que ser novas.
- Não prometa resultado nem use "vai viralizar".

Formato exato:
{"hipoteses":[{"padrao":"...","evidencia":["link"],"ressalva":"...","teste":{"a":"...","b":"...","metrica":"..."}}],"ideias":[{"tema":"...","gancho":"...","formato":"..."}]}

${blocos}${perfil ? '\n\n' + perfil : ''}`,
  };
}

function analisar(b) {
  const ids = Array.isArray(b.ids) ? b.ids : [];
  if (!ids.length) throw new Error('Marque pelo menos uma referência para analisar.');
  if (!b.provedor) throw new Error('Escolha o modelo de texto (em Conexões, se nenhum estiver pronto).');
  return import('./gerar.mjs').then(({ criarTarefa, provedores, cfgDe }) => criarTarefa('Análise da pesquisa', async ({ log, progresso }) => {
    const d = await ler();
    const refs = ids.map((id) => d.salvos.find((x) => x.id === id)).filter(Boolean).slice(0, 40);
    if (!refs.length) throw new Error('As referências marcadas não existem mais. Recarregue a tela.');
    const canais = await import('./canais.mjs');
    const perfil = canais.resumoParaRoteiro(await canais.ativo().catch(() => null));
    if (perfil) log('Usando o perfil do canal ativo.');
    const pedido = pedidoAnalise(refs, perfil);
    progresso(0.2, `Pedindo hipóteses a ${b.provedor}${b.modelo ? ' / ' + b.modelo : ''}`);
    log(`Mandando ${refs.length} referência(s) (só títulos, números, duração e datas).`);
    const P = await provedores();
    const r = await P.llm({ provedor: b.provedor, modelo: b.modelo, ...pedido, json: true, cfg: await cfgDe(b.provedor) });
    progresso(0.9, 'Conferindo a resposta');
    const res = normalizarAnalise(extrairJson(r.texto), refs.map((x) => x.url));
    const analise = { id: novoId(8), quando: Date.now(), provedor: b.provedor, modelo: b.modelo || null, refs: refs.map((x) => x.id), comPerfil: !!perfil, ...res };
    await mudar((dd) => { dd.analises.unshift(analise); dd.analises = dd.analises.slice(0, 30); });
    log(`${res.hipoteses.length} hipótese(s) e ${res.ideias.length} ideia(s).`);
    return analise;
  }));
}

// ---------------------------------------------------------------- testes (hipóteses)
const ESTADOS = ['proposta', 'em teste', 'concluida'];
function limparTeste(b, base = {}) {
  const t = { ...base };
  const txt = (x, n = 1000) => String(x ?? '').trim().slice(0, n);
  if (b.padrao !== undefined) t.padrao = txt(b.padrao);
  if (b.evidencia !== undefined) t.evidencia = (Array.isArray(b.evidencia) ? b.evidencia : String(b.evidencia).split(/\s+/)).map((l) => txt(l, 300)).filter((l) => /^https?:\/\//i.test(l)).slice(0, 20);
  if (b.ressalva !== undefined) t.ressalva = txt(b.ressalva);
  if (b.teste !== undefined) t.teste = { a: txt(b.teste?.a), b: txt(b.teste?.b), metrica: txt(b.teste?.metrica, 120) };
  if (b.estado !== undefined) t.estado = ESTADOS.includes(b.estado) ? b.estado : 'proposta';
  if (b.resultado !== undefined) t.resultado = txt(b.resultado, 3000);
  return t;
}

// ---------------------------------------------------------------- usar ideia
async function usarIdeia(b) {
  const i = b.ideia || {};
  const tema = String(i.tema || '').trim();
  if (!tema) throw new Error('A ideia está sem tema.');
  const projetos = await import('./projetos.mjs');
  const textoTema = [tema, i.gancho && `Gancho sugerido: ${String(i.gancho).trim()}`, i.formato && `Formato: ${String(i.formato).trim()}`, i.teste && `Teste A×B: ${i.teste}`].filter(Boolean).join('\n');
  const p = await projetos.criar(tema.slice(0, 70), 'short');
  p.roteiro = { tema: textoTema, links: '', texto: '' };
  p.nomeado = true;
  p.origem = { tipo: 'pesquisa', ideia: { tema, gancho: i.gancho || '', formato: i.formato || '', de: i.de || null } };
  await projetos.salvar(p.id, p);
  return { id: p.id };
}

// ---------------------------------------------------------------- exportar (research.json)
async function exportar(res) {
  const d = await ler();
  const doc = {
    tipo: 'research', versao: 1, gerado: new Date().toISOString(),
    aviso: 'Dados públicos no momento da coleta. Métrica ausente = null (não zero). Hipóteses são para testar, não promessa de resultado.',
    referencias: d.salvos.map((r) => ({ ...r, publicado: r.publicado ? new Date(r.publicado).toISOString() : null, coletado: r.coletado ? new Date(r.coletado).toISOString() : null, criado: new Date(r.criado).toISOString() })),
    concorrentes: d.concorrentes.map((k) => ({ id: k.id, nome: k.nome, url: k.url, inscritos: k.inscritos ?? null, mediana: k.mediana ?? null, acima: (k.videos || []).filter((v) => v.acima).map((v) => ({ url: v.url, titulo: v.titulo, views: v.views, razao: v.razao })), coletado: k.coletado ? new Date(k.coletado).toISOString() : null, fonte: k.fonte || null })),
    hipoteses: d.testes.map((t) => ({ ...t, criado: new Date(t.criado).toISOString(), alterado: new Date(t.alterado).toISOString() })),
    analises: d.analises.map((a) => ({ ...a, quando: new Date(a.quando).toISOString() })),
  };
  const corpo = Buffer.from(JSON.stringify(doc, null, 2));
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': corpo.length, 'content-disposition': 'attachment; filename="research.json"', 'cache-control': 'no-store' });
  res.end(corpo);
  return RESPONDIDO;
}

// ---------------------------------------------------------------- rotas /api/pesquisa/...
export async function api(p, M, q, req, res) {
  const [, a, id] = p;
  if (!a && M === 'GET') {
    const d = await ler();
    return { ...d, temChave: !!(await chaveYT().catch(() => '')) };
  }
  if (a === 'buscar' && M === 'POST') return buscar(await lerJson(req));
  if (a === 'emalta' && M === 'POST') return emAlta(await lerJson(req));
  if (a === 'exportar' && M === 'GET') return exportar(res);
  if (a === 'usar' && M === 'POST') return usarIdeia(await lerJson(req));
  if (a === 'analisar' && M === 'POST') return analisar(await lerJson(req));
  if (a === 'analises' && id && M === 'DELETE') return mudar((d) => { d.analises = d.analises.filter((x) => x.id !== id); return { ok: true }; });

  if (a === 'concorrentes') {
    if (!id && M === 'POST') return adicionarConcorrente(await lerJson(req));
    if (id === 'atualizar' && M === 'POST') return atualizarConcorrentes(await lerJson(req));
    if (id && M === 'DELETE') return mudar((d) => { d.concorrentes = d.concorrentes.filter((x) => x.id !== id); return { ok: true }; });
  }
  if (a === 'salvos') {
    if (!id && M === 'POST') return salvar(await lerJson(req));
    if (id && M === 'PUT') {
      const corpo = await lerJson(req);
      return mudar((d) => {
        const r = d.salvos.find((x) => x.id === id); if (!r) throw new Error('Referência não encontrada. Recarregue a tela.');
        if (corpo.nota !== undefined) r.nota = String(corpo.nota).slice(0, 2000);
        if (corpo.etiquetas !== undefined) r.etiquetas = etiquetas(corpo.etiquetas);
        return r;
      });
    }
    if (id && M === 'DELETE') return mudar((d) => { d.salvos = d.salvos.filter((x) => x.id !== id); return { ok: true }; });
  }
  if (a === 'testes') {
    if (!id && M === 'POST') {
      const corpo = await lerJson(req);
      const t = limparTeste({ estado: 'proposta', resultado: '', evidencia: [], ressalva: '', teste: {}, ...corpo }, { id: novoId(8), criado: Date.now(), alterado: Date.now(), origem: corpo.analise ? 'ia' : 'manual', analise: corpo.analise || null });
      if (!t.padrao) throw new Error('Escreva o padrão (a hipótese) antes de guardar.');
      return mudar((d) => { d.testes.unshift(t); return t; });
    }
    if (id && M === 'PUT') {
      const corpo = await lerJson(req);
      return mudar((d) => {
        const i = d.testes.findIndex((x) => x.id === id); if (i < 0) throw new Error('Teste não encontrado. Recarregue a tela.');
        d.testes[i] = { ...limparTeste(corpo, d.testes[i]), alterado: Date.now() };
        return d.testes[i];
      });
    }
    if (id && M === 'DELETE') return mudar((d) => { d.testes = d.testes.filter((x) => x.id !== id); return { ok: true }; });
  }
  return undefined;
}
