// Versões dos projetos (ideia do v2, agentnativeinc/v2, MIT): cada entrega do agente, exportação ou "salvar versão"
// guarda o projeto inteiro. Os arquivos ficam uma vez só num depósito pela impressão digital (sha256), ligados por
// hardlink quando dá (mesmo disco = sem ocupar espaço a mais). Voltar a uma versão cria uma versão nova.
// Também: lixeira (projeto apagado volta por 30 dias) e comentários marcados no tempo do vídeo, que o agente corrige.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { PASTA_DADOS, novoId, rodar, lerJson, lerCorpo } from './util.mjs';
import * as projetos from './projetos.mjs';

export const PASTA_VERSOES = path.join(PASTA_DADOS, 'versoes');
const OBJ = path.join(PASTA_VERSOES, 'objetos');
const DIAS_LIXEIRA = 30;
const pastaDe = (id) => { projetos.pastaDo(id); return path.join(PASTA_VERSOES, id); }; // pastaDo valida o id
const arqIndice = (id) => path.join(pastaDe(id), 'indice.json');
const arqComent = (id) => path.join(pastaDe(id), 'comentarios.json');
const urlObj = (nome) => (nome ? `/versoes/objetos/${nome}` : null);
const existe = (p) => fsp.access(p).then(() => true, () => false);

async function lerJ(arq, padrao) { try { return JSON.parse(await fsp.readFile(arq, 'utf8')); } catch { return padrao; } }
async function gravarJ(arq, obj) { await fsp.mkdir(path.dirname(arq), { recursive: true }); const tmp = arq + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(obj, null, 1)); await fsp.rename(tmp, arq); }

// Uma operação por projeto de cada vez (salvar e voltar ao mesmo tempo bagunçariam o índice).
const filas = new Map();
function naFila(id, fn) {
  const ant = filas.get(id) || Promise.resolve();
  const p = ant.catch(() => {}).then(fn);
  filas.set(id, p.finally(() => { if (filas.get(id) === p) filas.delete(id); }));
  return p;
}

// ---------------------------------------------------------------- depósito por impressão digital
let cacheHash = null; const ARQ_CACHE = path.join(PASTA_VERSOES, 'cache-hash.json');
let gravarCacheT = null;
async function hashDe(arq) {
  const st = await fsp.stat(arq);
  cacheHash ??= await lerJ(ARQ_CACHE, {});
  const c = cacheHash[arq];
  if (c && c.t === st.size && c.m === Math.floor(st.mtimeMs)) return c.h;
  const h = await new Promise((ok, erro) => { const x = crypto.createHash('sha256'); fs.createReadStream(arq).on('data', (d) => x.update(d)).on('end', () => ok(x.digest('hex'))).on('error', erro); });
  cacheHash[arq] = { t: st.size, m: Math.floor(st.mtimeMs), h };
  clearTimeout(gravarCacheT); gravarCacheT = setTimeout(() => gravarJ(ARQ_CACHE, cacheHash).catch(() => {}), 2000);
  return h;
}
/** Guarda o arquivo no depósito (uma vez só) e devolve o nome dele lá: <sha256><ext>. */
async function guardar(arq) {
  const nome = (await hashDe(arq)) + (path.extname(arq).toLowerCase() || '.bin');
  const dest = path.join(OBJ, nome);
  if (!(await existe(dest))) {
    await fsp.mkdir(OBJ, { recursive: true });
    const tmp = dest + '.' + novoId(4) + '.tmp';
    try { await fsp.link(arq, tmp); } catch { await fsp.copyFile(arq, tmp); }
    await fsp.rename(tmp, dest).catch(async () => { await fsp.rm(tmp, { force: true }); });
  }
  return nome;
}
async function guardarTexto(texto, ext) {
  const nome = crypto.createHash('sha256').update(texto).digest('hex') + ext;
  const dest = path.join(OBJ, nome);
  if (!(await existe(dest))) { await fsp.mkdir(OBJ, { recursive: true }); await fsp.writeFile(dest, texto); }
  return nome;
}
/** Coloca um objeto do depósito no lugar (hardlink ou cópia), conferindo a impressão digital. */
async function trazer(nome, destino) {
  const de = path.join(OBJ, nome);
  if (!(await existe(de))) throw new Error('Arquivo da versão sumiu do depósito: ' + nome);
  if (await existe(destino)) { if ((await hashDe(destino)) + path.extname(nome) === nome) return; await fsp.rm(destino, { force: true }); }
  await fsp.mkdir(path.dirname(destino), { recursive: true });
  try { await fsp.link(de, destino); } catch { await fsp.copyFile(de, destino); }
}

async function sondarVideo(arq) {
  const r = await rodar('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', arq]).catch(() => null);
  try { const j = JSON.parse(r.saida); return { duracao: Number(j.format?.duration) || 0, largura: j.streams?.[0]?.width || 0, altura: j.streams?.[0]?.height || 0 }; } catch { return { duracao: 0 }; }
}
async function miniatura(video, duracao) {
  const tmp = path.join(PASTA_VERSOES, 'tmp-' + novoId(6) + '.jpg');
  await fsp.mkdir(PASTA_VERSOES, { recursive: true });
  const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.max(0, (duracao || 1) * 0.3)), '-i', video, '-frames:v', '1', '-vf', 'scale=270:-2', '-q:v', '5', tmp]).catch(() => null);
  if (r?.codigo !== 0) { await fsp.rm(tmp, { force: true }); return null; }
  try { return await guardar(tmp); } finally { await fsp.rm(tmp, { force: true }); }
}

// ---------------------------------------------------------------- versões
async function indice(id) { return lerJ(arqIndice(id), { projeto: id, versoes: [] }); }

/** Fotografa o projeto agora. `video` = caminho absoluto do vídeo desta versão (entrega do agente ou exportação). */
export function salvarVersao(id, { tipo = 'manual', mudanca = '', pedido = '', video = null, pasta = null, estilo = null, extra = {} } = {}) {
  return naFila(id, () => salvarAgora(id, { tipo, mudanca, pedido, video, pasta, estilo, extra }));
}
async function salvarAgora(id, { tipo, mudanca, pedido, video, pasta, estilo, extra }) {
  const p = await projetos.ler(id);
  const base = projetos.pastaDo(id);
  const arquivos = {};
  for (const m of p.midia || []) {
    if (!m.arquivo || arquivos[m.arquivo]) continue;
    try { arquivos[m.arquivo] = await guardar(projetos.caminhoMidia(id, m.arquivo)); } catch { /* arquivo ausente */ }
  }
  try { arquivos._capa = await guardar(path.join(base, 'midia', '_capa.jpg')); } catch { /* sem capa */ }
  let vid = null;
  if (video) {
    const info = await sondarVideo(video);
    vid = { obj: await guardar(video), ...info, mini: await miniatura(video, info.duracao) };
  }
  const ind = await indice(id);
  const n = (ind.versoes.at(-1)?.n || 0) + 1;
  const v = { n, quando: Date.now(), tipo, mudanca: String(mudanca || '').slice(0, 300), pedido: String(pedido || '').slice(0, 1500),
    nome: p.nome, projeto: await guardarTexto(JSON.stringify(p), '.json'), arquivos, video: vid, pasta, estilo, ...extra };
  // Sem vídeo novo: mostra o último vídeo conhecido para a versão não ficar em branco.
  if (!vid) { const ult = [...ind.versoes].reverse().find((x) => x.video); if (ult) v.videoHerdado = ult.n; }
  ind.versoes.push(v); ind.nome = p.nome; delete ind.apagado;
  await gravarJ(arqIndice(id), ind);
  return v;
}

const publico = (v, ind) => {
  const vid = v.video || ind.versoes.find((x) => x.n === v.videoHerdado)?.video || null;
  return { n: v.n, quando: v.quando, tipo: v.tipo, mudanca: v.mudanca, pedido: v.pedido, estilo: v.estilo, corrigivel: !!v.pasta, herdado: !v.video && !!vid,
    video: vid ? { url: urlObj(vid.obj), mini: urlObj(vid.mini), duracao: vid.duracao, largura: vid.largura, altura: vid.altura } : null,
    resolve: v.resolve || null };
};

/** Projeto que já existia antes das versões: cada vídeo que o agente entregou vira uma versão inicial. */
function importarAntigos(id) {
  return naFila(id, async () => {
    if ((await indice(id)).versoes.length) return;
    let p; try { p = await projetos.ler(id); } catch { return; }
    const entregas = (p.midia || []).filter((m) => m.origem === 'agente' && m.arquivo && m.tipo === 'video');
    for (const m of entregas) {
      const arq = projetos.caminhoMidia(id, m.arquivo);
      if (!(await existe(arq))) continue;
      const pasta = m.pasta && (await existe(m.pasta)) ? path.basename(m.pasta) : null;
      const v = await salvarAgora(id, { tipo: 'agente', mudanca: m.nome || 'Cenas por código', video: arq, pasta, estilo: pasta ? pasta.replace(/-[a-z0-9]{4}$/, '') : null, extra: {} });
      v.quando = (await fsp.stat(arq)).mtimeMs; // a data real da entrega
      const ind = await indice(id); Object.assign(ind.versoes.at(-1), { quando: v.quando, importada: true }); await gravarJ(arqIndice(id), ind);
    }
    if (!entregas.length) await salvarAgora(id, { tipo: 'manual', mudanca: 'Primeira versão (como o projeto estava)', extra: { importada: true } });
  });
}

export async function listar(id) {
  if (!(await indice(id)).versoes.length && (await existe(path.join(projetos.pastaDo(id), 'projeto.json')))) await importarAntigos(id);
  const ind = await indice(id);
  const coments = await lerJ(arqComent(id), []);
  return { nome: ind.nome, versoes: ind.versoes.map((v) => publico(v, ind)).reverse(), comentarios: coments.map((c) => ({ ...c, desenho: c.desenho ? `/versoes/${id}/desenhos/${c.desenho}` : null })) };
}

/** Volta o projeto para a versão n. O estado atual vira uma versão antes (dá para desfazer), e a volta vira outra. */
export function restaurar(id, n, { semAntes = false, mudanca = null } = {}) {
  return naFila(id, async () => {
    const ind = await indice(id);
    const v = ind.versoes.find((x) => x.n === Number(n));
    if (!v) throw new Error('Versão não encontrada.');
    const base = projetos.pastaDo(id);
    if (!semAntes && (await existe(path.join(base, 'projeto.json')))) {
      const atual = await guardarTexto(JSON.stringify(await projetos.ler(id)), '.json');
      if (atual !== ind.versoes.at(-1)?.projeto) await salvarAgora(id, { tipo: 'antes-de-voltar', mudanca: 'Como estava antes de voltar para a v' + v.n });
    }
    for (const [arq, obj] of Object.entries(v.arquivos || {})) {
      await trazer(obj, arq === '_capa' ? path.join(base, 'midia', '_capa.jpg') : projetos.caminhoMidia(id, arq));
    }
    const p = JSON.parse(await fsp.readFile(path.join(OBJ, v.projeto), 'utf8'));
    await fsp.mkdir(base, { recursive: true });
    await projetos.salvar(id, p);
    const vid = v.video || ind.versoes.find((x) => x.n === v.videoHerdado)?.video;
    const nova = await salvarAgora(id, { tipo: 'restaurado', mudanca: mudanca || `Voltou para a v${v.n}`, pasta: v.pasta, estilo: v.estilo });
    if (vid && !nova.video) { const i2 = await indice(id); Object.assign(i2.versoes.at(-1), { video: vid }); delete i2.versoes.at(-1).videoHerdado; await gravarJ(arqIndice(id), i2); }
    return { ok: true, n: nova.n };
  });
}

// ---------------------------------------------------------------- lixeira
/** Chamado antes de apagar: guarda tudo e marca o projeto como na lixeira. */
export async function antesDeApagar(id) {
  if (!(await existe(path.join(projetos.pastaDo(id), 'projeto.json')))) return;
  await salvarVersao(id, { tipo: 'apagado', mudanca: 'Projeto apagado (foi para a lixeira)' });
  await naFila(id, async () => { const ind = await indice(id); ind.apagado = Date.now(); await gravarJ(arqIndice(id), ind); });
}
export async function lixeira() {
  let pastas = []; try { pastas = await fsp.readdir(PASTA_VERSOES, { withFileTypes: true }); } catch { /* vazia */ }
  const itens = [];
  for (const d of pastas) {
    if (!d.isDirectory() || d.name === 'objetos') continue;
    const ind = await lerJ(path.join(PASTA_VERSOES, d.name, 'indice.json'), null);
    if (!ind?.apagado) continue;
    if (await existe(path.join(projetos.pastaDo(d.name), 'projeto.json'))) continue;
    const ult = ind.versoes.at(-1); const v = ult && publico(ult, ind);
    itens.push({ id: d.name, nome: ind.nome, apagado: ind.apagado, expira: ind.apagado + DIAS_LIXEIRA * 864e5, versoes: ind.versoes.length, mini: v?.video?.mini || (ult?.arquivos?._capa ? urlObj(ult.arquivos._capa) : null) });
  }
  return itens.sort((a, b) => b.apagado - a.apagado);
}
export async function restaurarApagado(id) {
  const ind = await indice(id);
  if (!ind.apagado) throw new Error('Esse projeto não está na lixeira.');
  if (await existe(path.join(projetos.pastaDo(id), 'projeto.json'))) throw new Error('Esse projeto já existe.');
  await fsp.mkdir(path.join(projetos.pastaDo(id), 'midia'), { recursive: true });
  const r = await restaurar(id, ind.versoes.at(-1).n, { semAntes: true, mudanca: 'Recuperado da lixeira' });
  return { ...r, aviso: 'O projeto voltou com o roteiro, a mídia e os vídeos. As pastas de trabalho do agente não voltam: para corrigir com comentários, gere as cenas de novo.' };
}
export async function apagarDeVez(id) {
  const ind = await indice(id);
  if (!ind.apagado) throw new Error('Só dá para apagar de vez o que está na lixeira.');
  await fsp.rm(pastaDe(id), { recursive: true, force: true });
  await limparDeposito();
  return { ok: true };
}
/** Tira da lixeira o que passou de 30 dias e apaga do depósito o que nenhuma versão usa mais. */
export async function limpar() {
  let tirou = false;
  for (const it of await lixeira().catch(() => [])) if (it.expira < Date.now()) { await fsp.rm(pastaDe(it.id), { recursive: true, force: true }); tirou = true; }
  if (tirou) await limparDeposito();
}
async function limparDeposito() {
  const usados = new Set();
  for (const d of await fsp.readdir(PASTA_VERSOES, { withFileTypes: true }).catch(() => [])) {
    if (!d.isDirectory() || d.name === 'objetos') continue;
    const ind = await lerJ(path.join(PASTA_VERSOES, d.name, 'indice.json'), null);
    for (const v of ind?.versoes || []) { usados.add(v.projeto); Object.values(v.arquivos || {}).forEach((x) => usados.add(x)); if (v.video) { usados.add(v.video.obj); usados.add(v.video.mini); } }
  }
  for (const nome of await fsp.readdir(OBJ).catch(() => [])) if (!usados.has(nome)) await fsp.rm(path.join(OBJ, nome), { force: true });
}
setTimeout(() => limpar().catch(() => {}), 60_000).unref?.();

// ---------------------------------------------------------------- comentários no tempo do vídeo
export async function comentar(id, { versao, t, texto, desenho }) {
  texto = String(texto || '').trim();
  if (!texto && !desenho) throw new Error('Escreva o comentário ou rabisque no quadro.');
  const c = { id: novoId(8), versao: Number(versao), t: Math.max(0, Number(t) || 0), texto: texto.slice(0, 1000), feito: false, criado: Date.now(), desenho: null };
  if (desenho) {
    const m = /^data:image\/png;base64,(.+)$/.exec(String(desenho));
    if (!m) throw new Error('Desenho inválido.');
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > 4 * 1024 * 1024) throw new Error('Desenho grande demais.');
    await fsp.mkdir(path.join(pastaDe(id), 'desenhos'), { recursive: true });
    c.desenho = c.id + '.png';
    await fsp.writeFile(path.join(pastaDe(id), 'desenhos', c.desenho), buf);
  }
  return naFila('c' + id, async () => { const l = await lerJ(arqComent(id), []); l.push(c); await gravarJ(arqComent(id), l); return c; });
}
export function mudarComentario(id, cid, { feito, texto }) {
  return naFila('c' + id, async () => {
    const l = await lerJ(arqComent(id), []); const c = l.find((x) => x.id === cid);
    if (!c) throw new Error('Comentário não encontrado.');
    if (feito != null) c.feito = !!feito;
    if (texto != null) c.texto = String(texto).slice(0, 1000);
    await gravarJ(arqComent(id), l); return c;
  });
}
export function apagarComentario(id, cid) {
  return naFila('c' + id, async () => {
    const l = await lerJ(arqComent(id), []); const c = l.find((x) => x.id === cid);
    if (c?.desenho) await fsp.rm(path.join(pastaDe(id), 'desenhos', c.desenho), { force: true });
    await gravarJ(arqComent(id), l.filter((x) => x.id !== cid)); return { ok: true };
  });
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

/** Manda os comentários abertos de uma versão para o agente que fez aquele vídeo, na mesma conversa. */
export async function corrigir(id, n) {
  const ind = await indice(id);
  const v = ind.versoes.find((x) => x.n === Number(n));
  if (!v) throw new Error('Versão não encontrada.');
  if (!v.pasta) throw new Error('Esta versão não foi feita pelo agente de animação: dá para comentar, mas a correção automática só existe para vídeos do agente.');
  const pasta = path.join(projetos.pastaDo(id), 'agente', v.pasta);
  if (!(await existe(pasta))) throw new Error('A pasta de trabalho do agente desta versão não existe mais.');
  const abertos = (await lerJ(arqComent(id), [])).filter((c) => c.versao === v.n && !c.feito).sort((a, b) => a.t - b.t);
  if (!abertos.length) throw new Error('Não há comentários em aberto nesta versão.');
  const vid = v.video;
  const dirC = path.join(pasta, 'comentarios', 'v' + v.n);
  await fsp.mkdir(dirC, { recursive: true });
  const linhas = [];
  for (const [i, c] of abertos.entries()) {
    const tag = `${String(i + 1).padStart(2, '0')}_${c.t.toFixed(1)}s`;
    let quadro = null;
    if (vid) {
      quadro = path.join(dirC, `quadro_${tag}.jpg`);
      const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-ss', String(c.t), '-i', path.join(OBJ, vid.obj), '-frames:v', '1', '-q:v', '3', quadro]).catch(() => null);
      if (r?.codigo !== 0) quadro = null;
    }
    let des = null;
    if (c.desenho) { des = path.join(dirC, `desenho_${tag}.png`); await fsp.copyFile(path.join(pastaDe(id), 'desenhos', c.desenho), des).catch(() => { des = null; }); }
    linhas.push(`${i + 1}. Em ${fmt(c.t)} (segundo ${c.t.toFixed(1)}): ${c.texto || '(sem texto: veja o desenho)'}` +
      (quadro ? `\n   Quadro desse momento: ${path.relative(pasta, quadro)}` : '') +
      (des ? `\n   Rabisco do usuário por cima do quadro (mesmo tamanho do vídeo, fundo transparente): ${path.relative(pasta, des)}` : ''));
  }
  // O vídeo atual sai do caminho (para a conferência), senão o app acharia que a correção já foi entregue.
  const anterior = path.join(pasta, 'conferencia', `anterior-v${v.n}-${Date.now().toString(36)}.mp4`);
  await fsp.mkdir(path.dirname(anterior), { recursive: true });
  if (await existe(path.join(pasta, 'saida.mp4'))) await fsp.rename(path.join(pasta, 'saida.mp4'), anterior);
  const prompt = `CORREÇÕES PEDIDAS PELO USUÁRIO no vídeo que você entregou (versão v${v.n}, agora em ${path.relative(pasta, anterior)}).
Ele assistiu e deixou estes comentários marcados no tempo:

${linhas.join('\n')}

Faça SÓ estas correções. Mantenha todo o resto exatamente como está (história, narração, tempos, estilo, personagens, cenas que não foram comentadas).
Abra cada quadro (e o rabisco, se tiver) para entender o que ele quer. Depois renderize de novo em primeiro plano, grave como saida.mp4 nesta pasta,
tire quadros nos mesmos segundos comentados e confira que cada ponto foi resolvido. No fim do relatorio.md, acrescente "Correções da v${v.n}" dizendo o que mudou em cada item.`;
  const { corrigirAgente } = await import('./gerar.mjs');
  return corrigirAgente({ id, pasta, prompt, extra: { corrigindo: v.n, comentarios: abertos.map((c) => c.id), pedidoCurto: abertos.map((c) => `${fmt(c.t)} ${c.texto}`).join(' · ').slice(0, 1400) } });
}

/** O agente entregou: vira versão nova; se era correção, marca os comentários como resolvidos. */
export async function aoEntregarAgente(id, { video, pasta, estilo, est }) {
  let pedido = '';
  if (est?.corrigindo) pedido = 'Correções: ' + (est.pedidoCurto || '');
  else { try { pedido = (await fsp.readFile(path.join(pasta, 'PEDIDO.md'), 'utf8')).slice(0, 1500); } catch { /* sem pedido */ } }
  const v = await salvarVersao(id, { tipo: est?.corrigindo ? 'corrigido' : 'agente', mudanca: est?.corrigindo ? `Correção da v${est.corrigindo} (${(est.comentarios || []).length} comentário(s))` : `Cenas por código (${estilo})`,
    pedido, video, pasta: path.basename(pasta), estilo, extra: est?.corrigindo ? { resolve: est.corrigindo } : {} });
  if (est?.corrigindo && est.comentarios?.length) {
    await naFila('c' + id, async () => { const l = await lerJ(arqComent(id), []); for (const c of l) if (est.comentarios.includes(c.id)) { c.feito = true; c.resolvidoNa = v.n; } await gravarJ(arqComent(id), l); });
  }
  if (est?.corrigindo) { // a correção acabou: a próxima entrega desta pasta não é mais correção
    const arq = path.join(pasta, 'estado.json'); const e = await lerJ(arq, null);
    if (e) { delete e.corrigindo; delete e.comentarios; delete e.pedidoCurto; await gravarJ(arq, e).catch(() => {}); }
  }
  return v;
}

// ---------------------------------------------------------------- rotas: /api/versoes/...
export async function api(p, M, q, req) {
  if (p[1] === 'lixeira') {
    if (p.length === 2 && M === 'GET') return lixeira();
    if (p[3] === 'restaurar' && M === 'POST') return restaurarApagado(p[2]);
    if (p.length === 3 && M === 'DELETE') return apagarDeVez(p[2]);
    return undefined;
  }
  const id = p[1]; if (!id) return undefined;
  if (p.length === 2 && M === 'GET') return listar(id);
  if (p[2] === 'salvar' && M === 'POST') { const b = await lerJson(req); return salvarVersao(id, { tipo: 'manual', mudanca: b.mudanca || 'Versão salva à mão' }).then((v) => ({ ok: true, n: v.n })); }
  if (p[2] === 'restaurar' && M === 'POST') { const b = await lerJson(req); return restaurar(id, b.n); }
  if (p[2] === 'corrigir' && M === 'POST') { const b = await lerJson(req); return corrigir(id, b.n); }
  if (p[2] === 'comentarios') {
    if (p.length === 3 && M === 'POST') return comentar(id, JSON.parse((await lerCorpo(req, 8 * 1024 * 1024)).toString('utf8')));
    if (p.length === 4 && M === 'PATCH') return mudarComentario(id, p[3], await lerJson(req));
    if (p.length === 4 && M === 'DELETE') return apagarComentario(id, p[3]);
  }
  return undefined;
}
