// Uso de tokens: chamadas do MCP por aparelho (estimativa por bytes), chamadas de texto pelo Claude Code
// (uso real que o CLI devolve), sessões do Claude Code medidas pelo hook Stop (uso real do transcript)
// e as animações por código (uso real lido do stream-json, guardado no estado.json de cada trabalho).
// Guardado por dia em data/uso.json; os trabalhos de animação são lidos das pastas na hora.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS, PASTA_PROJETOS } from './util.mjs';

const ARQ = path.join(PASTA_DADOS, 'uso.json');
const GUARDAR_DIAS = 120;
export const hoje = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE'); // AAAA-MM-DD no fuso local

async function ler() { try { const d = JSON.parse(await fsp.readFile(ARQ, 'utf8')); return { dias: d.dias || {}, sessoes: d.sessoes || {} }; } catch { return { dias: {}, sessoes: {} }; } }
async function gravar(d) {
  const corte = hoje(Date.now() - GUARDAR_DIAS * 864e5);
  for (const k of Object.keys(d.dias)) if (k < corte) delete d.dias[k];
  for (const [k, s] of Object.entries(d.sessoes)) if ((s.dia || '') < corte) delete d.sessoes[k];
  await fsp.mkdir(PASTA_DADOS, { recursive: true });
  const tmp = ARQ + '.' + process.pid + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(d)); await fsp.rename(tmp, ARQ);
}
let fila = Promise.resolve();
function mexer(fn) { const p = fila.then(async () => { const d = await ler(); const r = await fn(d); await gravar(d); return r; }); fila = p.catch(() => {}); return p; }
const dia = (d, k = hoje()) => (d.dias[k] ||= { mcp: {}, texto: { chamadas: 0, entrada: 0, saida: 0, cache: 0, custoUsd: 0 } });

/** Normaliza o "usage" do Claude (API ou CLI) para { entrada, saida, cache, total }. */
export function deUsage(u) {
  if (!u) return null;
  const entrada = Number(u.input_tokens) || 0, saida = Number(u.output_tokens) || 0;
  const cache = (Number(u.cache_read_input_tokens) || 0) + (Number(u.cache_creation_input_tokens) || 0);
  return { entrada, saida, cache, total: entrada + saida + cache };
}
export function somar(a, b) {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  const r = { entrada: (a.entrada || 0) + (b.entrada || 0), saida: (a.saida || 0) + (b.saida || 0), cache: (a.cache || 0) + (b.cache || 0) };
  r.total = r.entrada + r.saida + r.cache;
  const custo = (a.custoUsd || 0) + (b.custoUsd || 0); if (custo) r.custoUsd = Math.round(custo * 10000) / 10000;
  return r;
}

/** Uma chamada de ferramenta do MCP: bytes devolvidos ao Claude Code (tokens ≈ bytes/4, estimativa). */
export function registrarMcp(aparelho, ferramenta, bytes) {
  return mexer((d) => {
    const m = (dia(d).mcp[aparelho] ||= { chamadas: 0, bytes: 0, ferramentas: {} });
    m.chamadas++; m.bytes += bytes || 0; m.ferramentas[ferramenta] = (m.ferramentas[ferramenta] || 0) + 1;
  }).catch(() => {});
}

/** Uma chamada de texto (roteiro, ideias...) pelo Claude Code: uso real devolvido pelo CLI. */
export function registrarTexto(usage, custoUsd) {
  const u = deUsage(usage); if (!u) return Promise.resolve();
  return mexer((d) => {
    const t = dia(d).texto;
    t.chamadas++; t.entrada += u.entrada; t.saida += u.saida; t.cache += u.cache;
    if (custoUsd) t.custoUsd = Math.round(((t.custoUsd || 0) + Number(custoUsd)) * 10000) / 10000;
  }).catch(() => {});
}

/** Hook Stop do Claude Code: total da sessão até agora (substitui o anterior da mesma sessão). */
export function registrarSessao(aparelho, s) {
  const id = String(s.sessao || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  if (!id) throw new Error('Sessão sem id.');
  const n = (v) => Math.max(0, Math.min(1e11, Number(v) || 0));
  return mexer((d) => {
    const antes = d.sessoes[id];
    d.sessoes[id] = { aparelho, dia: antes?.dia || hoje(), entrada: n(s.entrada), saida: n(s.saida), cache: n(s.cache), chamadasMcp: n(s.chamadasMcp), modelo: String(s.modelo || '').slice(0, 60), atualizado: Date.now() };
    return { ok: true };
  });
}

// ---------------------------------------------------------------- resumo para a tela
const nomesProjeto = new Map();
async function nomeProjeto(id) {
  if (nomesProjeto.has(id)) return nomesProjeto.get(id);
  let n = id; try { n = JSON.parse(await fsp.readFile(path.join(PASTA_PROJETOS, id, 'projeto.json'), 'utf8')).nome || id; } catch { /* projeto apagado */ }
  nomesProjeto.set(id, n); return n;
}

export async function resumo({ dias: nDias = 14 } = {}) {
  const { trabalhosPendentes } = await import('./agenteSolto.mjs');
  const { listar: listarAparelhos } = await import('./aparelhos.mjs');
  const d = await ler();
  const aparelhos = await listarAparelhos();
  const nDiasOk = Math.min(90, Math.max(1, Number(nDias) || 14));
  const chaves = Array.from({ length: nDiasOk }, (_, i) => hoje(Date.now() - (nDiasOk - 1 - i) * 864e5));
  const linhaDia = (k) => ({ dia: k, mcp: { chamadas: 0, bytes: 0, tokensEst: 0 }, texto: null, agente: null, sessoes: null });
  const porDia = new Map(chaves.map((k) => [k, linhaDia(k)]));

  for (const [k, v] of Object.entries(d.dias)) {
    const l = porDia.get(k); if (!l) continue;
    for (const m of Object.values(v.mcp || {})) { l.mcp.chamadas += m.chamadas; l.mcp.bytes += m.bytes; }
    l.mcp.tokensEst = Math.round(l.mcp.bytes / 4);
    if (v.texto?.chamadas) l.texto = { ...somar({ entrada: v.texto.entrada, saida: v.texto.saida, cache: v.texto.cache }, null), custoUsd: v.texto.custoUsd || 0, chamadas: v.texto.chamadas };
  }
  // Por aparelho: chamadas e bytes no período, mais o uso real das sessões (hook), quando ligado.
  const porAparelho = new Map(aparelhos.map((a) => [a.id, { id: a.id, nome: a.nome, chamadas: 0, bytes: 0, tokensEst: 0, ferramentas: {}, sessoes: 0, real: null }]));
  for (const k of chaves) for (const [ap, m] of Object.entries(d.dias[k]?.mcp || {})) {
    const a = porAparelho.get(ap) || porAparelho.set(ap, { id: ap, nome: '(token revogado)', chamadas: 0, bytes: 0, tokensEst: 0, ferramentas: {}, sessoes: 0, real: null }).get(ap);
    a.chamadas += m.chamadas; a.bytes += m.bytes; a.tokensEst = Math.round(a.bytes / 4);
    for (const [f, n] of Object.entries(m.ferramentas || {})) a.ferramentas[f] = (a.ferramentas[f] || 0) + n;
  }
  for (const s of Object.values(d.sessoes)) {
    if (!porDia.has(s.dia)) continue;
    const u = { entrada: s.entrada, saida: s.saida, cache: s.cache }; u.total = u.entrada + u.saida + u.cache;
    const l = porDia.get(s.dia); l.sessoes = somar(l.sessoes, u);
    const a = porAparelho.get(s.aparelho); if (a) { a.sessoes++; a.real = somar(a.real, u); }
  }
  // Animações por código: o uso fica no estado.json de cada trabalho.
  const trabalhos = [];
  let rodando = false;
  for (const t of await trabalhosPendentes(PASTA_PROJETOS).catch(() => [])) {
    const vivo = t.estado === 'rodando' && t.vivo;
    if (vivo) rodando = true;
    if (!t.uso && !vivo) continue;
    const k = hoje(t.inicio || Date.now());
    if (porDia.has(k) && t.uso) porDia.get(k).agente = somar(porDia.get(k).agente, t.uso);
    trabalhos.push({ projeto: t.projeto, nomeProjeto: await nomeProjeto(t.projeto), pasta: path.basename(t.pasta), estilo: t.estilo || '', estado: vivo ? 'rodando' : t.estado, inicio: t.inicio || null, fim: t.fim || null, uso: t.uso || null });
  }
  trabalhos.sort((a, b) => (b.inicio || 0) - (a.inicio || 0));
  const lista = [...porDia.values()];
  const total = (campo) => lista.reduce((s, l) => somar(s, l[campo]), null);
  return {
    atualizado: Date.now(), rodando, dias: lista,
    totais: { agente: total('agente'), texto: total('texto'), sessoes: total('sessoes'), mcp: { chamadas: lista.reduce((s, l) => s + l.mcp.chamadas, 0), tokensEst: lista.reduce((s, l) => s + l.mcp.tokensEst, 0) } },
    aparelhos: [...porAparelho.values()], trabalhos: trabalhos.slice(0, 40),
  };
}
