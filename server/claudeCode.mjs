// "ShortsStudio no Claude Code": tokens de aparelho, as ferramentas do MCP, o uso de tokens,
// instalar/remover o MCP no Claude Code do usuário e o hook Stop opcional (uso real das sessões).
// Rotas:
//   GET    /api/aparelhos                 lista os tokens (sem o segredo)
//   POST   /api/aparelhos {nome}          gera um token (devolvido só nesta resposta)
//   DELETE /api/aparelhos/<id>            revoga
//   GET    /api/mcp/ferramentas           as ferramentas (para conferência)
//   POST   /api/mcp/chamar/<ferramenta>   executa (exige Authorization: Bearer <token>)
//   GET    /api/uso?dias=14               resumo de uso por dia, aparelho e trabalho
//   POST   /api/uso/sessao                uso real de uma sessão do Claude Code (hook Stop; exige Bearer)
//   GET    /api/claude-mcp                se está instalado, comandos e estado do hook
//   POST   /api/claude-mcp/instalar {nome?, token?}   roda "claude mcp add" (cria um token se não vier um)
//   POST   /api/claude-mcp/remover {nome?}            roda "claude mcp remove"
//   POST   /api/claude-mcp/hook/ligar | /hook/desligar  acrescenta/tira o hook Stop em ~/.claude/settings.json
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { RAIZ, PASTA_DADOS, lerJson, rodar } from './util.mjs';
import * as aparelhos from './aparelhos.mjs';
import * as uso from './uso.mjs';
import { FERRAMENTAS } from './mcpDefs.mjs';

const PORTA = Number((process.argv.find((x) => x.startsWith('--porta=')) || '').slice(8) || process.env.PORTA || 4830);
const barra = (p) => p.replace(/\\/g, '/');
const CAMINHO_MCP = barra(path.join(RAIZ, 'server', 'mcp.mjs'));
const CAMINHO_HOOK = barra(path.join(RAIZ, 'bin', 'hook-uso.mjs'));
const NOME_OK = /^shortsstudio(-[a-z0-9]{1,20})?$/;
const ARQ_SETTINGS = () => process.env.SHORTSSTUDIO_CLAUDE_SETTINGS || path.join(os.homedir(), '.claude', 'settings.json');
const ARQ_CLAUDE_JSON = () => process.env.SHORTSSTUDIO_CLAUDE_JSON || path.join(os.homedir(), '.claude.json');
const COMANDO_HOOK = `node "${CAMINHO_HOOK}"`;
const ENTRADA_HOOK = { hooks: [{ type: 'command', command: COMANDO_HOOK, timeout: 10 }] };

function erro(msg, status = 400) { const e = new Error(msg); e.status = status; return e; }

// Páginas de outros sites não podem mexer aqui (o navegador manda Origin em POST/DELETE vindos de fora).
function origemOk(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { const u = new URL(o); return ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname); } catch { return false; }
}
function exigirLocal(req) {
  if (!origemOk(req)) throw erro('Pedido de outra origem recusado.', 403);
  if (!/application\/json/i.test(req.headers['content-type'] || '')) throw erro('Envie JSON (content-type: application/json).', 415);
}

async function claudeExe() {
  const { caminhoClaude } = await import('./provedores/agente.mjs');
  const { cfgDe } = await import('./gerar.mjs');
  let cfg = {}; try { cfg = await cfgDe('claude-agente'); } catch { /* usa o padrão */ }
  return caminhoClaude(cfg);
}

function argsAdicionar(nome, token) {
  const a = ['mcp', 'add', '--scope', 'user', nome, '-e', `SHORTSSTUDIO_TOKEN=${token}`];
  if (PORTA !== 4830) a.push('-e', `SHORTSSTUDIO_URL=http://127.0.0.1:${PORTA}`);
  return [...a, '--', 'node', CAMINHO_MCP];
}
const mostrar = (args) => 'claude ' + args.map((x) => (/[\s"<>]/.test(x) || x === CAMINHO_MCP ? `"${x}"` : x)).join(' ');

async function lerClaudeJson() { try { return JSON.parse(await fsp.readFile(ARQ_CLAUDE_JSON(), 'utf8')); } catch { return null; } }

async function estado() {
  const cj = await lerClaudeJson();
  const servidores = cj?.mcpServers || {};
  const instalados = Object.entries(servidores).filter(([n]) => NOME_OK.test(n)).map(([n, s]) => ({
    nome: n, comando: [s.command, ...(s.args || [])].join(' '), temToken: !!s.env?.SHORTSSTUDIO_TOKEN, url: s.env?.SHORTSSTUDIO_URL || null,
    apontaParaEste: (s.args || []).some((x) => barra(String(x)).toLowerCase() === CAMINHO_MCP.toLowerCase()),
  }));
  return {
    instalado: instalados.some((x) => x.nome === 'shortsstudio'), instalados,
    comandos: {
      npx: `npx ${barra(RAIZ)} init`,
      adicionar: mostrar(argsAdicionar('shortsstudio', '<seu token>')),
      remover: 'claude mcp remove shortsstudio --scope user',
    },
    caminhoMcp: CAMINHO_MCP, porta: PORTA,
    hook: await estadoHook(),
  };
}

async function instalar({ nome = 'shortsstudio', token } = {}) {
  if (!NOME_OK.test(nome)) throw erro('Nome inválido para o MCP.');
  let novo = null;
  if (!token) { novo = await aparelhos.criar('Claude Code neste computador'); token = novo.token; }
  else if (!(await aparelhos.validar('Bearer ' + token))) throw erro('Esse token não vale (foi revogado?). Gere outro.');
  const args = argsAdicionar(nome, token);
  const exe = await claudeExe();
  const { ambienteClaude } = await import('./provedores/agente.mjs');
  let r;
  try { r = await rodar(exe, args, { limiteMs: 60000, env: ambienteClaude() }); }
  catch (e) { if (novo) await aparelhos.revogar(novo.aparelho.id).catch(() => {}); throw erro(`Não consegui rodar o Claude Code (${exe}): ${e.message}`, 500); }
  const saida = (r.saida + '\n' + r.erro).trim().replaceAll(token, '•••');
  if (r.codigo !== 0) {
    if (novo) await aparelhos.revogar(novo.aparelho.id).catch(() => {});
    return { ok: false, saida, comando: mostrar(argsAdicionar(nome, '•••')), dica: /already exists/i.test(saida) ? 'Já existe um MCP com esse nome. Clique em "Remover" e instale de novo.' : '' };
  }
  return { ok: true, saida, comando: mostrar(argsAdicionar(nome, '•••')), aparelho: novo?.aparelho || null };
}

async function remover({ nome = 'shortsstudio' } = {}) {
  if (!NOME_OK.test(nome)) throw erro('Nome inválido para o MCP.');
  const { ambienteClaude } = await import('./provedores/agente.mjs');
  const r = await rodar(await claudeExe(), ['mcp', 'remove', nome, '--scope', 'user'], { limiteMs: 60000, env: ambienteClaude() });
  return { ok: r.codigo === 0, saida: (r.saida + '\n' + r.erro).trim(), comando: `claude mcp remove ${nome} --scope user` };
}

// ---------------------------------------------------------------- hook Stop (opcional)
const ehNosso = (grupo) => (grupo?.hooks || []).some((h) => String(h.command || '').includes('hook-uso.mjs'));
async function lerSettings() {
  let bruto = null; try { bruto = await fsp.readFile(ARQ_SETTINGS(), 'utf8'); } catch { /* ainda não existe */ }
  if (bruto == null) return { bruto: null, json: {} };
  try { return { bruto, json: JSON.parse(bruto) }; } catch { throw erro(`Não consegui ler ${ARQ_SETTINGS()} (JSON inválido). Nada foi alterado.`, 409); }
}
async function estadoHook() {
  let ligado = false; try { ligado = ((await lerSettings()).json.hooks?.Stop || []).some(ehNosso); } catch { /* settings inválido */ }
  return { ligado, arquivo: ARQ_SETTINGS(), acrescenta: { hooks: { Stop: [ENTRADA_HOOK] } }, script: CAMINHO_HOOK };
}
async function gravarSettings(json, bruto) {
  const arq = ARQ_SETTINGS();
  if (bruto != null) { const pasta = path.join(PASTA_DADOS, 'backup-settings'); await fsp.mkdir(pasta, { recursive: true }); await fsp.writeFile(path.join(pasta, `settings-${Date.now()}.json`), bruto); }
  await fsp.mkdir(path.dirname(arq), { recursive: true });
  const tmp = arq + '.shortsstudio.tmp'; await fsp.writeFile(tmp, JSON.stringify(json, null, 2) + '\n'); await fsp.rename(tmp, arq);
}
async function ligarHook() {
  const { bruto, json } = await lerSettings();
  json.hooks ||= {}; json.hooks.Stop ||= [];
  if (!json.hooks.Stop.some(ehNosso)) { json.hooks.Stop.push(ENTRADA_HOOK); await gravarSettings(json, bruto); }
  return { ok: true, ...(await estadoHook()) };
}
async function desligarHook() {
  const { bruto, json } = await lerSettings();
  const antes = json.hooks?.Stop || [];
  if (antes.some(ehNosso)) {
    json.hooks.Stop = antes.filter((g) => !ehNosso(g));
    if (!json.hooks.Stop.length) delete json.hooks.Stop;
    if (!Object.keys(json.hooks).length) delete json.hooks;
    await gravarSettings(json, bruto);
  }
  return { ok: true, ...(await estadoHook()) };
}

// ---------------------------------------------------------------- rotas
async function comBearer(req) {
  const a = await aparelhos.validar(req.headers.authorization);
  if (!a) throw erro('Token inválido ou revogado. Gere um token em Ajustes → Agentes & API do ShortsStudio.', 401);
  return a;
}

export async function api(p, M, q, req) {
  if (p[0] === 'aparelhos') {
    if (p.length === 1 && M === 'GET') return aparelhos.listar();
    if (p.length === 1 && M === 'POST') { exigirLocal(req); return aparelhos.criar((await lerJson(req)).nome); }
    if (p.length === 2 && M === 'DELETE') { if (!origemOk(req)) throw erro('Pedido de outra origem recusado.', 403); return aparelhos.revogar(p[1]); }
  }
  if (p[0] === 'mcp') {
    if (p[1] === 'ferramentas' && M === 'GET') return FERRAMENTAS;
    if (p[1] === 'chamar' && p[2] && M === 'POST') {
      const ap = await comBearer(req);
      const args = await lerJson(req).catch(() => ({}));
      const { executar } = await import('./mcpFerramentas.mjs');
      const r = await executar(p[2], args, { base: `http://127.0.0.1:${PORTA}` });
      const bytes = Buffer.byteLength(r.texto);
      await Promise.all([aparelhos.registrarUso(ap.id, bytes), uso.registrarMcp(ap.id, p[2], bytes)]);
      return { ...r, bytes, tokensEstimados: Math.round(bytes / 4) };
    }
  }
  if (p[0] === 'uso') {
    if (p.length === 1 && M === 'GET') return uso.resumo({ dias: q.get('dias') });
    if (p[1] === 'sessao' && M === 'POST') { const ap = await comBearer(req); return uso.registrarSessao(ap.id, await lerJson(req)); }
  }
  if (p[0] === 'claude-mcp') {
    if (p.length === 1 && M === 'GET') return estado();
    if (M === 'POST') {
      exigirLocal(req);
      const b = await lerJson(req).catch(() => ({}));
      if (p[1] === 'instalar') return instalar(b);
      if (p[1] === 'remover') return remover(b);
      if (p[1] === 'hook' && p[2] === 'ligar') { if (b.confirmado !== true) throw erro('Confirme na tela antes de alterar o settings.json.'); return ligarHook(); }
      if (p[1] === 'hook' && p[2] === 'desligar') return desligarHook();
    }
  }
  return undefined;
}
