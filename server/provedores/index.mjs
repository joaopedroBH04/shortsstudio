// Camada de provedores do ShortsStudio: uma porta só para LLM, voz, imagem, vídeo, acervo, tempos e agente.
//
// `cfg` é sempre o objeto que o usuário preencheu em Conexões para aquele provedor. Para provedores
// com `usaChaveDe` no CATALOGO (ex.: gemini-tts usa a chave de gemini), passe o cfg do provedor dono
// da chave (pode mesclar: { ...cfgDoDono, ...cfgProprio }).
import { acervo, baixar, conferirAcervo } from './acervo.mjs';
import { agente } from './agente.mjs';
import { ASSINATURAS, conferirAssinatura, entrar, instalar, modelosAgy } from './assinatura.mjs';
import { CATALOGO, HIGGSFIELD_IMAGEM, HIGGSFIELD_VIDEO, provedor as acharProvedor } from './catalogo.mjs';
import { PADRAO, existe, json } from './comum.mjs';
import { listarModelos as modelosGemini, tipoDoModelo } from './gemini.mjs';
import * as higgs from './higgsfield.mjs';
import { imagem, modelosPollinationsImagem } from './imagem.mjs';
import { COMPATIVEIS, conferirOpenRouter, llm, modelosCompativel } from './llm.mjs';
import { desligarMotor } from './motor.mjs';
import { modelosEleven, tts, vozes, vozesEdge, vozesEleven, vozesPiper } from './tts.mjs';
import { video } from './video.mjs';
import { tempos } from './whisper.mjs';

export { entrar, instalar };
export { CATALOGO, acervo, agente, baixar, desligarMotor, imagem, llm, tempos, tts, video, vozes };

const reserva = (id) => acharProvedor(id).modelos;

/**
 * Lista de modelos ao vivo, quando o serviço tem listagem; senão (ou se falhar) devolve a do CATALOGO.
 * -> [{ id, nome }]
 */
export async function modelos(id, cfg = {}) {
  const p = acharProvedor(id);
  try {
    let lista = null;
    if (id === 'agy-cli') {
      const vivos = await modelosAgy(cfg);
      lista = vivos.length ? [{ id: '', nome: 'Padrão da conta' }, ...vivos] : null;
    } else if (id.startsWith('gemini')) {
      lista = (await modelosGemini(cfg)).filter((m) => tipoDoModelo(m.id) === p.tipo);
    } else if (id === 'openrouter') {
      // A lista do OpenRouter é pública. Gratuitos (:free) primeiro, depois os mais novos.
      const r = await json('https://openrouter.ai/api/v1/models', { nome: 'OpenRouter', timeout: 30000 });
      lista = (r.data || [])
        .filter((m) => (m.architecture?.output_modalities || ['text']).includes('text') && !/:batch$/.test(m.id))
        .sort((a, b) => (/:free$|\/free$/.test(b.id) - /:free$|\/free$/.test(a.id)) || (b.created || 0) - (a.created || 0))
        .map((m) => ({ id: m.id, nome: m.name || m.id }));
    } else if (id === 'cerebras' || id === 'mistral') {
      lista = (await modelosCompativel(id, cfg)).filter((m) => !/embed|moderation|ocr|tts|voxtral|whisper/i.test(m.id)).map(({ id: mid, nome }) => ({ id: mid, nome }));
    } else if (id === 'openai' || id === 'groq' || id === 'compativel') {
      lista = (await modelosCompativel(id, cfg)).filter((m) => {
        if (id === 'compativel') return true;
        if (id === 'groq') return !/whisper|guard|orpheus|tts|safeguard/i.test(m.id);
        return /^(gpt-|o\d|chatgpt)/.test(m.id) && !/image|tts|audio|realtime|live|transcribe|embedding|search|moderation/i.test(m.id);
      }).map(({ id: mid, nome }) => ({ id: mid, nome }));
    } else if (id === 'openai-imagem' || id === 'openai-tts') {
      const re = id === 'openai-imagem' ? /image/i : /tts/i;
      lista = (await modelosCompativel('openai', cfg)).filter((m) => re.test(m.id)).map(({ id: mid, nome }) => ({ id: mid, nome }));
    } else if (id === 'elevenlabs') {
      lista = await modelosEleven(cfg);
    } else if (id.startsWith('pollinations') && String(cfg.chave || '').trim()) {
      // Com chave: catálogo completo da API nova (a lista é pública).
      const r = await json('https://gen.pollinations.ai/v1/models', { nome: 'Pollinations', timeout: 30000 });
      const cat = id === 'pollinations' ? 'image' : 'text';
      lista = (r.data || []).filter((m) => m.category === cat).map((m) => ({ id: m.id, nome: m.title || m.id }));
    } else if (id === 'pollinations-texto') {
      const r = await json('https://text.pollinations.ai/models', { nome: 'Pollinations', timeout: 20000 });
      lista = (Array.isArray(r) ? r : []).map((m) => ({ id: m.name, nome: m.description || m.name }));
    }
    // 'pollinations' (imagem) sem chave tem um modelo só: fica o "Padrão gratuito" do catálogo.
    return lista && lista.length ? lista : reserva(id);
  } catch {
    return reserva(id);
  }
}

/**
 * Confere se o provedor está pronto para uso (chave válida, programa instalado...). Nunca lança.
 * -> { ok, detalhe }
 */
export async function testar(id, cfg = {}) {
  try {
    const p = acharProvedor(id);
    // Assinaturas: confere instalação e login sem gastar o plano; diz o que falta (instalar ou entrar).
    if (id in ASSINATURAS) return await conferirAssinatura(id, cfg);
    let detalhe;
    if (id.startsWith('gemini')) {
      const n = (await modelosGemini(cfg)).filter((m) => tipoDoModelo(m.id) === p.tipo).length;
      detalhe = `Chave aceita. ${n} modelos deste tipo disponíveis.`;
    } else if (id === 'openrouter') {
      detalhe = `OpenRouter: ${await conferirOpenRouter(cfg)}.`;
    } else if (id in COMPATIVEIS || id === 'openai-tts' || id === 'openai-imagem') {
      const base = id in COMPATIVEIS ? id : 'openai';
      const n = (await modelosCompativel(base, cfg)).length;
      detalhe = id === 'compativel' ? `Servidor respondeu com ${n} modelo(s).` : `Chave aceita (${n} modelos na conta).`;
      if (id === 'compativel' && !n) return { ok: false, detalhe: 'O servidor respondeu, mas não tem nenhum modelo. No Ollama, baixe um com "ollama pull <modelo>".' };
    } else if (id === 'pollinations-texto') {
      const r = await json('https://text.pollinations.ai/models', { nome: 'Pollinations', timeout: 20000 });
      detalhe = `No ar (${(r[0]?.description || 'modelo gratuito')}). Sem chave: 1 pedido a cada 45 s.`;
    } else if (id === 'pollinations') {
      await modelosPollinationsImagem();
      detalhe = 'No ar. Sem chave: 1 imagem a cada 45 s.';
    } else if (id === 'kokoro') {
      const py = String(cfg.python || '').trim() || PADRAO.pyKokoro;
      if (!(await existe(py))) return { ok: false, detalhe: `Python do Kokoro não encontrado em ${py}.` };
      if (!(await existe(PADRAO.hfHome))) return { ok: false, detalhe: `Pasta de modelos não encontrada em ${PADRAO.hfHome}.` };
      detalhe = 'Instalado. A primeira fala demora mais de 1 minuto para carregar.';
    } else if (id === 'edge') {
      const v = await vozesEdge();
      detalhe = `No ar. ${v.filter((x) => x.idioma === 'pt-BR').length} vozes pt-BR (${v.length} no total).`;
    } else if (id === 'piper') {
      const v = await vozesPiper(cfg);
      if (!v.length) return { ok: false, detalhe: `Nenhuma voz .onnx em ${String(cfg.pasta || '').trim() || PADRAO.piperVozes}. Baixe em huggingface.co/rhasspy/piper-voices.` };
      if (!(await existe(PADRAO.pyStudio))) return { ok: false, detalhe: `Ambiente Python não encontrado em ${PADRAO.pyStudio}.` };
      detalhe = `Instalado. Vozes: ${v.map((x) => x.id).join(', ')}.`;
    } else if (id === 'elevenlabs') {
      detalhe = `Chave aceita. ${(await vozesEleven(cfg)).length} vozes na conta.`;
    } else if (id === 'higgsfield' || id === 'higgsfield-imagem') {
      detalhe = `Higgsfield: ${await higgs.conferir(cfg)}. ${Object.keys(id === 'higgsfield' ? HIGGSFIELD_VIDEO : HIGGSFIELD_IMAGEM).length} modelos no catálogo.`;
    } else if (id === 'postiz') {
      const m = await import('../postiz.mjs');
      detalhe = (await m.testar(cfg)).detalhe;
    } else if (id === 'youtube-dados') {
      const m = await import('../metricas.mjs');
      detalhe = (await m.testarChave(String(cfg.chave || '').trim())).detalhe;
    } else if (id === 'pexels' || id === 'pixabay') {
      detalhe = `${p.nome}: ${await conferirAcervo(id, cfg)}.`;
    } else {
      detalhe = 'Sem teste automático para este provedor.';
    }
    return { ok: true, detalhe };
  } catch (e) {
    return { ok: false, detalhe: e.message };
  }
}
