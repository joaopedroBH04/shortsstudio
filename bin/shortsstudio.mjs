#!/usr/bin/env node
// Liga o ShortsStudio ao Claude Code pelo terminal.
//   npx F:/pure/ShortsStudio init      pede o token e roda "claude mcp add"
//   npx F:/pure/ShortsStudio remove    tira o MCP do Claude Code
//   npx F:/pure/ShortsStudio status    mostra se está instalado
// Opções: --token=<token>  --url=http://127.0.0.1:4830  --nome=shortsstudio
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MCP = path.join(RAIZ, 'server', 'mcp.mjs').replace(/\\/g, '/');
const [cmd = 'help', ...resto] = process.argv.slice(2);
const opc = Object.fromEntries(resto.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));
const URL_BASE = String(opc.url || process.env.SHORTSSTUDIO_URL || 'http://127.0.0.1:4830').replace(/\/+$/, '');
const NOME = String(opc.nome || 'shortsstudio');
if (!/^shortsstudio(-[a-z0-9]{1,20})?$/.test(NOME)) { console.error('Nome inválido: use shortsstudio ou shortsstudio-<algo>.'); process.exit(2); }

function acharClaude() {
  const candidatos = [process.env.SHORTS_CLAUDE, path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude')].filter(Boolean);
  for (const c of candidatos) if (fs.existsSync(c)) return { exe: c, shell: false };
  return { exe: 'claude', shell: process.platform === 'win32' }; // no PATH (claude.cmd do npm no Windows)
}

function rodarClaude(args) {
  const { exe, shell } = acharClaude();
  return new Promise((resolve) => {
    const p = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], shell, windowsHide: true });
    let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('error', (e) => resolve({ codigo: -1, out: `Não achei o Claude Code (${exe}): ${e.message}` }));
    p.on('close', (codigo) => resolve({ codigo, out: out.trim() }));
  });
}

async function perguntar(pergunta) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(pergunta)).trim(); } finally { rl.close(); }
}

async function gerarToken() {
  const r = await fetch(`${URL_BASE}/api/aparelhos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome: `Terminal (${os.hostname()})` }), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.token) throw new Error(j?.erro || `o ShortsStudio respondeu ${r.status}`);
  return j.token;
}

async function init() {
  let token = typeof opc.token === 'string' ? opc.token : process.env.SHORTSSTUDIO_TOKEN || '';
  if (!token) {
    console.log('Cole o token gerado em Ajustes → Agentes & API do ShortsStudio.');
    token = await perguntar('Token (ou Enter para gerar um agora com o programa aberto): ');
  }
  if (!token) {
    try { token = await gerarToken(); console.log('Token novo gerado no ShortsStudio para este terminal.'); }
    catch (e) { console.error(`Não consegui gerar o token (${e.message}). Abra o ShortsStudio em ${URL_BASE} e gere um na tela.`); process.exit(1); }
  }
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) { console.error('Esse token não parece certo. Copie de novo da tela do ShortsStudio.'); process.exit(1); }
  const args = ['mcp', 'add', '--scope', 'user', NOME, '-e', `SHORTSSTUDIO_TOKEN=${token}`];
  if (URL_BASE !== 'http://127.0.0.1:4830') args.push('-e', `SHORTSSTUDIO_URL=${URL_BASE}`);
  args.push('--', 'node', MCP);
  console.log('> claude ' + args.map((x) => (x.startsWith('SHORTSSTUDIO_TOKEN=') ? 'SHORTSSTUDIO_TOKEN=•••' : x === MCP ? `"${x}"` : x)).join(' '));
  const r = await rodarClaude(args);
  console.log(r.out.replaceAll(token, '•••'));
  if (r.codigo !== 0) { console.error(/already exists/i.test(r.out) ? `Já existe um MCP "${NOME}". Rode "npx ${RAIZ.replace(/\\/g, '/')} remove" e depois init de novo.` : 'Não deu certo.'); process.exit(1); }
  console.log(`\nPronto. Abra o Claude Code e peça, por exemplo: "faz um curta no estilo papercraft sobre o primeiro dia de aula".`);
}

async function remove() {
  const r = await rodarClaude(['mcp', 'remove', NOME, '--scope', 'user']);
  console.log(r.out); process.exit(r.codigo === 0 ? 0 : 1);
}

async function status() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'));
    const s = cfg.mcpServers?.[NOME];
    console.log(s ? `Instalado (${NOME}): ${[s.command, ...(s.args || [])].join(' ')}${s.env?.SHORTSSTUDIO_TOKEN ? ' · com token' : ' · SEM token'}` : `Não instalado (${NOME}).`);
  } catch { console.log('Não achei ~/.claude.json (o Claude Code já foi aberto alguma vez?).'); }
}

const AJUDA = `ShortsStudio no Claude Code

  init     liga o ShortsStudio ao Claude Code (pede o token)
  remove   tira a ligação
  status   mostra se está ligado

Opções: --token=<token>  --url=${URL_BASE}  --nome=${NOME}`;

if (cmd === 'init') await init();
else if (cmd === 'remove') await remove();
else if (cmd === 'status') await status();
else console.log(AJUDA);
