// Utilidades compartilhadas pelos provedores: caminhos, HTTP, ffmpeg/ffprobe e processos.
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLAUDE_EXE, PY_STUDIO, PY_VOZ } from '../util.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(AQUI, '..', '..');                 // F:\pure\ShortsStudio
export const PASTA_PY = path.join(RAIZ, 'server', 'py');

// Caminhos padrão desta máquina; cada um pode ser trocado por variável de ambiente ou pelo cfg.
export const PADRAO = {
  claude: CLAUDE_EXE,
  pyKokoro: PY_VOZ,
  hfHome: process.env.SHORTS_HF_HOME || (process.platform === 'win32' ? 'F:\\pure\\ShortsAnimados\\tts\\.hf' : path.join(RAIZ, 'py', '.hf')),
  pyStudio: PY_STUDIO,
  piperVozes: process.env.SHORTS_PIPER || path.join(RAIZ, 'py', 'piper'),
  ffmpeg: process.env.SHORTS_FFMPEG || 'ffmpeg',
  ffprobe: process.env.SHORTS_FFPROBE || 'ffprobe',
};

export const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export async function existe(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

export async function garantirPasta(arquivo) {
  await fs.mkdir(path.dirname(path.resolve(arquivo)), { recursive: true });
}

export async function arquivoTemp(sufixo) {
  const dir = path.join(os.tmpdir(), 'shortsstudio');
  await fs.mkdir(dir, { recursive: true });
  return path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 9)}${sufixo}`);
}

export async function apagar(...arquivos) {
  for (const a of arquivos) { try { if (a) await fs.unlink(a); } catch { /* tanto faz */ } }
}

/** Devolve a chave do cfg ou lança um erro que diz o que fazer. */
export function exigir(cfg, campo, nome) {
  const v = String(cfg?.[campo] ?? '').trim();
  if (!v) throw new Error(`${campo === 'chave' ? 'Chave' : `Campo "${campo}"`} do provedor ${nome} ausente. Cole em Conexões.`);
  return v;
}

/** Roda um programa com lista de argumentos (nunca string de shell). */
export function rodar(cmd, args, { entrada, cwd, env, timeout = 120000, onStdout, onStderr } = {}) {
  return new Promise((resolve, reject) => {
    let filho;
    try {
      filho = spawn(cmd, args, { cwd, env: env || process.env, windowsHide: true });
    } catch (e) { reject(new Error(`Não consegui iniciar "${cmd}": ${e.message}`)); return; }
    const out = []; const err = [];
    let estourou = false;
    const t = timeout ? setTimeout(() => { estourou = true; matar(filho); }, timeout) : null;
    filho.stdout.on('data', (d) => { out.push(d); onStdout?.(d); });
    filho.stderr.on('data', (d) => { err.push(d); onStderr?.(d); });
    filho.on('error', (e) => {
      clearTimeout(t);
      reject(new Error(e.code === 'ENOENT' ? `Programa não encontrado: ${cmd}` : `Falha ao rodar ${cmd}: ${e.message}`));
    });
    filho.on('close', (codigo) => {
      clearTimeout(t);
      const stdout = Buffer.concat(out); const stderr = Buffer.concat(err).toString('utf8');
      if (estourou) reject(new Error(`Tempo esgotado (${Math.round(timeout / 1000)}s) rodando ${path.basename(cmd)}.`));
      else resolve({ codigo, stdout, texto: stdout.toString('utf8'), stderr });
    });
    filho.stdin.on('error', () => {});
    if (entrada != null) filho.stdin.write(entrada);
    filho.stdin.end();
  });
}

/** Mata o processo e os filhos dele (no Windows o kill simples deixa netos vivos). */
export function matar(filho) {
  if (!filho || filho.exitCode != null) return;
  if (process.platform === 'win32' && filho.pid) {
    try { spawn('taskkill', ['/PID', String(filho.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); return; } catch { /* cai no kill */ }
  }
  try { filho.kill(); } catch { /* já morreu */ }
}

/** Duração em segundos de um áudio/vídeo, pelo ffprobe. */
export async function duracaoDe(arquivo) {
  const r = await rodar(PADRAO.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', arquivo], { timeout: 60000 });
  const d = parseFloat(r.texto.trim());
  if (r.codigo !== 0 || !Number.isFinite(d)) throw new Error(`ffprobe não conseguiu ler ${arquivo}: ${r.stderr.trim().slice(-200)}`);
  return Math.round(d * 1000) / 1000;
}

/** Converte qualquer áudio para WAV PCM 16 bits mono. `taxa` opcional (Hz). */
export async function paraWav(origem, destino, { taxa, extras = [] } = {}) {
  await garantirPasta(destino);
  const args = ['-y', '-loglevel', 'error', ...extras, '-i', origem, '-vn', '-ac', '1'];
  if (taxa) args.push('-ar', String(taxa));
  args.push('-c:a', 'pcm_s16le', destino);
  const r = await rodar(PADRAO.ffmpeg, args, { timeout: 300000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou ao converter o áudio: ${r.stderr.trim().slice(-300)}`);
  return destino;
}

/** Grava bytes de áudio (mp3, wav, etc.) e entrega WAV mono + duração. */
export async function gravarAudioComoWav(bytes, saida, ext = '.bin', opcoesWav) {
  const tmp = await arquivoTemp(ext);
  try {
    await fs.writeFile(tmp, bytes);
    await paraWav(tmp, saida, opcoesWav);
  } finally { await apagar(tmp); }
  return { arquivo: saida, duracao: await duracaoDe(saida) };
}

/** Extrai a mensagem de erro de um corpo JSON de API, qualquer que seja o formato. */
export function mensagemDeErro(corpo) {
  if (!corpo) return '';
  try {
    const j = typeof corpo === 'string' ? JSON.parse(corpo) : corpo;
    const e = j.error ?? j.detail ?? j.message ?? j.errors ?? j;
    if (typeof e === 'string') return e;
    return e.message || e.msg || e.status || JSON.stringify(e).slice(0, 400);
  } catch {
    const t = String(corpo);
    // Corpo binário (uma imagem no lugar do erro, por exemplo) não ajuda ninguém: não vai para a mensagem.
    if (/[\u0000-\u0008\u000e-\u001f\ufffd]/.test(t.slice(0, 2000))) return '';
    return t.slice(0, 400);
  }
}

/** Erro HTTP com explicação em português. `nome` = nome do provedor. */
export function erroHttp(nome, status, corpo, dica) {
  const msg = mensagemDeErro(corpo);
  let oQueFazer = dica || '';
  if (!oQueFazer) {
    if (status === 401 || status === 403) oQueFazer = 'Chave recusada. Confira a chave em Conexões.';
    else if (status === 402) oQueFazer = 'Sem saldo/créditos ou recurso fora do seu plano.';
    else if (status === 404) oQueFazer = 'Modelo ou endereço não encontrado. Confira o modelo escolhido.';
    else if (status === 429) oQueFazer = 'Limite de uso atingido. Espere um pouco e tente de novo.';
    else if (status >= 500) oQueFazer = 'O serviço está com problema. Tente de novo em instantes.';
  }
  const e = new Error(`${nome} respondeu ${status}. ${oQueFazer}${msg ? ` Detalhe: ${msg}` : ''}`.trim());
  e.status = status;
  return e;
}

/** fetch com tempo limite e erro de rede em português. */
export async function buscar(url, { timeout = 120000, nome = 'O serviço', ...init } = {}) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') throw new Error(`${nome} não respondeu em ${Math.round(timeout / 1000)}s. Tente de novo.`);
    throw new Error(`Sem conexão com ${nome} (${e.cause?.code || e.message}). Confira a internet${/localhost|127\.0\.0\.1/.test(String(url)) ? ' e se o servidor local está ligado' : ''}.`);
  }
}

/** POST/GET JSON -> objeto. Lança erroHttp quando não for 2xx. */
export async function json(url, { nome, metodo, corpo, cabecalhos = {}, timeout, dica } = {}) {
  const r = await buscar(url, {
    nome, timeout,
    method: metodo || (corpo !== undefined ? 'POST' : 'GET'),
    headers: { ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...cabecalhos },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  });
  const txt = await r.text();
  if (!r.ok) throw erroHttp(nome, r.status, txt, typeof dica === 'function' ? dica(r.status, txt) : dica);
  try { return txt ? JSON.parse(txt) : {}; } catch { throw new Error(`${nome} devolveu uma resposta que não é JSON: ${txt.slice(0, 200)}`); }
}

/** Baixa uma URL http(s) para um arquivo, em fluxo, com limite de tamanho. */
export async function baixarPara(url, saida, { limiteMB = 300, cabecalhos, timeout = 600000, nome = 'O servidor do arquivo' } = {}) {
  let u;
  try { u = new URL(url); } catch { throw new Error('Endereço inválido para baixar.'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Só é possível baixar endereços http ou https.');
  const limite = limiteMB * 1024 * 1024;
  const r = await buscar(u, { nome, timeout, headers: cabecalhos, redirect: 'follow' });
  if (!r.ok) throw erroHttp(nome, r.status, await r.text().catch(() => ''));
  const anunciado = Number(r.headers.get('content-length') || 0);
  if (anunciado > limite) throw new Error(`Arquivo grande demais (${Math.round(anunciado / 1048576)} MB; o limite é ${limiteMB} MB).`);
  await garantirPasta(saida);
  const destino = createWriteStream(saida);
  let total = 0;
  try {
    for await (const pedaco of r.body) {
      total += pedaco.length;
      if (total > limite) throw new Error(`Arquivo passou do limite de ${limiteMB} MB; download interrompido.`);
      if (!destino.write(pedaco)) await new Promise((ok) => destino.once('drain', ok));
    }
    await new Promise((ok, falha) => { destino.once('error', falha); destino.end(ok); });
  } catch (e) {
    destino.destroy();
    await apagar(saida);
    throw e.message.includes('limite') ? e : new Error(`Download interrompido: ${e.message}`);
  }
  if (!total) { await apagar(saida); throw new Error('O download veio vazio.'); }
  return { arquivo: saida, bytes: total, tipo: r.headers.get('content-type') || '' };
}

/** Tira cercas ```json e devolve o JSON puro como texto (validado). */
export function extrairJson(texto) {
  let t = String(texto ?? '').trim();
  const cerca = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (cerca) t = cerca[1].trim();
  const tenta = (s) => { try { JSON.parse(s); return true; } catch { return false; } };
  if (tenta(t)) return t;
  const ini = t.search(/[{[]/);
  const fim = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (ini >= 0 && fim > ini && tenta(t.slice(ini, fim + 1))) return t.slice(ini, fim + 1);
  throw new Error(`O modelo não devolveu JSON válido. Tente de novo ou troque de modelo. Começo da resposta: ${t.slice(0, 160)}`);
}

export const INSTRUCAO_JSON = 'Responda SOMENTE com JSON válido, sem texto antes ou depois e sem cercas de código.';

/** Proporção mais próxima dentre as aceitas (ex.: 1080x1920 -> "9:16"). */
export function proporcao(largura, altura, aceitas = ['1:1', '9:16', '16:9', '3:4', '4:3', '2:3', '3:2']) {
  const alvo = (largura || 1080) / (altura || 1920);
  let melhor = aceitas[0]; let dif = Infinity;
  for (const p of aceitas) {
    const [a, b] = p.split(':').map(Number);
    const d = Math.abs(Math.log(a / b) - Math.log(alvo));
    if (d < dif) { dif = d; melhor = p; }
  }
  return melhor;
}

export function mimeDe(arquivo) {
  const e = path.extname(arquivo).toLowerCase();
  return { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.wav': 'audio/wav' }[e] || 'application/octet-stream';
}

/** Descobre o formato real de uma imagem pelos primeiros bytes. */
export function tipoImagem(bytes) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (bytes.slice(0, 4).toString('latin1') === 'RIFF' && bytes.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

/**
 * Grava a imagem em `saida` no formato que a extensão pede (png/jpg), convertendo com ffmpeg se
 * o serviço mandou outro formato, e redimensionando se `largura`/`altura` forem dados.
 */
export async function gravarImagem(bytes, saida, { largura, altura } = {}) {
  const real = tipoImagem(bytes);
  if (!real) throw new Error('O serviço não devolveu uma imagem válida.');
  await garantirPasta(saida);
  let pedido = path.extname(saida).toLowerCase().replace('.', '').replace('jpeg', 'jpg');
  if (!pedido) pedido = real;
  if (pedido === real && !largura) { await fs.writeFile(saida, bytes); return { arquivo: saida }; }
  const tmp = await arquivoTemp(`.${real}`);
  try {
    await fs.writeFile(tmp, bytes);
    const args = ['-y', '-loglevel', 'error', '-i', tmp];
    if (largura && altura) args.push('-vf', `scale=${largura}:${altura}:force_original_aspect_ratio=increase:flags=lanczos,crop=${largura}:${altura}`);
    args.push('-frames:v', '1', ...(pedido === 'jpg' ? ['-q:v', '2'] : []), saida);
    const r = await rodar(PADRAO.ffmpeg, args, { timeout: 120000 });
    if (r.codigo !== 0) throw new Error(`ffmpeg falhou ao converter a imagem: ${r.stderr.trim().slice(-300)}`);
  } finally { await apagar(tmp); }
  return { arquivo: saida };
}
