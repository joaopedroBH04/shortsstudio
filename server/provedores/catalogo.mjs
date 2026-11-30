// Catálogo dos provedores. Os ids de modelo foram conferidos na documentação oficial em 28/11/2026;
// eles mudam rápido, então `modelos(id, cfg)` busca a lista ao vivo e isto aqui serve de reserva.
import { PADRAO } from './comum.mjs';

const CHAVE = (rotulo = 'Chave da API') => ({ id: 'chave', rotulo, segredo: true });

export const VOZES_GEMINI = ['Kore', 'Puck', 'Charon', 'Zephyr', 'Fenrir', 'Leda', 'Orus', 'Aoede', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus',
  'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima',
  'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'];
export const VOZES_OPENAI = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];
export const VOZES_KOKORO = [
  { id: 'pm_alex', nome: 'Alex (masculina)', idioma: 'pt-BR' },
  { id: 'pf_dora', nome: 'Dora (feminina)', idioma: 'pt-BR' },
  { id: 'pm_santa', nome: 'Santa (masculina grave)', idioma: 'pt-BR' },
];
export const VOZES_EDGE_PADRAO = [
  { id: 'pt-BR-FranciscaNeural', nome: 'Francisca (feminina)', idioma: 'pt-BR' },
  { id: 'pt-BR-AntonioNeural', nome: 'Antônio (masculina)', idioma: 'pt-BR' },
  { id: 'pt-BR-ThalitaMultilingualNeural', nome: 'Thalita (feminina, multilíngue)', idioma: 'pt-BR' },
];

// Higgsfield: o "modelo" é o Endpoint ID da documentação (vira o caminho do POST).
// `campos` diz quais parâmetros opcionais aquele endpoint aceita, para não mandar campo inválido.
export const HIGGSFIELD_IMAGEM = {
  'z-image/turbo': { nome: 'Z-Image Turbo', proporcoes: ['1:1', '2:3', '3:2', '3:4', '4:3', '7:9', '9:7', '9:16', '16:9', '21:9'], resolucao: '2k', maxPrompt: 800 },
  'higgsfield-ai/soul/v2/standard': { nome: 'SOUL V2', proporcoes: ['9:16', '16:9', '4:3', '3:4', '1:1', '2:3', '3:2'], resolucao: '1080p' },
  'higgsfield-ai/soul/standard': { nome: 'SOUL', proporcoes: ['9:16', '16:9', '4:3', '3:4', '1:1', '2:3', '3:2'], resolucao: '1080p' },
};
export const HIGGSFIELD_VIDEO = {
  'kling-video/v3.0-turbo/image-to-video': { nome: 'Kling 3.0 Turbo · imagem→vídeo', imagem: true, duracao: { min: 3, max: 15 }, resolucao: '1080p' },
  'kling-video/v3.0/std/image-to-video': { nome: 'Kling 3.0 Standard · imagem→vídeo', imagem: true, duracao: { min: 3, max: 15 }, extras: { sound: 'off' } },
  'kling-video/v2.5-turbo/standard/image-to-video': { nome: 'Kling 2.5 Turbo Standard · imagem→vídeo', imagem: true, duracao: { valores: [5, 10] } },
  'kling-video/v2.5-turbo/pro/image-to-video': { nome: 'Kling 2.5 Turbo Pro · imagem→vídeo', imagem: true, duracao: { valores: [5, 10] } },
  'wan/v2.6/image-to-video': { nome: 'Wan 2.6 · imagem→vídeo', imagem: true, duracao: { valores: [5, 10, 15] }, resolucao: '1080p' },
  'minimax/hailuo-2.3/standard/image-to-video': { nome: 'Hailuo 2.3 · imagem→vídeo', imagem: true, duracao: { valores: [6, 10] } },
  'kling-video/v3.0/std/text-to-video': { nome: 'Kling 3.0 Standard · texto→vídeo', duracao: { min: 3, max: 15 }, proporcoes: ['16:9', '9:16', '1:1'], extras: { sound: 'off' } },
  'kling-video/v2.5-turbo/pro/text-to-video': { nome: 'Kling 2.5 Turbo Pro · texto→vídeo', duracao: { valores: [5, 10] } },
  'wan/v2.6/text-to-video': { nome: 'Wan 2.6 · texto→vídeo', duracao: { valores: [5, 10, 15] }, resolucao: '1080p' },
  'minimax/hailuo-2.3/standard/text-to-video': { nome: 'Hailuo 2.3 · texto→vídeo', duracao: { valores: [6, 10] } },
};
const lista = (obj) => Object.entries(obj).map(([id, m]) => ({ id, nome: m.nome }));

const CAMPOS_HIGGSFIELD = [
  { id: 'chaveId', rotulo: 'API Key ID', segredo: false },
  { id: 'chaveSegredo', rotulo: 'API Key Secret', segredo: true },
];

export const CATALOGO = [
  // ------------------------------------------------------------------ LLM
  {
    id: 'claude-cli', nome: 'Claude (sua assinatura)', tipo: 'llm', gratuito: true, semChave: true, acesso: 'assinatura', programa: 'Claude Code',
    campos: [{ id: 'caminho', rotulo: 'Caminho do claude.exe', segredo: false, padrao: PADRAO.claude }],
    modelos: [{ id: 'haiku', nome: 'Haiku 5.5 · mais barato, recomendado para roteiro' }, { id: 'sonnet', nome: 'Sonnet 5.5 · equilíbrio' }, { id: 'opus', nome: 'Opus 5.5 · melhor texto, gasta mais' }, { id: 'fable', nome: 'Fable 5.2 · o mais forte, gasta muito' }, { id: '', nome: 'Padrão da conta' }],
    ondePegarChave: 'https://claude.com/claude-code',
    observacao: 'Usa o seu plano do Claude (Pro ou Max) pelo Claude Code, o programa oficial da Anthropic. Sem chave de API.',
  },
  {
    id: 'codex-cli', nome: 'ChatGPT (sua assinatura)', tipo: 'llm', gratuito: true, semChave: true, acesso: 'assinatura', programa: 'Codex CLI', comandoInstalar: 'npm install -g @openai/codex', instalaSozinho: true,
    campos: [{ id: 'caminho', rotulo: 'Caminho do codex.js (vazio = automático)', segredo: false }],
    modelos: [{ id: 'gpt-6-luna', nome: 'GPT-6 Luna · mais barato, recomendado para roteiro' }, { id: 'gpt-6.1-terra', nome: 'GPT-6.1 Terra · rápido' }, { id: 'gpt-6.2-sol', nome: 'GPT-6.2 Sol · equilíbrio' }, { id: 'gpt-6.2-astra', nome: 'GPT-6.2 Astra · o mais forte, gasta mais' }, { id: '', nome: 'Padrão da conta' }],
    ondePegarChave: 'https://learn.chatgpt.com/docs/auth',
    observacao: 'Usa o seu plano do ChatGPT (Plus, Pro, Business) pelo Codex, o programa oficial da OpenAI. Sem chave de API. Os modelos liberados dependem do plano.',
  },
  {
    id: 'agy-cli', nome: 'Google Gemini (sua conta Google)', tipo: 'llm', gratuito: true, semChave: true, acesso: 'assinatura', programa: 'Antigravity CLI', comandoInstalar: 'instalador oficial em antigravity.google',
    campos: [{ id: 'caminho', rotulo: 'Caminho do agy.exe (vazio = automático)', segredo: false }],
    modelos: [{ id: '', nome: 'Padrão da conta' }, { id: 'gemini-4-neon', nome: 'Gemini 4 Neon (AI Pro/Ultra)' }],
    ondePegarChave: 'https://antigravity.google/docs/getting-started?tab=cli',
    observacao: 'Usa a sua conta Google (gratuita, AI Pro ou Ultra) pelo Antigravity CLI, o programa oficial do Google. Sem chave de API. Desde junho de 2026 o Gemini CLI antigo não aceita mais conta pessoal.',
  },
  {
    id: 'gemini', nome: 'Google Gemini (AI Studio)', tipo: 'llm', gratuito: true, semChave: false,
    campos: [CHAVE('Chave do AI Studio')],
    modelos: [
      { id: 'gemini-3.8-flash', nome: 'Gemini 3.8 Flash' },
      { id: 'gemini-3.5-flash-lite', nome: 'Gemini 3.5 Flash-Lite (mais leve)' },
      { id: 'gemini-4-hydrogen', nome: 'Gemini 4 Hydrogen' },
      { id: 'gemini-4-neon', nome: 'Gemini 4 Neon' },
      { id: 'gemini-4-argon', nome: 'Gemini 4 Argon' },
      { id: 'gemini-4-carbon', nome: 'Gemini 4 Carbon (o mais forte)' },
    ],
    ondePegarChave: 'https://aistudio.google.com/apikey',
    observacao: 'Chave gratuita no AI Studio; os limites do nível gratuito variam por modelo (os Flash costumam estar liberados).',
  },
  {
    id: 'openai', nome: 'OpenAI (ChatGPT/API)', tipo: 'llm', gratuito: false, semChave: false,
    campos: [CHAVE()],
    modelos: [
      { id: 'gpt-6-luna', nome: 'GPT-6 Luna (mais barato)' },
      { id: 'gpt-6.1-terra', nome: 'GPT-6.1 Terra (rápido)' },
      { id: 'gpt-6.2-sol', nome: 'GPT-6.2 Sol (equilíbrio)' },
      { id: 'gpt-6.2-astra', nome: 'GPT-6.2 Astra (o mais forte)' },
    ],
    ondePegarChave: 'https://platform.openai.com/api-keys',
    observacao: 'Pago por uso (a assinatura do ChatGPT não inclui API).',
  },
  {
    id: 'cerebras', nome: 'Cerebras (chave gratuita)', tipo: 'llm', gratuito: true, semChave: false,
    campos: [CHAVE()],
    modelos: [{ id: 'gpt-oss-120b', nome: 'GPT-OSS 120B' }, { id: 'llama-3.3-70b', nome: 'Llama 3.3 70B' }],
    ondePegarChave: 'https://cloud.cerebras.ai',
    observacao: 'Nível gratuito com limite diário, sem cartão. Muito rápido. A lista de modelos é lida ao vivo da sua conta; os ids acima são só reserva e não foram conferidos.',
  },
  {
    id: 'mistral', nome: 'Mistral (chave gratuita)', tipo: 'llm', gratuito: true, semChave: false,
    campos: [CHAVE()],
    modelos: [{ id: 'mistral-small-latest', nome: 'Mistral Small' }, { id: 'mistral-large-latest', nome: 'Mistral Large' }],
    ondePegarChave: 'https://console.mistral.ai/api-keys',
    observacao: 'Plano gratuito de experimentação na La Plateforme. Escreve bem em português. Não testado aqui (sem chave).',
  },
  {
    id: 'github-models', nome: 'GitHub Models (conta GitHub)', tipo: 'llm', gratuito: true, semChave: false,
    campos: [CHAVE('Token do GitHub (permissão models:read)')],
    modelos: [{ id: 'openai/gpt-4.1-mini', nome: 'GPT-4.1 mini' }, { id: 'openai/gpt-4.1', nome: 'GPT-4.1' }],
    ondePegarChave: 'https://github.com/settings/personal-access-tokens',
    observacao: 'Uso gratuito com limite diário para quem tem conta no GitHub. Crie um token com a permissão "Models". Ids de modelo não conferidos: digite o que aparecer no catálogo do GitHub.',
  },
  {
    id: 'openrouter', nome: 'OpenRouter', tipo: 'llm', gratuito: true, semChave: false,
    campos: [CHAVE()],
    modelos: [
      { id: 'openrouter/free', nome: 'Roteador gratuito (escolhe um modelo :free)' },
      { id: 'google/gemma-4-31b-it:free', nome: 'Gemma 4 31B (grátis)' },
      { id: 'nvidia/nemotron-3.5-lightning:free', nome: 'Nemotron 3.5 Lightning (grátis)' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', nome: 'Nemotron 3 Ultra (grátis)' },
      { id: 'baidu/ernie-5.5-flash-preview:free', nome: 'ERNIE 5.5 Flash (grátis)' },
      { id: 'particle-ai/particle-1:free', nome: 'Particle-1 (grátis)' },
      { id: 'openrouter/auto', nome: 'Roteador automático (pago)' },
    ],
    ondePegarChave: 'https://openrouter.ai/keys',
    observacao: 'Modelos terminados em :free não cobram, mas têm limite diário. A lista ao vivo mostra os gratuitos primeiro.',
  },
  {
    id: 'groq', nome: 'Groq', tipo: 'llm', gratuito: true, semChave: false,
    campos: [CHAVE()],
    modelos: [
      { id: 'llama-3.3-70b-versatile', nome: 'Llama 3.3 70B' },
      { id: 'openai/gpt-oss-120b', nome: 'GPT-OSS 120B' },
      { id: 'openai/gpt-oss-20b', nome: 'GPT-OSS 20B' },
      { id: 'llama-3.1-8b-instant', nome: 'Llama 3.1 8B (instantâneo)' },
      { id: 'qwen/qwen3.8-27b', nome: 'Qwen 3.8 27B (prévia)' },
    ],
    ondePegarChave: 'https://console.groq.com/keys',
    observacao: 'Nível gratuito com limite por minuto e por dia. Muito rápido.',
  },
  {
    id: 'pollinations-texto', nome: 'Pollinations (texto, sem chave)', tipo: 'llm', gratuito: true, semChave: true,
    campos: [{ id: 'chave', rotulo: 'Chave (opcional, libera mais modelos e limite)', segredo: true }],
    modelos: [{ id: 'openai-fast', nome: 'GPT-6 Luna (gratuito)' }],
    ondePegarChave: 'https://enter.pollinations.ai/keys',
    observacao: 'Sem chave: 1 pedido a cada 45 s, 100 por dia, pergunta de até 16 mil caracteres e resposta de até 1.500 tokens. Serve para roteiros curtos.',
  },
  {
    id: 'compativel', nome: 'Compatível com OpenAI (Ollama, LM Studio...)', tipo: 'llm', gratuito: true, semChave: true,
    campos: [
      { id: 'baseUrl', rotulo: 'Endereço base (termina em /v1)', segredo: false, padrao: 'http://localhost:11434/v1' },
      { id: 'chave', rotulo: 'Chave (se o servidor pedir)', segredo: true },
      { id: 'modelo', rotulo: 'Modelo padrão', segredo: false, padrao: '' },
    ],
    modelos: [],
    ondePegarChave: 'https://ollama.com/download',
    observacao: 'Qualquer servidor com /chat/completions. Ollama: http://localhost:11434/v1; LM Studio: http://localhost:1234/v1. Os modelos vêm da lista ao vivo.',
  },

  // ------------------------------------------------------------------ TTS
  {
    id: 'kokoro', nome: 'Kokoro (local)', tipo: 'tts', gratuito: true, semChave: true,
    campos: [{ id: 'python', rotulo: 'Python com kokoro instalado', segredo: false, padrao: PADRAO.pyKokoro }],
    modelos: [{ id: 'kokoro-82m', nome: 'Kokoro 82M' }],
    ondePegarChave: '',
    observacao: 'Roda no seu PC, sem internet. A primeira fala demora mais de 1 minuto (carrega o motor); as seguintes saem em segundos.',
  },
  {
    id: 'edge', nome: 'Microsoft Edge TTS', tipo: 'tts', gratuito: true, semChave: true,
    campos: [],
    modelos: [{ id: 'edge', nome: 'Vozes neurais do Edge' }],
    ondePegarChave: '',
    observacao: 'Gratuito e sem chave, precisa de internet. Vozes pt-BR: Francisca, Antônio, Thalita.',
  },
  {
    id: 'piper', nome: 'Piper (local)', tipo: 'tts', gratuito: true, semChave: true,
    campos: [{ id: 'pasta', rotulo: 'Pasta das vozes (.onnx)', segredo: false, padrao: PADRAO.piperVozes }],
    modelos: [{ id: 'piper', nome: 'Piper' }],
    ondePegarChave: 'https://huggingface.co/rhasspy/piper-voices/tree/main/pt/pt_BR',
    observacao: 'Roda no seu PC e é muito rápido, com voz mais robótica que o Kokoro. Para mais vozes, baixe o .onnx e o .onnx.json para a pasta.',
  },
  {
    id: 'gemini-tts', nome: 'Gemini TTS', tipo: 'tts', gratuito: true, semChave: false, usaChaveDe: 'gemini',
    campos: [CHAVE('Chave do AI Studio')],
    modelos: [
      { id: 'gemini-3.8-flash-tts', nome: 'Gemini 3.8 Flash TTS' },
      { id: 'gemini-3.8-flash-lite-tts', nome: 'Gemini 3.8 Flash-Lite TTS' },
      { id: 'gemini-2.5-pro-preview-tts', nome: 'Gemini 2.5 Pro TTS (antigo)' },
    ],
    ondePegarChave: 'https://aistudio.google.com/apikey',
    observacao: 'Mesma chave do Gemini. 30 vozes que falam português (o idioma é detectado pelo texto). Aceita instrução de estilo.',
  },
  {
    id: 'elevenlabs', nome: 'ElevenLabs', tipo: 'tts', gratuito: false, semChave: false,
    campos: [CHAVE()],
    modelos: [
      { id: 'eleven_multilingual_v2', nome: 'Multilingual v2 (padrão)' },
      { id: 'eleven_v4', nome: 'Eleven v4' },
      { id: 'eleven_v4_turbo', nome: 'Eleven v4 Turbo' },
      { id: 'eleven_v3', nome: 'Eleven v3' },
      { id: 'eleven_flash_v2_5', nome: 'Flash v2.5 (barato e rápido)' },
    ],
    ondePegarChave: 'https://elevenlabs.io/app/settings/api-keys',
    observacao: 'Não tem login por assinatura, mas a chave gasta os créditos do seu próprio plano da ElevenLabs (nada é cobrado à parte). No plano gratuito a API recusa vozes da Biblioteca (erro 402): use as vozes padrão da conta ou assine um plano.',
  },
  {
    id: 'openai-tts', nome: 'OpenAI TTS', tipo: 'tts', gratuito: false, semChave: false, usaChaveDe: 'openai',
    campos: [CHAVE()],
    modelos: [{ id: 'gpt-4o-mini-tts', nome: 'GPT-4o mini TTS' }, { id: 'tts-1-hd', nome: 'TTS-1 HD' }, { id: 'tts-1', nome: 'TTS-1' }],
    ondePegarChave: 'https://platform.openai.com/api-keys',
    observacao: 'Mesma chave da OpenAI. Atenção: a OpenAI avisa que estes três modelos serão desligados em 06/01/2027 (o substituto só existe na API Realtime).',
  },

  // ------------------------------------------------------------------ Imagem
  {
    id: 'pollinations', nome: 'Pollinations (sem chave)', tipo: 'imagem', gratuito: true, semChave: true,
    campos: [{ id: 'chave', rotulo: 'Chave (opcional, libera mais modelos e tamanho)', segredo: true }],
    modelos: [{ id: '', nome: 'Padrão gratuito' }],
    ondePegarChave: 'https://enter.pollinations.ai/keys',
    observacao: 'Sem chave: 1 imagem a cada 45 s, no máximo 768×768 de área e com um logo pequeno no canto; o programa amplia para o tamanho pedido.',
  },
  {
    id: 'gemini-imagem', nome: 'Gemini Imagem (Nano Banana)', tipo: 'imagem', gratuito: false, semChave: false, usaChaveDe: 'gemini',
    campos: [CHAVE('Chave do AI Studio')],
    modelos: [
      { id: 'gemini-nano-banana-2.1', nome: 'Nano Banana 2.1 (recomendado)' },
      { id: 'gemini-3.1-flash-lite-image', nome: 'Nano Banana 2 Lite (mais barato)' },
      { id: 'gemini-3-pro-image', nome: 'Nano Banana Pro' },
      { id: 'gemini-3.1-flash-image', nome: 'Nano Banana 2 (geração anterior)' },
    ],
    ondePegarChave: 'https://aistudio.google.com/apikey',
    observacao: 'Mesma chave do Gemini. Geração de imagem pode exigir faturamento ativo no projeto do AI Studio.',
  },
  {
    id: 'openai-imagem', nome: 'OpenAI Imagem', tipo: 'imagem', gratuito: false, semChave: false, usaChaveDe: 'openai',
    campos: [CHAVE()],
    modelos: [
      { id: 'gpt-image-2.5-flare', nome: 'GPT Image 2.5 Flare (rápido)' },
      { id: 'gpt-image-2.5-sunburst', nome: 'GPT Image 2.5 Sunburst' },
      { id: 'gpt-image-2.6-flare', nome: 'GPT Image 2.6 Flare' },
      { id: 'gpt-image-2.6-sunburst', nome: 'GPT Image 2.6 Sunburst' },
    ],
    ondePegarChave: 'https://platform.openai.com/api-keys',
    observacao: 'Mesma chave da OpenAI. Pago por imagem.',
  },
  {
    id: 'higgsfield-imagem', nome: 'Higgsfield Imagem', tipo: 'imagem', gratuito: false, semChave: false, usaChaveDe: 'higgsfield',
    campos: CAMPOS_HIGGSFIELD,
    modelos: lista(HIGGSFIELD_IMAGEM),
    ondePegarChave: 'https://console.higgsfield.ai',
    observacao: 'Mesmas credenciais do Higgsfield vídeo (Key ID + Secret). Pago por imagem, saldo mínimo de US$ 5.',
  },

  // ------------------------------------------------------------------ Vídeo
  {
    id: 'higgsfield', nome: 'Higgsfield', tipo: 'video', gratuito: false, semChave: false,
    campos: CAMPOS_HIGGSFIELD,
    modelos: lista(HIGGSFIELD_VIDEO),
    ondePegarChave: 'https://console.higgsfield.ai',
    observacao: 'A assinatura do site do Higgsfield NÃO vale aqui: a API é um produto separado, com saldo próprio. Usa um par Key ID + Secret criado no Console. Pago por segundo de vídeo. Outros modelos: digite o Endpoint ID da documentação.',
  },
  {
    id: 'gemini-video', nome: 'Gemini Omni Flash (vídeo)', tipo: 'video', gratuito: false, semChave: false, usaChaveDe: 'gemini',
    campos: [CHAVE('Chave do AI Studio')],
    modelos: [{ id: 'gemini-omni-1.2-flash', nome: 'Gemini Omni 1.2 Flash' }, { id: 'gemini-omni-1.1-flash', nome: 'Gemini Omni 1.1 Flash (em transição)' }],
    ondePegarChave: 'https://aistudio.google.com/apikey',
    observacao: 'O Veo saiu da API do Gemini em 22/10/2026; o substituto é o Omni Flash (3 a 15 s, 9:16 ou 16:9, com áudio). Pago.',
  },

  // ------------------------------------------------------------------ Acervo (fotos e vídeos prontos)
  {
    id: 'pexels', nome: 'Pexels', tipo: 'acervo', gratuito: true, semChave: false,
    campos: [CHAVE()],
    modelos: [],
    ondePegarChave: 'https://www.pexels.com/api/',
    observacao: 'Fotos e vídeos gratuitos. Chave grátis na hora; a Pexels pede crédito ao autor quando possível.',
  },
  {
    id: 'pixabay', nome: 'Pixabay', tipo: 'acervo', gratuito: true, semChave: false,
    campos: [CHAVE()],
    modelos: [],
    ondePegarChave: 'https://pixabay.com/api/docs/',
    observacao: 'Fotos e vídeos gratuitos. A busca de vídeo não filtra por orientação: o programa filtra pelo tamanho. Baixe o arquivo (não use o link direto para sempre).',
  },

  {
    id: 'codex-imagem', nome: 'ChatGPT Imagem (sua assinatura)', tipo: 'imagem', gratuito: true, semChave: true, acesso: 'assinatura', usaChaveDe: 'codex-cli', programa: 'Codex CLI', comandoInstalar: 'npm install -g @openai/codex', instalaSozinho: true,
    campos: [],
    modelos: [{ id: '', nome: 'gpt-image-2 (pelo Codex)' }],
    ondePegarChave: 'https://learn.chatgpt.com/docs/image-generation',
    observacao: 'EXPERIMENTAL. Gera imagem com o seu plano do ChatGPT pelo Codex; cada imagem gasta de 3 a 5 vezes mais do limite que uma resposta de texto. O uso sem janela não está na documentação oficial e ainda não foi testado.',
  },
  // ------------------------------------------------------------------ Métricas
  {
    id: 'youtube-dados', nome: 'YouTube (números públicos)', tipo: 'metricas', gratuito: true, semChave: false,
    campos: [{ id: 'chave', rotulo: 'Chave da YouTube Data API v3', segredo: true }],
    modelos: [],
    ondePegarChave: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
    observacao: 'Chave gratuita do Google Cloud com a "YouTube Data API v3" ativada. Lê views, curtidas e comentários de qualquer vídeo público (10 mil unidades de cota por dia; cada atualização de até 50 vídeos gasta 1). Retenção não vem por aqui.',
  },
  {
    id: 'postiz', nome: 'Postiz (publicar nas redes)', tipo: 'publicar', gratuito: true, semChave: false,
    campos: [{ id: 'url', rotulo: 'Endereço (vazio = Postiz na nuvem)', segredo: false, padrao: '' }, { id: 'chave', rotulo: 'Chave da API pública', segredo: true }],
    modelos: [],
    ondePegarChave: 'https://docs.postiz.com/public-api/introduction',
    observacao: 'Agenda e publica no YouTube, TikTok e Instagram e traz os números dos posts. Código aberto (AGPL): rode o seu (Docker, http://localhost:4007/api) ou use a nuvem paga. A chave fica em Settings → Developers → Public API. Integração escrita pela documentação; ainda não testada com um Postiz de verdade.',
  },
  // ------------------------------------------------------------------ Agente
  {
    id: 'claude-agente', nome: 'Claude Code (agente)', tipo: 'agente', gratuito: true, semChave: true, acesso: 'assinatura', usaChaveDe: 'claude-cli', programa: 'Claude Code',
    campos: [
      { id: 'caminho', rotulo: 'Caminho do claude.exe', segredo: false, padrao: PADRAO.claude },
      { id: 'ferramentas', rotulo: 'Ferramentas liberadas', segredo: false, padrao: 'Read,Edit,Write,Glob,Grep,Bash' },
    ],
    modelos: [{ id: 'fable', nome: 'Fable 5.2 · recomendado para animar' }, { id: 'opus', nome: 'Opus 5.5' }, { id: 'sonnet', nome: 'Sonnet 5.5' }, { id: '', nome: 'Padrão da conta' }],
    ondePegarChave: 'https://claude.com/claude-code',
    observacao: 'Roda o Claude Code sem janela dentro da pasta do projeto, podendo editar arquivos e rodar comandos nela.',
  },
];

export const porId = (id) => CATALOGO.find((p) => p.id === id);

/** Acha o provedor ou lança erro claro. `tipo` opcional restringe (ex.: 'tts'). */
export function provedor(id, tipo) {
  const p = porId(id);
  if (!p || (tipo && p.tipo !== tipo)) {
    const validos = CATALOGO.filter((x) => !tipo || x.tipo === tipo).map((x) => x.id).join(', ');
    throw new Error(`Provedor ${tipo ? `de ${tipo} ` : ''}desconhecido: "${id}". Opções: ${validos}.`);
  }
  return p;
}
