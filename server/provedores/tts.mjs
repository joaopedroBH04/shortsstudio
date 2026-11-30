// Narração (TTS). Toda saída é WAV PCM 16 bits mono; a duração é medida com ffprobe.
import fs from 'node:fs/promises';
import path from 'node:path';
import { VOZES_EDGE_PADRAO, VOZES_GEMINI, VOZES_KOKORO, VOZES_OPENAI, provedor as acharProvedor } from './catalogo.mjs';
import { PADRAO, PASTA_PY, apagar, arquivoTemp, buscar, duracaoDe, erroHttp, exigir, existe, garantirPasta, gravarAudioComoWav, json, mensagemDeErro, paraWav, rodar } from './comum.mjs';
import { interacao, saidas } from './gemini.mjs';
import { pedir } from './motor.mjs';

const ENV_PY = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };

async function pythonStudio() {
  if (!(await existe(PADRAO.pyStudio))) {
    throw new Error(`Ambiente Python do ShortsStudio não encontrado (${PADRAO.pyStudio}). Recrie com: uv venv --python 3.12 py\\.venv  e  uv pip install --python py\\.venv\\Scripts\\python.exe edge-tts piper-tts`);
  }
  return PADRAO.pyStudio;
}

// ---------------------------------------------------------------- Kokoro (local)
async function ttsKokoro({ voz, texto, saida, cfg, opcoes }) {
  const r = await pedir('kokoro', {
    texto, voz: voz || 'pm_alex', saida: path.resolve(saida),
    velocidade: opcoes.velocidade || 1,
    ...(opcoes.pausa != null ? { pausa: opcoes.pausa } : {}),
    ...(opcoes.pausaParagrafo != null ? { pausa_paragrafo: opcoes.pausaParagrafo } : {}),
    ...(opcoes.inicio != null ? { inicio: opcoes.inicio } : {}),
    ...(opcoes.fim != null ? { fim: opcoes.fim } : {}),
  }, { python: String(cfg.python || '').trim() || PADRAO.pyKokoro });
  return { arquivo: saida, duracao: r.duracao, frases: r.frases };
}

// ---------------------------------------------------------------- Edge TTS
let cacheVozesEdge = null;
async function vozesEdge() {
  if (cacheVozesEdge) return cacheVozesEdge;
  const r = await rodar(await pythonStudio(), [path.join(PASTA_PY, 'edge.py'), 'vozes'], { timeout: 60000, env: ENV_PY });
  if (r.codigo !== 0) throw new Error(`Não consegui listar as vozes do Edge (precisa de internet): ${r.stderr.trim().split('\n').pop()}`);
  const todas = JSON.parse(r.texto);
  // pt-BR primeiro, depois o resto do português, depois os outros idiomas.
  const peso = (v) => (v.idioma === 'pt-BR' ? 0 : v.idioma.startsWith('pt') ? 1 : 2);
  cacheVozesEdge = todas.sort((a, b) => peso(a) - peso(b) || a.id.localeCompare(b.id))
    .map((v) => ({ id: v.id, nome: `${v.id.split('-').slice(2).join('-').replace(/Neural$/, '')} (${v.genero === 'Female' ? 'feminina' : 'masculina'})`, idioma: v.idioma }));
  return cacheVozesEdge;
}

async function ttsEdge({ voz, texto, saida, opcoes }) {
  const py = await pythonStudio();
  const arqTexto = await arquivoTemp('.txt');
  const mp3 = await arquivoTemp('.mp3');
  try {
    await fs.writeFile(arqTexto, texto, 'utf8');
    const pct = Math.round(((opcoes.velocidade || 1) - 1) * 100);
    const rate = `${pct >= 0 ? '+' : ''}${pct}%`;
    const r = await rodar(py, [path.join(PASTA_PY, 'edge.py'), 'falar', voz || 'pt-BR-FranciscaNeural', arqTexto, mp3, rate, opcoes.tom || '+0Hz'], { timeout: 180000, env: ENV_PY });
    if (r.codigo !== 0 || !(await existe(mp3))) {
      const ult = r.stderr.trim().split('\n').pop() || '';
      throw new Error(`O Edge TTS falhou${/NoAudioReceived/.test(r.stderr) ? ' (voz inválida ou texto sem nada para falar)' : ''}. Confira a internet e a voz escolhida. Detalhe: ${ult.slice(0, 200)}`);
    }
    await paraWav(mp3, saida);
    return { arquivo: saida, duracao: await duracaoDe(saida) };
  } finally { await apagar(arqTexto, mp3); }
}

// ---------------------------------------------------------------- Piper (local)
async function vozesPiper(cfg) {
  const pasta = String(cfg.pasta || '').trim() || PADRAO.piperVozes;
  let arquivos = [];
  try { arquivos = await fs.readdir(pasta); } catch { /* pasta ainda não existe */ }
  return arquivos.filter((a) => a.endsWith('.onnx')).map((a) => {
    const id = a.replace(/\.onnx$/, '');
    const [idioma, nome, qualidade] = id.split('-');
    return { id, nome: `${nome || id}${qualidade ? ` (${qualidade})` : ''}`, idioma: (idioma || '').replace('_', '-') };
  });
}

async function ttsPiper({ voz, texto, saida, cfg, opcoes }) {
  const py = await pythonStudio();
  const pasta = String(cfg.pasta || '').trim() || PADRAO.piperVozes;
  const lista = await vozesPiper(cfg);
  const id = voz || lista[0]?.id;
  const modelo = path.join(pasta, `${id}.onnx`);
  if (!id || !(await existe(modelo))) throw new Error(`Voz do Piper não encontrada (${id || 'nenhuma'}). Baixe o .onnx e o .onnx.json de huggingface.co/rhasspy/piper-voices para ${pasta}.`);
  const arqTexto = await arquivoTemp('.txt');
  const bruto = await arquivoTemp('.wav');
  try {
    // O Piper lê uma frase por linha; quebras de linha viram pausas.
    await fs.writeFile(arqTexto, texto.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n'), 'utf8');
    const args = ['-m', 'piper', '-m', modelo, '-i', arqTexto, '-f', bruto, '--sentence-silence', String(opcoes.pausa ?? 0.25), '--length-scale', String(Math.round((1 / (opcoes.velocidade || 1)) * 1000) / 1000)];
    const r = await rodar(py, args, { timeout: 300000, env: ENV_PY });
    if (r.codigo !== 0 || !(await existe(bruto))) throw new Error(`O Piper falhou: ${r.stderr.trim().split('\n').pop()?.slice(0, 300)}`);
    await paraWav(bruto, saida);
    return { arquivo: saida, duracao: await duracaoDe(saida) };
  } finally { await apagar(arqTexto, bruto); }
}

// ---------------------------------------------------------------- Gemini TTS (não testado: sem chave)
async function ttsGemini({ voz, texto, saida, cfg, opcoes }) {
  const conteudo = { type: 'text', text: texto };
  if (opcoes.estilo) conteudo.annotations = [{ type: 'speech_metadata', style: opcoes.estilo }];
  const r = await interacao(cfg, {
    model: opcoes.modelo || cfg.modelo || 'gemini-3.8-flash-tts',
    input: [{ type: 'user_input', content: [conteudo] }],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice: voz || 'Kore' }] },
  }, { timeout: 300000 });
  const audio = saidas(r, 'audio').pop();
  if (!audio?.data) throw new Error('O Gemini TTS não devolveu áudio. Tente de novo ou troque de voz/modelo.');
  const bytes = Buffer.from(audio.data, 'base64');
  // A resposta padrão é audio/wav (24 kHz mono 16 bits); se vier PCM cru (audio/l16), o ffmpeg precisa saber o formato.
  const cru = /l16|pcm/i.test(audio.mime_type || '') && bytes.slice(0, 4).toString('latin1') !== 'RIFF';
  return gravarAudioComoWav(bytes, saida, cru ? '.pcm' : '.wav', cru ? { extras: ['-f', 's16le', '-ar', String(audio.sample_rate || 24000), '-ac', '1'] } : undefined);
}

// ---------------------------------------------------------------- ElevenLabs (não testado: sem chave)
const ELEVEN = 'https://api.elevenlabs.io';
function dicaEleven(status, corpo) {
  const msg = mensagemDeErro(corpo);
  if (status === 402 || /payment_required|paid_plan_required|library voices/i.test(corpo)) {
    return 'No plano gratuito a API da ElevenLabs recusa vozes da Biblioteca (Voice Library). Escolha uma das vozes padrão da sua conta (as que aparecem na lista de vozes) ou assine um plano pago.';
  }
  if (status === 401 && /quota/i.test(msg)) return 'Créditos da ElevenLabs esgotados neste mês.';
  if (status === 401) return 'Chave da ElevenLabs recusada. Confira a chave em Conexões (ela precisa da permissão Text to Speech).';
  if (status === 404) return 'Voz não encontrada na sua conta ElevenLabs. Escolha outra na lista de vozes.';
  return undefined;
}

async function vozesEleven(cfg) {
  const r = await json(`${ELEVEN}/v1/voices`, { nome: 'ElevenLabs', cabecalhos: { 'xi-api-key': exigir(cfg, 'chave', 'ElevenLabs') }, timeout: 30000, dica: dicaEleven });
  return (r.voices || []).map((v) => ({
    id: v.voice_id,
    nome: `${v.name}${v.category ? ` (${v.category})` : ''}`,
    idioma: v.labels?.language || v.verified_languages?.[0]?.language || 'multi',
  }));
}

async function ttsEleven({ voz, texto, saida, cfg, opcoes }) {
  const chave = exigir(cfg, 'chave', 'ElevenLabs');
  if (!voz) throw new Error('Escolha uma voz da ElevenLabs (a lista vem da sua conta).');
  const corpo = { text: texto, model_id: opcoes.modelo || cfg.modelo || 'eleven_multilingual_v2' };
  const vs = {};
  if (opcoes.estabilidade != null) vs.stability = opcoes.estabilidade;
  if (opcoes.semelhanca != null) vs.similarity_boost = opcoes.semelhanca;
  if (opcoes.estiloForca != null) vs.style = opcoes.estiloForca;
  if (opcoes.velocidade && opcoes.velocidade !== 1) vs.speed = Math.min(1.2, Math.max(0.7, opcoes.velocidade));
  if (Object.keys(vs).length) corpo.voice_settings = vs;
  const r = await buscar(`${ELEVEN}/v1/text-to-speech/${encodeURIComponent(voz)}?output_format=mp3_44100_128`, {
    nome: 'ElevenLabs', timeout: 300000, method: 'POST',
    headers: { 'xi-api-key': chave, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) { const t = await r.text(); throw erroHttp('ElevenLabs', r.status, t, dicaEleven(r.status, t)); }
  return gravarAudioComoWav(Buffer.from(await r.arrayBuffer()), saida, '.mp3');
}

// ---------------------------------------------------------------- OpenAI TTS (não testado: sem chave)
async function ttsOpenAI({ voz, texto, saida, cfg, opcoes }) {
  const modelo = opcoes.modelo || cfg.modelo || 'gpt-4o-mini-tts';
  const corpo = { model: modelo, input: texto, voice: voz || 'marin', response_format: 'wav' };
  if (opcoes.estilo && modelo === 'gpt-4o-mini-tts') corpo.instructions = opcoes.estilo;
  if (opcoes.velocidade && opcoes.velocidade !== 1 && modelo !== 'gpt-4o-mini-tts') corpo.speed = opcoes.velocidade;
  const r = await buscar('https://api.openai.com/v1/audio/speech', {
    nome: 'OpenAI', timeout: 300000, method: 'POST',
    headers: { Authorization: `Bearer ${exigir(cfg, 'chave', 'OpenAI')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw erroHttp('OpenAI', r.status, await r.text());
  return gravarAudioComoWav(Buffer.from(await r.arrayBuffer()), saida, '.wav');
}

// ---------------------------------------------------------------- API pública
const MOTORES = { kokoro: ttsKokoro, edge: ttsEdge, piper: ttsPiper, 'gemini-tts': ttsGemini, elevenlabs: ttsEleven, 'openai-tts': ttsOpenAI };

/**
 * Narra `texto` e grava WAV em `saida`. -> { arquivo, duracao }
 * opcoes: { velocidade (1 = normal), estilo (instrução de tom: Gemini e OpenAI), modelo, pausa, tom (Edge, ex. "+2Hz") }
 */
export async function tts({ provedor, voz, texto, saida, cfg = {}, opcoes = {} } = {}) {
  acharProvedor(provedor, 'tts');
  const limpo = String(texto || '').trim();
  if (!limpo) throw new Error('Texto vazio para narrar.');
  if (!saida) throw new Error('Faltou o caminho de saída do áudio.');
  await garantirPasta(saida);
  return MOTORES[provedor]({ voz, texto: limpo, saida, cfg, opcoes: opcoes || {} });
}

/** Vozes de um provedor de TTS. -> [{ id, nome, idioma }] */
export async function vozes(provedor, cfg = {}) {
  acharProvedor(provedor, 'tts');
  if (provedor === 'kokoro') return VOZES_KOKORO;
  if (provedor === 'edge') { try { return await vozesEdge(); } catch { return VOZES_EDGE_PADRAO; } }
  if (provedor === 'piper') return vozesPiper(cfg);
  if (provedor === 'gemini-tts') return VOZES_GEMINI.map((v) => ({ id: v, nome: v, idioma: 'multi' }));
  if (provedor === 'openai-tts') return VOZES_OPENAI.map((v) => ({ id: v, nome: v, idioma: 'multi' }));
  return vozesEleven(cfg);
}

export async function modelosEleven(cfg) {
  const r = await json(`${ELEVEN}/v1/models`, { nome: 'ElevenLabs', cabecalhos: { 'xi-api-key': exigir(cfg, 'chave', 'ElevenLabs') }, timeout: 30000, dica: dicaEleven });
  return (Array.isArray(r) ? r : []).filter((m) => m.can_do_text_to_speech).map((m) => ({ id: m.model_id, nome: m.name }));
}

export { vozesEdge, vozesEleven, vozesPiper };
