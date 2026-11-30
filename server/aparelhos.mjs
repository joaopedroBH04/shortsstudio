// Tokens de aparelho: cada Claude Code ligado ao ShortsStudio pelo MCP usa um token próprio.
// O token aparece UMA vez, ao ser gerado; aqui só fica o sha256 dele (data/aparelhos.json).
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { PASTA_DADOS, novoId } from './util.mjs';

const ARQ = path.join(PASTA_DADOS, 'aparelhos.json');
const hash = (t) => createHash('sha256').update(String(t)).digest('hex');

async function ler() { try { const l = JSON.parse(await fsp.readFile(ARQ, 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } }
async function gravar(l) { await fsp.mkdir(PASTA_DADOS, { recursive: true }); const tmp = ARQ + '.' + process.pid + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(l, null, 1)); await fsp.rename(tmp, ARQ); }
// Uma gravação por vez (duas chamadas do MCP ao mesmo tempo não se atropelam).
let fila = Promise.resolve();
function mexer(fn) { const p = fila.then(async () => { const l = await ler(); const r = await fn(l); await gravar(l); return r; }); fila = p.catch(() => {}); return p; }

const publico = ({ tokenHash, ...resto }) => ({ ...resto, tokensEstimados: Math.round((resto.bytes || 0) / 4) });

export async function listar() { return (await ler()).map(publico).sort((a, b) => (b.criado || 0) - (a.criado || 0)); }

/** Gera um token novo. Devolve { aparelho, token }: o token não é guardado e não aparece de novo. */
export async function criar(nome) {
  const n = String(nome || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!n) throw new Error('Dê um nome ao aparelho (ex.: Notebook).');
  const token = randomBytes(32).toString('base64url');
  const aparelho = { id: 'ap' + novoId(8), nome: n, tokenHash: hash(token), criado: Date.now(), ultimoUso: null, usos: 0, bytes: 0 };
  await mexer((l) => { if (l.length >= 50) throw new Error('Limite de 50 tokens: revogue alguns antes.'); l.push(aparelho); });
  return { aparelho: publico(aparelho), token };
}

export async function revogar(id) {
  const achou = await mexer((l) => { const i = l.findIndex((a) => a.id === id); if (i < 0) return false; l.splice(i, 1); return true; });
  if (!achou) throw new Error('Token não encontrado.');
  return { ok: true };
}

/** Confere o cabeçalho "Authorization: Bearer <token>". Devolve o aparelho (sem o hash) ou null. */
export async function validar(cabecalho) {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,200})\s*$/.exec(String(cabecalho || ''));
  if (!m) return null;
  const h = Buffer.from(hash(m[1]), 'hex');
  for (const a of await ler()) {
    const b = Buffer.from(String(a.tokenHash || ''), 'hex');
    if (b.length === h.length && timingSafeEqual(b, h)) return publico(a);
  }
  return null;
}

/** Soma uma chamada de ferramenta ao aparelho. */
export async function registrarUso(id, bytes) {
  await mexer((l) => { const a = l.find((x) => x.id === id); if (a) { a.usos = (a.usos || 0) + 1; a.bytes = (a.bytes || 0) + (bytes || 0); a.ultimoUso = Date.now(); } });
}
