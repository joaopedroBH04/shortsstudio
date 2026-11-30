// Geração de vídeo (texto→vídeo e imagem→vídeo). Grava MP4 em `saida`.
// NÃO TESTADO de verdade (os dois provedores são pagos e não há chave): conforme a documentação oficial.
import fs from 'node:fs/promises';
import { HIGGSFIELD_VIDEO, provedor as acharProvedor } from './catalogo.mjs';
import { baixarPara, existe, garantirPasta, mimeDe, proporcao } from './comum.mjs';
import { interacao, saidas } from './gemini.mjs';
import * as higgs from './higgsfield.mjs';

/** Ajusta a duração pedida ao que o modelo aceita. */
function ajustarDuracao(seg, regra) {
  if (!regra) return undefined;
  const d = Math.round(Number(seg) || 5);
  if (regra.valores) return regra.valores.reduce((m, v) => (Math.abs(v - d) < Math.abs(m - d) ? v : m), regra.valores[0]);
  return Math.min(regra.max, Math.max(regra.min, d));
}

async function higgsfield({ modelo, prompt, imagem, duracao, largura, altura, saida, cfg, onProgresso }) {
  let id = String(modelo || '').trim();
  if (!id) id = imagem ? 'kling-video/v3.0-turbo/image-to-video' : 'kling-video/v3.0/std/text-to-video';
  const info = HIGGSFIELD_VIDEO[id] || { imagem: /image-to-video/.test(id) };
  if (info.imagem && !imagem) throw new Error('Este modelo do Higgsfield anima uma imagem: informe a imagem da cena ou escolha um modelo texto→vídeo.');
  if (!info.imagem && imagem && HIGGSFIELD_VIDEO[id]) throw new Error('Este modelo do Higgsfield é texto→vídeo e ignora imagem. Escolha um modelo imagem→vídeo.');
  const corpo = { prompt, ...(info.extras || {}) };
  if (info.imagem) {
    onProgresso?.({ estado: 'enviando', mensagem: 'Enviando a imagem ao Higgsfield' });
    corpo.image_url = await higgs.subirArquivo(cfg, imagem);
  }
  const d = ajustarDuracao(duracao, info.duracao);
  if (d) corpo.duration = d;
  if (info.resolucao) corpo.resolution = info.resolucao;
  if (info.proporcoes) corpo.aspect_ratio = proporcao(largura, altura, info.proporcoes);
  const fim = await higgs.gerar(cfg, id, corpo, { onProgresso, limiteMin: 30 });
  const url = fim.video?.url;
  if (!url) throw new Error('O Higgsfield terminou sem devolver vídeo.');
  onProgresso?.({ estado: 'baixando', mensagem: 'Baixando o vídeo' });
  await baixarPara(url, saida, { limiteMB: 500, nome: 'Higgsfield' });
  return { arquivo: saida };
}

// Gemini Omni Flash: uma chamada só; o vídeo volta em base64 dentro da resposta.
async function gemini({ modelo, prompt, imagem, duracao, largura, altura, saida, cfg, onProgresso }) {
  let input = prompt;
  if (imagem) {
    if (!(await existe(imagem))) throw new Error(`Imagem de entrada não encontrada: ${imagem}`);
    input = [{ type: 'image', data: (await fs.readFile(imagem)).toString('base64'), mime_type: mimeDe(imagem) }, { type: 'text', text: prompt }];
  }
  const d = Math.min(15, Math.max(3, Math.round(Number(duracao) || 8)));
  onProgresso?.({ estado: 'gerando', mensagem: 'Gemini Omni: gerando o vídeo (pode levar alguns minutos)' });
  const r = await interacao(cfg, {
    model: modelo || 'gemini-omni-1.2-flash',
    input,
    response_format: { type: 'video', aspect_ratio: proporcao(largura, altura, ['9:16', '16:9']), duration: `${d}s` },
  }, { timeout: 15 * 60 * 1000 });
  const v = saidas(r, 'video').pop();
  if (!v?.data) throw new Error('O Gemini não devolveu vídeo (o pedido pode ter sido bloqueado pelo filtro). Reescreva o prompt.');
  await fs.writeFile(saida, Buffer.from(v.data, 'base64'));
  return { arquivo: saida };
}

/**
 * Gera um vídeo. `imagem` (caminho local ou URL) é opcional: com ela, imagem→vídeo.
 * onProgresso({ estado, mensagem, segundos? })   -> { arquivo }
 * Extras aceitos: largura/altura (padrão 1080x1920) para escolher a proporção.
 */
export async function video({ provedor, modelo, prompt, imagem, duracao = 5, saida, cfg = {}, onProgresso, largura = 1080, altura = 1920 } = {}) {
  acharProvedor(provedor, 'video');
  const texto = String(prompt || '').trim();
  if (!texto) throw new Error('Prompt vazio para o vídeo.');
  if (!saida) throw new Error('Faltou o caminho de saída do vídeo.');
  await garantirPasta(saida);
  const avisar = (p) => { try { onProgresso?.(p); } catch { /* o aviso não pode derrubar a geração */ } };
  const args = { modelo, prompt: texto, imagem, duracao, largura, altura, saida, cfg, onProgresso: avisar };
  const r = provedor === 'higgsfield' ? await higgsfield(args) : await gemini(args);
  avisar({ estado: 'pronto', mensagem: 'Vídeo pronto' });
  return r;
}
