// Biblioteca de cenas: um cartão por estilo (animação por código e imagens geradas), com prévia,
// o prompt do estilo, tempo e tokens médios e "Usar esse estilo".
// As prévias são imagens prontas em web/cenas-previas/<id>.jpg, geradas uma vez por um gerador de imagem
// grátis (Pollinations) com a MESMA cena para todos os estilos, para dar para comparar lado a lado.
// Para os estilos de animação a prévia é aproximada: o vídeo final é desenhado por código.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerJson } from './util.mjs';
import { ESTILOS_AGENTE, ESTILOS_IMAGEM, CONSUMO_ESTILO, CONSUMO_PADRAO, CONSUMO_MODOS } from './estilos.mjs';
import { criarTarefa, provedores, cfgDe } from './gerar.mjs';

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'cenas-previas');
const CENA = 'a girl in a yellow raincoat walking her small dog down a street of a little town at sunset, vertical composition, no text';

// Como cada estilo de animação "parece", para a prévia (em inglês, para o gerador de imagem).
const VISUAL = {
  papercraft: 'handcrafted pop-up book papercraft diorama, printed cardstock pieces with thin cut edges folding up from a paper ground, soft layered shadows, tilt-shift macro lens',
  bonecos2d: 'flat 2D cartoon characters with simple bean shapes and thick outlines, clean vector background, warm storybook colors',
  mundo3d: 'flat 2D cartoon cards standing inside a painted 3D world, depth of field, gliding camera feel',
  canvas: 'procedural canvas illustration, cut paper and riso print texture, limited palette, calm motion design look',
  tracado: 'thin black ink line art on cream paper, hand drawn doodle, minimal crosshatching',
  cartoon3d: 'flat bean-head cartoon characters with ink outlines in a colourful painted 3D town with black ink lines, saturated sky, depth of field',
  remotion: 'clean modern motion graphics frame, bold typography shapes, flat colors, smooth gradients, UI-like cards',
  explicativo: 'clean explainer video frame, flat vector icons and labels, simple diagram layout, light background',
  matematica: 'mathematical animation look, dark background, glowing geometric shapes and graphs, crisp white lines',
  palitoLinha: 'minimal stick figure drawn with thin black lines on white background, simple props',
  palitoRetro: 'stick figure on an old CRT television screen, scanlines, warm retro colors, VHS look',
  palitoPixel: 'pixel art stick figure on a small pixel theatre stage, 32x32 pixel sprites, limited palette',
  anidoodle: 'code-drawn illustration, playful doodle style with bold shapes and textured fills',
  zach3d: 'cute 3D cartoon explainer render, soft clay-like characters, bright studio lighting, "what if" scenario',
  palitoCartoon: 'colorful cartoon stick figures with round heads and expressive faces, bright flat background',
  tresRealista: 'cinematic realistic 3D render, physically based materials, soft shadows, light fog, depth of field, golden hour',
  tresLowpoly: 'low poly 3D render, faceted flat shaded geometry, pastel palette, soft lighting',
  tresPixel: '2.5D MMORPG look: isometric 3D world with pixelated textures and 2D pixel art sprite characters standing as billboards',
  tresPalito: '3D stick figure with white sphere head and thin dark cylinder limbs in a simple 3D world with outlines',
  tresVoxel: 'voxel art 3D render, everything made of cubes, warm side light, blocky clouds',
  tresToon: 'cel shaded 3D toon render, thick black outlines, saturated colors, three-tone shading',
};

function itens() {
  const ag = ESTILOS_AGENTE.map((e) => ({
    id: e.id, modo: 'codigo', grupo: e.grupo || 'Estilos da casa', nome: e.nome, resumo: e.resumo,
    prompt: e.instrucao || `${e.resumo}\n\nUsa a skill: ${(e.requisitos || []).filter((r) => r.startsWith('skill:')).map((r) => r.slice(6)).join(', ') || e.id}. Visual: ${VISUAL[e.id] || ''}`, consumo: CONSUMO_ESTILO[e.id] || CONSUMO_PADRAO, previaPrompt: `${CENA}, ${VISUAL[e.id] || e.resumo}`,
  }));
  const im = ESTILOS_IMAGEM.map((e) => ({
    id: 'img-' + e.id, estilo: e.id, modo: 'imagens', grupo: 'Imagens geradas', nome: e.nome, resumo: 'Uma imagem por frase, com a câmera passeando sobre ela. Rápido e barato.',
    prompt: e.prefixo, consumo: { ...CONSUMO_MODOS.imagens, tags: ['mais rápido', 'econômico'] }, previaPrompt: `${e.prefixo}, ${CENA}`,
  }));
  return [...ag, ...im];
}

async function existe(f) { try { await fsp.access(f); return true; } catch { return false; } }

export async function listar() {
  const l = itens();
  for (const i of l) i.previa = (await existe(path.join(PASTA, i.id + '.jpg'))) ? `/cenas-previas/${i.id}.jpg` : null;
  return { itens: l, cena: 'Uma menina de capa amarela passeando com o cachorro numa rua ao pôr do sol (a mesma cena em todos os estilos, para comparar).' };
}

/** Gera as prévias que faltam (ou as escolhidas). Gerador grátis por padrão. */
function gerarPrevias({ ids, provedor = 'pollinations', modelo, refazer = false }) {
  return criarTarefa('Gerar prévias da biblioteca de cenas', async ({ log, progresso, tarefa }) => {
    await fsp.mkdir(PASTA, { recursive: true });
    let alvo = itens().filter((i) => !ids?.length || ids.includes(i.id));
    if (!refazer) { const falta = []; for (const i of alvo) if (!(await existe(path.join(PASTA, i.id + '.jpg')))) falta.push(i); alvo = falta; }
    if (!alvo.length) { log('Todas as prévias já existem.'); return { feitas: 0 }; }
    const P = await provedores(); const cfg = await cfgDe(provedor);
    let feitas = 0; const erros = [];
    for (const [n, i] of alvo.entries()) {
      if (tarefa?.cancelada) break;
      progresso(n / alvo.length, `${n + 1}/${alvo.length} · ${i.nome}`);
      const saida = path.join(PASTA, i.id + '.jpg');
      try {
        const r = await P.imagem({ provedor, modelo, prompt: i.previaPrompt, largura: 576, altura: 1024, saida, cfg });
        if (r?.arquivo && r.arquivo !== saida) await fsp.copyFile(r.arquivo, saida);
        feitas++; log(`✓ ${i.nome}`);
      } catch (e) { erros.push(i.nome); log(`✗ ${i.nome}: ${e.message}`); }
    }
    progresso(1, 'Pronto');
    return { feitas, erros };
  });
}

export async function api(p, M, q, req) {
  if (p[0] !== 'cenas') return undefined;
  if (p.length === 1 && M === 'GET') return listar();
  if (p[1] === 'previas' && M === 'POST') return gerarPrevias(await lerJson(req));
  return undefined;
}
