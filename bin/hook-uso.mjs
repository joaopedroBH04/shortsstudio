#!/usr/bin/env node
// Hook "Stop" do Claude Code (opcional, ligado em Ajustes → Agentes & API do ShortsStudio).
// Ao fim de cada resposta, lê o transcript da sessão e, SÓ se a sessão usou o MCP do ShortsStudio,
// manda ao programa o total de tokens da sessão (entrada, saída, cache). Nada do texto da conversa sai daqui.
// O token vem da configuração do MCP já instalada (~/.claude.json → mcpServers.shortsstudio.env).
// Nunca atrapalha o Claude Code: qualquer problema termina em silêncio com código 0.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function lerEntrada() {
  let s = ''; for await (const p of process.stdin) s += p;
  return JSON.parse(s || '{}');
}

async function principal() {
  const ev = await lerEntrada();
  if (!ev.transcript_path || !ev.session_id) return;
  const linhas = (await fs.readFile(ev.transcript_path, 'utf8')).split('\n');
  const porMsg = new Map(); let chamadas = 0, modelo = '';
  for (const l of linhas) {
    if (!l.includes('"assistant"')) continue;
    let x; try { x = JSON.parse(l); } catch { continue; }
    const m = x.message; if (x.type !== 'assistant' || !m) continue;
    for (const b of m.content || []) if (b.type === 'tool_use' && String(b.name || '').startsWith('mcp__shortsstudio')) chamadas++;
    if (m.usage) porMsg.set(m.id || x.uuid || porMsg.size, m.usage);
    if (m.model) modelo = m.model;
  }
  if (!chamadas) return; // sessão que não usou o ShortsStudio: não manda nada
  let entrada = 0, saida = 0, cache = 0;
  for (const u of porMsg.values()) { entrada += u.input_tokens || 0; saida += u.output_tokens || 0; cache += (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); }

  const arq = process.env.SHORTSSTUDIO_CLAUDE_JSON || path.join(os.homedir(), '.claude.json');
  const cfg = JSON.parse(await fs.readFile(arq, 'utf8'));
  const srv = cfg.mcpServers?.shortsstudio || Object.entries(cfg.mcpServers || {}).find(([n]) => n.startsWith('shortsstudio'))?.[1];
  const token = srv?.env?.SHORTSSTUDIO_TOKEN; if (!token) return;
  const base = String(srv.env.SHORTSSTUDIO_URL || 'http://127.0.0.1:4830').replace(/\/+$/, '');
  await fetch(`${base}/api/uso/sessao`, {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ sessao: ev.session_id, entrada, saida, cache, chamadasMcp: chamadas, modelo }), signal: AbortSignal.timeout(3000),
  });
}

principal().catch(() => {}).finally(() => process.exit(0));
