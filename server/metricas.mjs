// Métricas dos vídeos publicados: lista de vídeos, histórico de medições e leitura do YouTube.
// Fonte automática: YouTube Data API v3 com chave simples (números públicos: views, curtidas, comentários).
// Retenção e tempo médio não vêm por chave: o usuário copia do YouTube Studio e anota aqui.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS, novoId } from './util.mjs';

const ARQ = path.join(PASTA_DADOS, 'metricas.json');
const YT = 'https://www.googleapis.com/youtube/v3';

async function ler() { try { return JSON.parse(await fsp.readFile(ARQ, 'utf8')); } catch { return { videos: [], canais: [] }; } }
async function gravar(d) { await fsp.mkdir(PASTA_DADOS, { recursive: true }); const tmp = ARQ + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(d, null, 1)); await fsp.rename(tmp, ARQ); }

// Aceita link do YouTube (shorts, watch, youtu.be) ou o id puro.
export function idDoYouTube(texto) {
  const t = String(texto || '').trim();
  const m = /(?:youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(t) || /^([A-Za-z0-9_-]{11})$/.exec(t);
  return m ? m[1] : null;
}
function plataformaDe(url) {
  if (idDoYouTube(url)) return 'youtube';
  if (/tiktok\.com/i.test(url)) return 'tiktok';
  if (/instagram\.com/i.test(url)) return 'instagram';
  if (/facebook\.com|fb\.watch/i.test(url)) return 'facebook';
  return 'outro';
}
const segundosIso = (iso) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

async function yt(caminho, params, chave) {
  if (!chave) throw new Error('Falta a chave do YouTube. Em Conexões, cole a chave gratuita no cartão "YouTube (números públicos)".');
  const u = new URL(YT + caminho); for (const [k, v] of Object.entries({ ...params, key: chave })) u.searchParams.set(k, v);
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

export async function testarChave(chave) {
  const j = await yt('/videos', { part: 'id', id: 'dQw4w9WgXcQ' }, chave);
  return { ok: true, detalhe: `Chave aceita pelo YouTube (${j.items?.length ? 'consulta de teste respondeu' : 'sem itens, mas autenticou'}).` };
}

function medida(v) { return { quando: Date.now(), views: v.views ?? null, likes: v.likes ?? null, comentarios: v.comentarios ?? null, retencao: v.retencao ?? null, tempoMedio: v.tempoMedio ?? null, origem: v.origem || 'manual' }; }

export async function listar() {
  const d = await ler();
  return { videos: d.videos.sort((a, b) => (b.publicado || b.criado || 0) - (a.publicado || a.criado || 0)), canais: d.canais || [] };
}

export async function adicionar({ url, titulo, projeto }) {
  const d = await ler();
  const link = String(url || '').trim();
  if (!link) throw new Error('Cole o link do vídeo publicado.');
  const ytId = idDoYouTube(link);
  if (d.videos.some((v) => (ytId && v.ytId === ytId) || v.url === link)) throw new Error('Esse vídeo já está na lista.');
  const v = { id: novoId(8), plataforma: plataformaDe(link), url: ytId ? `https://www.youtube.com/shorts/${ytId}` : link, ytId, titulo: String(titulo || '').trim() || (ytId ? 'Vídeo do YouTube' : link.slice(0, 60)), projeto: projeto || null, criado: Date.now(), publicado: null, duracao: null, capa: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null, medidas: [] };
  d.videos.push(v); await gravar(d);
  return v;
}

export async function anotar(id, valores) {
  const d = await ler(); const v = d.videos.find((x) => x.id === id);
  if (!v) throw new Error('Vídeo não encontrado.');
  const num = (x) => (x === '' || x == null || !isFinite(Number(x)) ? null : Number(x));
  const ult = v.medidas.at(-1) || {};
  // Anotação manual: o que ficou em branco repete o último valor conhecido.
  v.medidas.push(medida({ views: num(valores.views) ?? ult.views, likes: num(valores.likes) ?? ult.likes, comentarios: num(valores.comentarios) ?? ult.comentarios, retencao: num(valores.retencao) ?? ult.retencao, tempoMedio: num(valores.tempoMedio) ?? ult.tempoMedio, origem: 'manual' }));
  if (valores.titulo) v.titulo = String(valores.titulo).slice(0, 140);
  await gravar(d); return v;
}

export async function remover(id) { const d = await ler(); d.videos = d.videos.filter((x) => x.id !== id); await gravar(d); return { ok: true }; }

/** Atualiza os vídeos do YouTube da lista (até 50 por chamada à API; cada chamada custa 1 unidade de cota). */
export async function atualizar(chave, log = () => {}, progresso = () => {}) {
  const d = await ler();
  const alvos = d.videos.filter((v) => v.ytId);
  if (!alvos.length) return { atualizados: 0 };
  let feitos = 0;
  for (let i = 0; i < alvos.length; i += 50) {
    const lote = alvos.slice(i, i + 50);
    progresso(i / alvos.length, `Lendo ${Math.min(i + 50, alvos.length)} de ${alvos.length} vídeos`);
    const j = await yt('/videos', { part: 'snippet,statistics,contentDetails', id: lote.map((v) => v.ytId).join(','), maxResults: 50 }, chave);
    for (const it of j.items || []) {
      const v = lote.find((x) => x.ytId === it.id); if (!v) continue;
      const s = it.statistics || {}; const ult = v.medidas.at(-1) || {};
      v.titulo = it.snippet?.title || v.titulo; v.publicado = it.snippet?.publishedAt ? Date.parse(it.snippet.publishedAt) : v.publicado;
      v.duracao = segundosIso(it.contentDetails?.duration) || v.duracao; v.canal = it.snippet?.channelTitle || v.canal;
      v.capa = it.snippet?.thumbnails?.high?.url || it.snippet?.thumbnails?.medium?.url || v.capa;
      // Mantém a retenção anotada à mão: a API pública não a fornece.
      v.medidas.push(medida({ views: s.viewCount != null ? Number(s.viewCount) : null, likes: s.likeCount != null ? Number(s.likeCount) : null, comentarios: s.commentCount != null ? Number(s.commentCount) : null, retencao: ult.retencao ?? null, tempoMedio: ult.tempoMedio ?? null, origem: 'youtube' }));
      if (v.medidas.length > 400) v.medidas.splice(0, v.medidas.length - 400);
      feitos++;
    }
    const sumidos = lote.filter((v) => !(j.items || []).some((it) => it.id === v.ytId));
    for (const v of sumidos) log(`Não achei "${v.titulo}" no YouTube (privado, removido ou link errado).`);
  }
  await gravar(d); log(`${feitos} vídeo(s) atualizado(s).`);
  return { atualizados: feitos };
}

/** Importa os últimos vídeos de um canal (por @nome, link do canal ou id UC...). */
export async function importarCanal({ canal, quantos = 25 }, chave, log = () => {}, progresso = () => {}) {
  const t = String(canal || '').trim();
  const arroba = /@([A-Za-z0-9_.-]+)/.exec(t)?.[1];
  const uc = /(UC[A-Za-z0-9_-]{22})/.exec(t)?.[1];
  if (!arroba && !uc) throw new Error('Informe o canal como @nome, o link do canal ou o id que começa com UC.');
  progresso(0.1, 'Achando o canal');
  const c = await yt('/channels', { part: 'snippet,statistics,contentDetails', ...(uc ? { id: uc } : { forHandle: '@' + arroba }) }, chave);
  const item = c.items?.[0];
  if (!item) throw new Error('Não achei esse canal no YouTube.');
  const lista = item.contentDetails?.relatedPlaylists?.uploads;
  progresso(0.4, 'Listando os vídeos');
  const p = await yt('/playlistItems', { part: 'contentDetails', playlistId: lista, maxResults: Math.min(50, Math.max(1, Number(quantos) || 25)) }, chave);
  const d = await ler(); let novos = 0;
  for (const it of p.items || []) {
    const id = it.contentDetails?.videoId; if (!id || d.videos.some((v) => v.ytId === id)) continue;
    d.videos.push({ id: novoId(8), plataforma: 'youtube', url: `https://www.youtube.com/shorts/${id}`, ytId: id, titulo: 'Vídeo do YouTube', projeto: null, criado: Date.now(), publicado: null, duracao: null, capa: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, medidas: [] });
    novos++;
  }
  d.canais = (d.canais || []).filter((x) => x.id !== item.id);
  d.canais.push({ id: item.id, nome: item.snippet?.title, inscritos: Number(item.statistics?.subscriberCount ?? 0), videos: Number(item.statistics?.videoCount ?? 0), views: Number(item.statistics?.viewCount ?? 0), quando: Date.now() });
  await gravar(d);
  log(`Canal "${item.snippet?.title}": ${novos} vídeo(s) novo(s) na lista.`);
  progresso(0.6, 'Lendo os números');
  await atualizar(chave, log, (f, e) => progresso(0.6 + 0.4 * f, e));
  return { novos, canal: item.snippet?.title };
}

/** Junta números vindos de fora (ex.: Postiz). Métrica ausente fica nula, nunca zero. */
export async function importarExternos(lista, origem) {
  const d = await ler(); let novos = 0, medidos = 0;
  for (const x of lista) {
    if (!x.url) continue;
    const ytId = idDoYouTube(x.url);
    let v = d.videos.find((y) => (ytId && y.ytId === ytId) || y.url === x.url || (x.postId && y.postId === x.postId));
    if (!v) { v = { id: novoId(8), plataforma: x.rede || plataformaDe(x.url), url: x.url, ytId, postId: x.postId || null, titulo: x.titulo || 'Publicação', projeto: null, criado: Date.now(), publicado: x.publicado || null, duracao: null, capa: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null, medidas: [] }; d.videos.push(v); novos++; }
    if ([x.views, x.likes, x.comentarios].some((n) => n != null)) { const u = v.medidas.at(-1) || {}; v.medidas.push(medida({ views: x.views, likes: x.likes, comentarios: x.comentarios, retencao: u.retencao ?? null, tempoMedio: u.tempoMedio ?? null, origem })); medidos++; }
  }
  await gravar(d);
  return { novos, medidos };
}
