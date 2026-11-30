#!/usr/bin/env node
// Servidor MCP do ShortsStudio para o Claude Code (stdio, JSON-RPC 2.0, uma mensagem por linha, sem dependências).
// Conversa com o ShortsStudio aberto neste computador (http://127.0.0.1:4830 ou SHORTSSTUDIO_URL)
// usando o token do aparelho (SHORTSSTUDIO_TOKEN), gerado em Ajustes → Agentes & API.
// stdout é só do protocolo: avisos vão para stderr.
import { FERRAMENTAS, INSTRUCOES, VERSAO_MCP } from './mcpDefs.mjs';

const PROTOCOLO = '2025-06-18';
const BASE = String(process.env.SHORTSSTUDIO_URL || 'http://127.0.0.1:4830').replace(/\/+$/, '');
const TOKEN = String(process.env.SHORTSSTUDIO_TOKEN || '').trim();

const enviar = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const responder = (id, result) => enviar({ jsonrpc: '2.0', id, result });
const falhar = (id, code, message) => enviar({ jsonrpc: '2.0', id, error: { code, message } });
const texto = (t, isError = false) => ({ content: [{ type: 'text', text: t }], ...(isError ? { isError: true } : {}) });

async function chamar(nome, args) {
  if (!TOKEN) return texto('O MCP do ShortsStudio está sem token. Gere um em Ajustes → Agentes & API e instale de novo (botão "Instalar no Claude Code" ou "npx F:/pure/ShortsStudio init").', true);
  let r;
  try {
    r = await fetch(`${BASE}/api/mcp/chamar/${encodeURIComponent(nome)}`, {
      method: 'POST', headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify(args || {}), signal: AbortSignal.timeout(60000),
    });
  } catch {
    return texto(`O ShortsStudio não respondeu em ${BASE}. Abra o programa (abrir.cmd ou "node server/index.mjs") e tente de novo.`, true);
  }
  let j = null; try { j = await r.json(); } catch { /* sem JSON */ }
  if (!r.ok) return texto(j?.erro || `O ShortsStudio respondeu ${r.status}.`, true);
  return texto(String(j?.texto ?? ''), !!j?.erro);
}

async function tratar(msg) {
  const { id, method, params } = msg || {};
  const ehPedido = id !== undefined && id !== null;
  if (msg?.jsonrpc !== '2.0' || typeof method !== 'string') { if (ehPedido) falhar(id, -32600, 'Pedido inválido'); return; }
  switch (method) {
    case 'initialize':
      return responder(id, {
        protocolVersion: PROTOCOLO,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'shortsstudio', title: 'ShortsStudio', version: VERSAO_MCP },
        instructions: INSTRUCOES,
      });
    case 'notifications/initialized': case 'notifications/cancelled': return;
    case 'ping': return responder(id, {});
    case 'tools/list': return responder(id, { tools: FERRAMENTAS });
    case 'tools/call': {
      const nome = params?.name;
      if (!FERRAMENTAS.some((f) => f.name === nome)) return falhar(id, -32602, `Ferramenta desconhecida: ${nome}`);
      return responder(id, await chamar(nome, params?.arguments));
    }
    case 'resources/list': return responder(id, { resources: [] });
    case 'prompts/list': return responder(id, { prompts: [] });
    default:
      if (ehPedido) falhar(id, -32601, `Método não suportado: ${method}`);
  }
}

let resto = '';
const pendentes = new Set();
process.stdin.setEncoding('utf8');
process.stdin.on('data', (pedaco) => {
  resto += pedaco;
  let i;
  while ((i = resto.indexOf('\n')) >= 0) {
    const linha = resto.slice(0, i).trim(); resto = resto.slice(i + 1);
    if (!linha) continue;
    let msg; try { msg = JSON.parse(linha); } catch { falhar(null, -32700, 'JSON inválido'); continue; }
    const lista = Array.isArray(msg) ? msg : [msg];
    for (const m of lista) {
      const p = tratar(m).catch((e) => { if (m?.id != null) falhar(m.id, -32603, e?.message || String(e)); });
      pendentes.add(p); p.finally(() => pendentes.delete(p));
    }
  }
});
// Fim da entrada: termina as respostas que ainda estão a caminho e sai.
// (sem process.exit: no Windows ele pode abortar enquanto a conexão do fetch ainda fecha; o processo sai sozinho)
process.stdin.on('end', async () => { await Promise.allSettled([...pendentes]); process.exitCode = 0; });
process.on('uncaughtException', (e) => { process.stderr.write(`[shortsstudio-mcp] ${e?.stack || e}\n`); });
