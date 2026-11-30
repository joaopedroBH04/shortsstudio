// Google Gemini pela Interactions API (a API recomendada desde 2026; generateContent virou legado).
// Documentação: https://aistudio.google.com/docs/interactions-overview
// NÃO TESTADO de verdade (sem chave): escrito conforme a documentação oficial de 28/11/2026.
import { exigir, json } from './comum.mjs';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const REVISAO = '2026-05-20';

function cabecalhos(cfg) {
  return { 'x-goog-api-key': exigir(cfg, 'chave', 'Gemini'), 'Api-Revision': REVISAO };
}

function dica(status, corpo) {
  if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(corpo)) return 'Chave do Gemini inválida. Gere outra em aistudio.google.com/apikey e cole em Conexões.';
  if (status === 429) return 'Limite do nível gratuito do Gemini atingido (ou este modelo exige faturamento). Espere um minuto ou troque de modelo.';
  if (status === 403) return 'A chave não tem acesso a este modelo. Alguns modelos exigem faturamento ativo no AI Studio.';
  return undefined;
}

/** Cria uma interação e devolve a resposta crua. `store: false` evita guardar o conteúdo no Google. */
export async function interacao(cfg, corpo, { timeout = 180000 } = {}) {
  const r = await json(`${BASE}/interactions`, { nome: 'Gemini', cabecalhos: cabecalhos(cfg), corpo: { store: false, ...corpo }, timeout, dica });
  if (r.status && !['completed', 'COMPLETED'].includes(r.status)) {
    throw new Error(`O Gemini não concluiu o pedido (estado: ${r.status}). ${r.error?.message || 'Pode ter sido bloqueado pelo filtro de conteúdo; reescreva o texto.'}`);
  }
  return r;
}

/** Blocos de conteúdo de um tipo ('text', 'audio', 'image', 'video') nas etapas model_output. */
export function saidas(resposta, tipo) {
  const achados = [];
  for (const etapa of resposta.steps || resposta.outputs || []) {
    if (etapa.type && etapa.type !== 'model_output') continue;
    for (const c of etapa.content || []) if (c.type === tipo) achados.push(c);
  }
  return achados;
}

export async function listarModelos(cfg) {
  const r = await json(`${BASE}/models?pageSize=1000`, { nome: 'Gemini', cabecalhos: cabecalhos(cfg), timeout: 30000, dica });
  return (r.models || []).map((m) => ({ id: String(m.name || m.id || '').replace(/^models\//, ''), nome: m.displayName || m.display_name || m.name }));
}

/** Classifica um id de modelo do Gemini pelo tipo de uso. */
export function tipoDoModelo(id) {
  if (/tts/.test(id)) return 'tts';
  if (/image|banana|imagen/.test(id)) return 'imagem';
  if (/omni|veo/.test(id)) return 'video';
  if (/embed|live|genie|lyria|aqa|transcribe|robotics|computer-use|decision|research/.test(id)) return 'outro';
  return /^gemini-|^gemma-/.test(id) ? 'llm' : 'outro';
}
