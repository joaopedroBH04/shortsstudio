// Geração de imagem. Grava PNG ou JPG em `saida` (conforme a extensão), no tamanho pedido.
import { HIGGSFIELD_IMAGEM, provedor as acharProvedor } from './catalogo.mjs';
import { baixarPara, buscar, dormir, erroHttp, exigir, apagar, arquivoTemp, garantirPasta, gravarImagem, json, proporcao } from './comum.mjs';
import fs from 'node:fs/promises';
import { interacao, saidas } from './gemini.mjs';
import * as higgs from './higgsfield.mjs';
import { imagemCodex } from './assinatura.mjs'; // ChatGPT Imagem pela assinatura (Codex CLI)

// ---------------------------------------------------------------- Pollinations
async function pollinations({ modelo, prompt, largura, altura, cfg }) {
  const chave = String(cfg.chave || '').trim();
  if (chave) {
    // Com chave: API nova, compatível com OpenAI (não testado: sem chave).
    const r = await json('https://gen.pollinations.ai/v1/images/generations', {
      nome: 'Pollinations', cabecalhos: { Authorization: `Bearer ${chave}` }, timeout: 300000,
      corpo: { model: modelo || 'z-image-turbo', prompt, size: `${largura}x${altura}`, n: 1 },
    });
    return bytesDeRespostaOpenAI(r, 'Pollinations');
  }
  // Sem chave: API clássica. Área máxima de 768x768 (mantendo a proporção); depois ampliamos.
  const esc = Math.min(1, Math.sqrt((768 * 768) / (largura * altura)));
  const w = Math.max(64, Math.floor((largura * esc) / 8) * 8);
  const h = Math.max(64, Math.floor((altura * esc) / 8) * 8);
  const semente = cfg.semente ?? Math.floor(Math.random() * 1e9);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 1500))}?width=${w}&height=${h}&seed=${semente}`;
  for (let tentativa = 0; ; tentativa++) {
    const r = await buscar(url, { nome: 'Pollinations', timeout: 180000, headers: { Accept: 'image/*, application/json' } });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    const corpo = await r.text();
    // 402/429 = fora do intervalo gratuito (1 imagem a cada 45 s); 5xx = a API clássica está cheia
    // ("Retry after 10s"). Nos dois casos espera o tempo indicado e tenta de novo.
    const cheio = r.status >= 500;
    if ((r.status === 402 || r.status === 429 || cheio) && tentativa < (cheio ? 5 : 3)) {
      const espera = Math.min(Math.max(Number(r.headers.get('retry-after')) || (cheio ? 15 : 46), 5), 120);
      await dormir(espera * 1000 + 1000);
      continue;
    }
    throw erroHttp('Pollinations', r.status, corpo, r.status === 402 || r.status === 429 ? 'Limite gratuito atingido (1 imagem a cada 45 s). Espere um pouco ou cole uma chave do Pollinations em Conexões.' : undefined);
  }
}

async function bytesDeRespostaOpenAI(r, nome) {
  const item = r.data?.[0];
  if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
  if (item?.url) {
    const tmp = await arquivoTemp('.img');
    try { await baixarPara(item.url, tmp, { limiteMB: 50, nome }); return await fs.readFile(tmp); } finally { await apagar(tmp); }
  }
  throw new Error(`${nome} não devolveu imagem. Tente de novo ou troque de modelo.`);
}

// ---------------------------------------------------------------- Gemini (não testado: sem chave)
async function gemini({ modelo, prompt, largura, altura, cfg }) {
  const r = await interacao(cfg, {
    model: modelo || 'gemini-nano-banana-2.1',
    input: [{ type: 'text', text: prompt }],
    response_format: { type: 'image', aspect_ratio: proporcao(largura, altura, ['1:1', '9:16', '16:9', '3:4', '4:3', '2:3', '3:2', '4:5', '5:4']) },
  }, { timeout: 300000 });
  const img = saidas(r, 'image').pop();
  if (!img?.data) throw new Error('O Gemini não devolveu imagem (o pedido pode ter sido bloqueado pelo filtro). Reescreva o prompt.');
  return Buffer.from(img.data, 'base64');
}

// ---------------------------------------------------------------- OpenAI (não testado: sem chave)
async function openai({ modelo, prompt, largura, altura, cfg }) {
  const cabecalhos = { Authorization: `Bearer ${exigir(cfg, 'chave', 'OpenAI')}` };
  const p = largura / altura;
  const corpo = { model: modelo || 'gpt-image-2.5-flare', prompt, n: 1, size: p < 0.9 ? '1024x1536' : p > 1.1 ? '1536x1024' : '1024x1024' };
  const url = 'https://api.openai.com/v1/images/generations';
  let r;
  try { r = await json(url, { nome: 'OpenAI', cabecalhos, corpo, timeout: 300000 }); } catch (e) {
    // Se o modelo não aceitar esse tamanho, gera no padrão dele e o recorte final ajusta a proporção.
    if (e.status === 400 && /size/i.test(e.message)) { delete corpo.size; r = await json(url, { nome: 'OpenAI', cabecalhos, corpo, timeout: 300000 }); } else throw e;
  }
  return bytesDeRespostaOpenAI(r, 'OpenAI');
}

// ---------------------------------------------------------------- Higgsfield (não testado: sem chave)
async function higgsfield({ modelo, prompt, largura, altura, cfg, onProgresso }) {
  const id = modelo || 'z-image/turbo';
  const info = HIGGSFIELD_IMAGEM[id] || {};
  const corpo = { prompt: info.maxPrompt ? prompt.slice(0, info.maxPrompt) : prompt };
  // Só manda os campos que a documentação daquele modelo aceita; modelo digitado à mão vai só com o prompt.
  if (info.proporcoes) corpo.aspect_ratio = proporcao(largura, altura, info.proporcoes);
  if (info.resolucao) corpo.resolution = info.resolucao;
  const fim = await higgs.gerar(cfg, id, corpo, { onProgresso, limiteMin: 10 });
  const url = fim.images?.[0]?.url;
  if (!url) throw new Error('O Higgsfield terminou sem devolver imagem.');
  const tmp = await arquivoTemp('.img');
  try { await baixarPara(url, tmp, { limiteMB: 50, nome: 'Higgsfield' }); return await fs.readFile(tmp); } finally { await apagar(tmp); }
}

const MOTORES = { 'codex-imagem': (o) => imagemCodex(o), pollinations, 'gemini-imagem': gemini, 'openai-imagem': openai, 'higgsfield-imagem': higgsfield };

/**
 * Gera uma imagem e grava em `saida` (.png ou .jpg), recortada/ampliada para largura x altura.
 * -> { arquivo }
 */
export async function imagem({ provedor, modelo, prompt, largura = 1080, altura = 1920, saida, cfg = {}, onProgresso, referencia } = {}) {
  const id = provedor === 'higgsfield' ? 'higgsfield-imagem' : provedor;
  acharProvedor(id, 'imagem');
  const texto = String(prompt || '').trim();
  if (!texto) throw new Error('Prompt vazio para a imagem.');
  if (!saida) throw new Error('Faltou o caminho de saída da imagem.');
  largura = Math.round(Number(largura) || 1080); altura = Math.round(Number(altura) || 1920);
  await garantirPasta(saida);
  const bytes = await MOTORES[id]({ modelo, prompt: texto, largura, altura, cfg, onProgresso, referencia });
  return gravarImagem(bytes, saida, { largura, altura });
}

export async function modelosPollinationsImagem() {
  const r = await json('https://image.pollinations.ai/models', { nome: 'Pollinations', timeout: 20000 });
  return (Array.isArray(r) ? r : []).map((m) => ({ id: typeof m === 'string' ? m : m.name, nome: typeof m === 'string' ? m : m.description || m.name }));
}
