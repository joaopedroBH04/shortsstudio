// LLMs: roteiro, divisão em cenas e prompts de imagem.
import { perguntarClaude } from './agente.mjs';
import { perguntarAgy, perguntarCodex } from './assinatura.mjs';
import { provedor as acharProvedor } from './catalogo.mjs';
import { INSTRUCAO_JSON, dormir, erroHttp, buscar, exigir, extrairJson, json } from './comum.mjs';
import { interacao, saidas } from './gemini.mjs';

// Serviços que falam o protocolo da OpenAI (/chat/completions).
export const COMPATIVEIS = {
  openai: { nome: 'OpenAI', base: 'https://api.openai.com/v1', chave: true },
  openrouter: { nome: 'OpenRouter', base: 'https://openrouter.ai/api/v1', chave: true, cabecalhos: { 'X-Title': 'ShortsStudio' } },
  groq: { nome: 'Groq', base: 'https://api.groq.com/openai/v1', chave: true },
  cerebras: { nome: 'Cerebras', base: 'https://api.cerebras.ai/v1', chave: true },
  mistral: { nome: 'Mistral', base: 'https://api.mistral.ai/v1', chave: true },
  'github-models': { nome: 'GitHub Models', base: 'https://models.github.ai/inference', chave: true },
  compativel: { nome: 'o servidor compatível', base: null, chave: false },
};

export function baseCompativel(id, cfg) {
  const s = COMPATIVEIS[id];
  const base = (id === 'compativel' ? String(cfg?.baseUrl || '').trim() || 'http://localhost:11434/v1' : s.base).replace(/\/+$/, '');
  const chave = s.chave ? exigir(cfg, 'chave', s.nome) : String(cfg?.chave || '').trim();
  return { ...s, base, cabecalhos: { ...(chave ? { Authorization: `Bearer ${chave}` } : {}), ...(s.cabecalhos || {}) } };
}

async function chatCompativel({ nome, url, cabecalhos, modelo, sistema, mensagem, pedirJson, timeout = 180000 }) {
  const corpo = {
    model: modelo,
    messages: [...(sistema ? [{ role: 'system', content: sistema }] : []), { role: 'user', content: mensagem }],
  };
  if (pedirJson) corpo.response_format = { type: 'json_object' };
  let r;
  try {
    r = await json(url, { nome, cabecalhos, corpo, timeout });
  } catch (e) {
    // Alguns servidores/modelos não aceitam response_format: tenta de novo sem ele (a instrução no texto continua).
    if (pedirJson && e.status === 400) { delete corpo.response_format; r = await json(url, { nome, cabecalhos, corpo, timeout }); } else throw e;
  }
  const m = r.choices?.[0]?.message;
  const texto = typeof m?.content === 'string' ? m.content : (m?.content || []).map((c) => c.text || '').join('');
  if (!texto.trim()) throw new Error(`${nome} devolveu resposta vazia${r.choices?.[0]?.finish_reason ? ` (motivo: ${r.choices[0].finish_reason})` : ''}. Tente de novo ou troque de modelo.`);
  return texto.trim();
}

// Pollinations: sem chave usa a API clássica (text.pollinations.ai); com chave, gen.pollinations.ai.
async function chatPollinations({ modelo, sistema, mensagem, pedirJson, cfg }) {
  const chave = String(cfg?.chave || '').trim();
  if (chave) {
    return chatCompativel({ nome: 'Pollinations', url: 'https://gen.pollinations.ai/v1/chat/completions', cabecalhos: { Authorization: `Bearer ${chave}` }, modelo: modelo || 'openai', sistema, mensagem, pedirJson });
  }
  if ((sistema || '').length + mensagem.length > 15500) {
    throw new Error('Texto longo demais para o Pollinations gratuito (limite de 16 mil caracteres). Encurte o pedido ou use outro provedor (Gemini e Groq têm nível gratuito).');
  }
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await chatCompativel({ nome: 'Pollinations', url: 'https://text.pollinations.ai/openai', cabecalhos: {}, modelo: modelo || 'openai-fast', sistema, mensagem, pedirJson: false });
    } catch (e) {
      // 402 = fora da cota gratuita (1 pedido a cada 45 s). Espera o intervalo uma vez e tenta de novo.
      if (e.status === 402 && tentativa < 2) { await dormir(46000); continue; }
      if (e.status === 402) throw new Error('Limite gratuito do Pollinations atingido (1 pedido a cada 45 s, 100 por dia). Espere ou use outro provedor.');
      throw e;
    }
  }
}

async function chatGemini({ modelo, sistema, mensagem, pedirJson, cfg }) {
  const corpo = { model: modelo, input: mensagem };
  if (sistema) corpo.system_instruction = sistema;
  if (pedirJson) corpo.response_format = { type: 'text', mime_type: 'application/json' };
  let r;
  try {
    r = await interacao(cfg, corpo);
  } catch (e) {
    // A documentação mostra o modo JSON sempre com schema; se o modo sem schema for recusado, vale a instrução no texto.
    if (pedirJson && e.status === 400) { delete corpo.response_format; r = await interacao(cfg, corpo); } else throw e;
  }
  const texto = saidas(r, 'text').map((c) => c.text || '').join('').trim();
  if (!texto) throw new Error('O Gemini devolveu resposta vazia (pode ter sido bloqueada pelo filtro de conteúdo). Reescreva o pedido ou troque de modelo.');
  return texto;
}

/**
 * Pergunta a um LLM. `json: true` pede (e valida) saída JSON pura.
 * -> { texto }
 */
export async function llm({ provedor, modelo, sistema, mensagem, json: pedirJson = false, cfg = {} } = {}) {
  const id = provedor === 'pollinations' ? 'pollinations-texto' : provedor;
  const p = acharProvedor(id, 'llm');
  if (!String(mensagem || '').trim()) throw new Error('Mensagem vazia para o modelo.');
  const sis = [sistema, pedirJson ? INSTRUCAO_JSON : ''].filter(Boolean).join('\n\n');
  const m = String(modelo || cfg.modelo || p.modelos[0]?.id || '').trim();

  let texto;
  if (id === 'claude-cli') texto = (await perguntarClaude({ modelo: m, sistema: sis, mensagem, cfg })).texto;
  else if (id === 'codex-cli') texto = (await perguntarCodex({ modelo: m, sistema: sis, mensagem, cfg })).texto;
  else if (id === 'agy-cli') texto = (await perguntarAgy({ modelo: m, sistema: sis, mensagem, cfg })).texto;
  else if (id === 'gemini') texto = await chatGemini({ modelo: m, sistema: sis, mensagem, pedirJson, cfg });
  else if (id === 'pollinations-texto') texto = await chatPollinations({ modelo: m, sistema: sis, mensagem, pedirJson, cfg });
  else {
    const s = baseCompativel(id, cfg);
    if (!m) throw new Error(`Escolha um modelo para ${s.nome} em Conexões (ex.: o nome do modelo baixado no Ollama).`);
    texto = await chatCompativel({ nome: s.nome, url: `${s.base}/chat/completions`, cabecalhos: s.cabecalhos, modelo: m, sistema: sis, mensagem, pedirJson });
  }
  return { texto: pedirJson ? extrairJson(texto) : texto };
}

/** Lista de modelos ao vivo de um serviço compatível com OpenAI. */
export async function modelosCompativel(id, cfg) {
  const s = baseCompativel(id, cfg);
  const r = await json(`${s.base}/models`, { nome: s.nome, cabecalhos: s.cabecalhos, timeout: 30000 });
  return (r.data || r.models || []).map((x) => ({ id: x.id || x.name, nome: x.name || x.id, bruto: x }));
}

/** Confere a chave do OpenRouter (a lista de modelos dele é pública e não valida nada). */
export async function conferirOpenRouter(cfg) {
  const r = await buscar('https://openrouter.ai/api/v1/key', { nome: 'OpenRouter', timeout: 30000, headers: { Authorization: `Bearer ${exigir(cfg, 'chave', 'OpenRouter')}` } });
  if (!r.ok) throw erroHttp('OpenRouter', r.status, await r.text());
  const d = (await r.json()).data || {};
  return d.is_free_tier ? 'chave válida (nível gratuito)' : 'chave válida';
}
