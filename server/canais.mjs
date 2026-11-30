// Canais (perfil editorial, plano p. 18): brands/<id>/brand.json. Sem credenciais aqui: tokens ficam em data/conexoes.json.
// Também: lista de skills instaladas e conferência do ambiente (Agentes & API, Configurações).
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, novoId, rodar } from './util.mjs';

const PASTA = path.join(RAIZ, 'brands');
const ARQ_ATIVO = path.join(RAIZ, 'data', 'canal-ativo.json');
const ID_OK = /^[a-z0-9]{6,16}$/;

export const CAMPOS_CANAL = ['nome', 'descricao', 'publico', 'nicho', 'idioma', 'tom', 'objetivo', 'restricoes', 'cta', 'pilares', 'frequencia', 'duracao', 'formatos', 'paleta', 'fraseDeEstilo', 'voz', 'legenda', 'tipo', 'modelo'];

export async function listar() {
  await fs.mkdir(PASTA, { recursive: true });
  const itens = [];
  for (const d of await fs.readdir(PASTA, { withFileTypes: true })) {
    if (!d.isDirectory() || !ID_OK.test(d.name)) continue;
    try { itens.push(JSON.parse(await fs.readFile(path.join(PASTA, d.name, 'brand.json'), 'utf8'))); } catch { /* pasta sem perfil */ }
  }
  let ativo = null; try { ativo = JSON.parse(await fs.readFile(ARQ_ATIVO, 'utf8')).id; } catch { /* nenhum */ }
  if (!itens.some((c) => c.id === ativo)) ativo = itens[0]?.id || null;
  return { canais: itens.sort((a, b) => (b.alterado || 0) - (a.alterado || 0)), ativo };
}

export async function salvar(dados) {
  const id = ID_OK.test(dados.id || '') ? dados.id : novoId(10);
  const canal = { id, alterado: Date.now() };
  for (const k of CAMPOS_CANAL) if (dados[k] != null) canal[k] = typeof dados[k] === 'string' ? dados[k].slice(0, 2000) : dados[k];
  if (!String(canal.nome || '').trim()) throw new Error('Dê um nome ao canal.');
  await fs.mkdir(path.join(PASTA, id), { recursive: true });
  await fs.writeFile(path.join(PASTA, id, 'brand.json'), JSON.stringify(canal, null, 1));
  return canal;
}
export async function apagar(id) { if (!ID_OK.test(id)) throw new Error('Canal inválido'); await fs.rm(path.join(PASTA, id), { recursive: true, force: true }); return { ok: true }; }
export async function ativar(id) { await fs.mkdir(path.dirname(ARQ_ATIVO), { recursive: true }); await fs.writeFile(ARQ_ATIVO, JSON.stringify({ id })); return { ok: true }; }
export async function ativo() { const l = await listar(); return l.canais.find((c) => c.id === l.ativo) || null; }

/** Texto curto com o perfil do canal, para entrar nos pedidos de roteiro. */
export function resumoParaRoteiro(c, tipo) {
  if (!c) return '';
  if (tipo && c.tipo && c.tipo !== tipo) c = { ...c, cta: '' }; // cada tipo de vídeo tem a sua chamada
  const linhas = [
    c.nome && `Canal: ${c.nome}`, c.publico && `Público: ${c.publico}`, c.nicho && `Nicho: ${c.nicho}`, c.tom && `Tom de voz: ${c.tom}`,
    c.objetivo && `Objetivo do canal: ${c.objetivo}`, c.cta && `Chamada para ação preferida: ${c.cta}`, c.restricoes && `Nunca fazer: ${c.restricoes}`,
  ].filter(Boolean);
  return linhas.length ? 'Perfil do canal (siga o tom e as restrições):\n' + linhas.join('\n') : '';
}

// ---------------------------------------------------------------- skills instaladas
export async function skills() {
  const base = path.join(os.homedir(), '.claude', 'skills');
  const saida = [];
  let pastas = []; try { pastas = await fs.readdir(base, { withFileTypes: true }); } catch { return saida; }
  for (const d of pastas) {
    if (!d.isDirectory()) continue;
    let txt = ''; try { txt = await fs.readFile(path.join(base, d.name, 'SKILL.md'), 'utf8'); } catch { continue; }
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(txt)?.[1] || '';
    const nome = /^name:\s*(.+)$/m.exec(fm)?.[1]?.trim().replace(/^["']|["']$/g, '') || d.name;
    let desc = '';
    const m = /^description:\s*(>-?|\|)?\s*([\s\S]*?)(?=\n[a-z_-]+:|$)/m.exec(fm);
    if (m) desc = m[2].split(/\r?\n/).map((l) => l.trim()).join(' ').replace(/^["']|["']$/g, '').trim();
    let licenca = ''; try { licenca = (await fs.readFile(path.join(base, d.name, 'LICENSE'), 'utf8')).split(/\r?\n/).find((l) => l.trim())?.trim().slice(0, 60) || ''; } catch { /* sem arquivo */ }
    saida.push({ pasta: d.name, nome, descricao: desc.slice(0, 400), licenca });
  }
  return saida.sort((a, b) => a.pasta.localeCompare(b.pasta));
}

// ---------------------------------------------------------------- ambiente
async function versao(cmd, args) {
  try { const r = await rodar(cmd, args, { limiteMs: 15000 }); return r.codigo === 0 ? (r.saida || r.erro).trim().split(/\r?\n/)[0].slice(0, 90) : null; } catch { return null; }
}
const existe = async (p) => { try { await fs.access(p); return true; } catch { return false; } };
export async function ambiente() {
  const py = process.env.SHORTS_PY_KOKORO || 'F:\\pure\\ShortsAnimados\\tts\\.venv\\Scripts\\python.exe';
  const pyStudio = path.join(RAIZ, 'py', '.venv', 'Scripts', 'python.exe');
  const claude = process.env.SHORTS_CLAUDE || path.join(os.homedir(), '.local', 'bin', 'claude.exe');
  const ytdlp = 'F:\\pure\\ShortsAnimados\\tts\\.venv-cb\\Scripts\\yt-dlp.exe';
  let livre = null;
  try { const st = await fs.statfs(RAIZ); livre = Math.round((st.bavail * st.bsize) / 1e9); } catch { /* sem statfs */ }
  return [
    { nome: 'Node', ok: true, detalhe: process.version },
    { nome: 'FFmpeg', ...(await versao('ffmpeg', ['-version']).then((v) => ({ ok: !!v, detalhe: v || 'não encontrado no PATH' }))) },
    { nome: 'Python (voz Kokoro, Whisper, rosto)', ok: await existe(py), detalhe: py },
    { nome: 'Python do programa (Edge TTS, Piper)', ok: await existe(pyStudio), detalhe: pyStudio },
    { nome: 'Claude Code', ok: await existe(claude), detalhe: claude },
    { nome: 'yt-dlp (baixar o seu vídeo por link)', ok: await existe(ytdlp), detalhe: ytdlp },
    { nome: 'Pasta de projetos', ok: true, detalhe: path.join(RAIZ, 'projetos') + (livre != null ? ` · ${livre} GB livres no disco` : '') },
  ];
}
