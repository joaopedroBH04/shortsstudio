// Utilidades compartilhadas do servidor.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_PROJETOS = path.join(RAIZ, 'projetos');
export const PASTA_DADOS = path.join(RAIZ, 'data');
export const PASTA_WEB = path.join(RAIZ, 'web');

export const novoId = (n = 8) => randomUUID().replace(/-/g, '').slice(0, n);

// Nome de arquivo seguro: sem barras, sem caracteres que o Windows recusa.
export function nomeSeguro(nome) {
  const limpo = String(nome || 'arquivo')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return (limpo || 'arquivo').slice(-80);
}

// Roda um programa e devolve { codigo, saida, erro }. Nunca usa shell.
export function rodar(cmd, args, { cwd, env, entrada, limiteMs = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: env ? { ...process.env, ...env } : process.env, windowsHide: true });
    let saida = '', erro = '', relogio = null;
    if (limiteMs) relogio = setTimeout(() => { p.kill(); reject(new Error(`${path.basename(cmd)} passou do tempo limite`)); }, limiteMs);
    p.stdout.on('data', (d) => { saida += d; });
    p.stderr.on('data', (d) => { erro += d; });
    p.on('error', (e) => { clearTimeout(relogio); reject(e); });
    p.on('close', (codigo) => { clearTimeout(relogio); resolve({ codigo, saida, erro }); });
    if (entrada != null) p.stdin.end(entrada); else p.stdin.end();
  });
}

// Lê duração, tamanho e se há faixa de áudio de um arquivo de mídia.
export async function sondar(arquivo) {
  const r = await rodar('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', arquivo]);
  if (r.codigo !== 0) throw new Error('Não consegui ler o arquivo de mídia: ' + r.erro.trim().split('\n').pop());
  const j = JSON.parse(r.saida);
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  // Imagem parada: pela extensão (o ffprobe trata png/jpg como "vídeo" de um quadro).
  const ehImagem = !!v && /\.(png|jpe?g|webp|bmp|avif)$/i.test(arquivo);
  let rot = 0;
  const lado = (v?.side_data_list || []).find((s) => s.rotation != null);
  if (lado) rot = Math.abs(Number(lado.rotation)) % 180;
  return {
    tipo: v ? (ehImagem ? 'imagem' : 'video') : 'audio',
    duracao: ehImagem ? 0 : Number(j.format?.duration || v?.duration || a?.duration || 0),
    largura: v ? (rot === 90 ? v.height : v.width) : 0,
    altura: v ? (rot === 90 ? v.width : v.height) : 0,
    temAudio: !!a,
  };
}

export function lerCorpo(req, limite = 2 * 1024 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const partes = []; let total = 0;
    req.on('data', (d) => { total += d.length; if (total > limite) { reject(new Error('Arquivo grande demais')); req.destroy(); } else partes.push(d); });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

export async function lerJson(req) {
  const b = await lerCorpo(req, 50 * 1024 * 1024);
  if (!b.length) return {};
  try { return JSON.parse(b.toString('utf8')); } catch { throw new Error('JSON inválido no pedido'); }
}

/** Uma rota que escreve a resposta sozinha (ex.: envia um arquivo) devolve isto para o servidor não responder de novo. */
export const RESPONDIDO = Symbol('respondido');
