// Biblioteca de sons (tela Sons): efeitos e músicas LIVRES DE DIREITOS para montar os vídeos.
// Os arquivos ficam em sons/ na raiz do programa e o catálogo em sons/indice.json.
// Origem de cada som: importado deste PC (com a licença escrita), gerado aqui pelo ffmpeg ou enviado pelo usuário.
//   GET    /api/sons                    catálogo { sons, categorias }
//   GET    /api/sons/arquivo/<id>       o áudio (com Range)
//   POST   /api/sons/enviar?nome=&categoria=&licenca=&credito=&tags=   corpo = arquivo (licença obrigatória)
//   POST   /api/sons/<id>/usar {projeto}   copia para projetos/<id>/midia/ e acrescenta em projeto.midia
//   PUT    /api/sons/<id>               muda nome/categoria/tags/crédito (só os enviados)
//   DELETE /api/sons/<id>               apaga um som enviado
//   POST   /api/sons/preparar           importa e gera a biblioteca inicial (o que faltar)
// Linha de comando: node server/sons.mjs --preparar
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RAIZ, novoId, nomeSeguro, rodar, sondar, RESPONDIDO } from './util.mjs';
import * as projetos from './projetos.mjs';

export const PASTA_SONS = path.join(RAIZ, 'sons');
const INDICE = path.join(PASTA_SONS, 'indice.json');
export const CATEGORIAS = ['Efeitos', 'Músicas', 'Ambiente', 'Transição/whoosh', 'Impacto', 'UI/clique', 'Natureza', 'Terror', 'Comédia'];
const EXT_OK = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac']);
const TIPOS = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac' };
const ID_OK = /^[a-z0-9-]{3,48}$/;
const LIC_GERADO = 'Gerado pelo ShortsStudio, uso livre';

// ---------------------------------------------------------------- índice
async function ler() {
  try { const d = JSON.parse(await fsp.readFile(INDICE, 'utf8')); return { versao: 1, sons: [], ...d }; } catch { return { versao: 1, sons: [] }; }
}
async function gravar(d) {
  await fsp.mkdir(PASTA_SONS, { recursive: true });
  const tmp = INDICE + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(d, null, 1));
  await fsp.rename(tmp, INDICE);
}
function arquivoDe(som) {
  const alvo = path.resolve(PASTA_SONS, String(som.arquivo || ''));
  if (!alvo.startsWith(PASTA_SONS + path.sep)) throw new Error('Caminho de som inválido');
  return alvo;
}
async function achar(id) {
  if (!ID_OK.test(String(id || ''))) throw new Error('Som inválido');
  const d = await ler();
  const s = d.sons.find((x) => x.id === id);
  if (!s) throw new Error('Som não encontrado');
  return { d, s };
}

// ---------------------------------------------------------------- análise
/** Pico de 64 fatias do áudio (0 a 1), para a tela desenhar a onda. */
function onda(arquivo, fatias = 64) {
  return new Promise((resolve) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-i', arquivo, '-ac', '1', '-ar', '6000', '-f', 's16le', '-'], { windowsHide: true });
    const partes = [];
    p.stdout.on('data', (b) => partes.push(b));
    p.on('error', () => resolve([]));
    p.on('close', () => {
      const buf = Buffer.concat(partes);
      const n = Math.floor(buf.length / 2);
      if (!n) return resolve([]);
      const passo = Math.max(1, Math.floor(n / fatias)), picos = [];
      for (let f = 0; f < fatias; f++) {
        let m = 0;
        for (let i = f * passo; i < Math.min(n, (f + 1) * passo); i++) m = Math.max(m, Math.abs(buf.readInt16LE(i * 2)));
        picos.push(m / 32768);
      }
      const max = Math.max(0.0001, ...picos);
      resolve(picos.map((v) => Math.round((v / max) * 100) / 100));
    });
  });
}

async function catalogar(arquivoAbs, dados) {
  let info = await sondar(arquivoAbs);
  if (info.tipo !== 'audio' && !info.temAudio) throw new Error('O arquivo não tem áudio');
  if (info.tipo !== 'audio') {
    // MP3/M4A com capa embutida: o ffprobe vê a capa como vídeo. Tira a capa (o áudio é copiado sem recodificar).
    const tmp = arquivoAbs + '.semcapa' + path.extname(arquivoAbs);
    const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-i', arquivoAbs, '-map', '0:a', '-c', 'copy', '-map_metadata', '0', tmp]);
    if (r.codigo !== 0) { await fsp.rm(tmp, { force: true }); throw new Error('Não consegui separar o áudio do arquivo.'); }
    await fsp.rename(tmp, arquivoAbs);
    info = await sondar(arquivoAbs);
  }
  return { ...dados, duracao: Math.round(info.duracao * 100) / 100, onda: await onda(arquivoAbs), arquivo: path.basename(arquivoAbs), criado: Date.now() };
}

// ---------------------------------------------------------------- biblioteca inicial
const CUCA = 'F:\\pure\\ShortsAnimados\\public\\cuca\\som';
const CREDITO_CUCA = 'Arquivos da biblioteca de áudio do Stickman Video Director (github.com/kaomei/stickman-video-director), que registra a origem e a licença de cada um; ver F:\\pure\\ShortsAnimados\\public\\cuca\\som\\CREDITOS.md.';
const CC0 = 'CC0 (domínio público), sem crédito obrigatório';
const IMPORTADOS = [
  // [origem, id, nome, categoria, tags, licença, crédito, crédito obrigatório?]
  [`${CUCA}\\bgm-classic-horror-1.mp3`, 'classic-horror-1', 'Classic Horror 1 (Kevin MacLeod)', 'Músicas', ['terror', 'suspense', 'trilha', 'piano'], 'CC BY 4.0 (creativecommons.org/licenses/by/4.0)',
    '"Classic Horror 1" Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0 License\nhttp://creativecommons.org/licenses/by/4.0/', true],
  [`${CUCA}\\Cloth_01.wav`, 'tecido-1', 'Tecido (roupa) 1', 'Efeitos', ['roupa', 'movimento', 'tecido'], CC0, 'OwlishMedia, "202 More Sound Effects" (CC0)'],
  [`${CUCA}\\Cloth_03.wav`, 'tecido-2', 'Tecido (roupa) 2', 'Efeitos', ['roupa', 'movimento', 'tecido'], CC0, 'OwlishMedia, "202 More Sound Effects" (CC0)'],
  [`${CUCA}\\birds-isaiah658_0.ogg`, 'passaros', 'Pássaros ao fundo', 'Natureza', ['pássaros', 'manhã', 'ambiente', 'floresta'], CC0, 'isaiah658, "Ambient Bird Sounds" (CC0)'],
  [`${CUCA}\\creak1.ogg`, 'rangido-1', 'Rangido de madeira 1', 'Terror', ['madeira', 'porta', 'suspense'], CC0, 'Kenney, "RPG Audio" (CC0)'],
  [`${CUCA}\\creak2.ogg`, 'rangido-2', 'Rangido de madeira 2', 'Terror', ['madeira', 'porta', 'suspense'], CC0, 'Kenney, "RPG Audio" (CC0)'],
  [`${CUCA}\\doorOpen_2.ogg`, 'porta-abrindo', 'Porta abrindo', 'Efeitos', ['porta', 'casa'], CC0, 'Kenney, "RPG Audio" (CC0)'],
  [`${CUCA}\\doorClose_1.ogg`, 'porta-fechando', 'Porta fechando', 'Efeitos', ['porta', 'casa', 'batida'], CC0, 'Kenney, "RPG Audio" (CC0)'],
  [`${CUCA}\\footstep_wood_000.ogg`, 'passo-madeira-1', 'Passo em madeira 1', 'Efeitos', ['passos', 'madeira'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\footstep_wood_002.ogg`, 'passo-madeira-2', 'Passo em madeira 2', 'Efeitos', ['passos', 'madeira'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\footstep_wood_004.ogg`, 'passo-madeira-3', 'Passo em madeira 3', 'Efeitos', ['passos', 'madeira'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\impactWood_heavy_000.ogg`, 'impacto-madeira-pesado-1', 'Impacto pesado em madeira 1', 'Impacto', ['batida', 'madeira', 'queda'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\impactWood_heavy_002.ogg`, 'impacto-madeira-pesado-2', 'Impacto pesado em madeira 2', 'Impacto', ['batida', 'madeira', 'queda'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\impactWood_heavy_004.ogg`, 'impacto-madeira-pesado-3', 'Impacto pesado em madeira 3', 'Impacto', ['batida', 'madeira', 'queda'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\impactWood_medium_000.ogg`, 'impacto-madeira-medio-1', 'Impacto médio em madeira 1', 'Impacto', ['batida', 'madeira'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\impactWood_medium_002.ogg`, 'impacto-madeira-medio-2', 'Impacto médio em madeira 2', 'Impacto', ['batida', 'madeira'], CC0, 'Kenney, "Impact Sounds" (CC0)'],
  [`${CUCA}\\switch_002.ogg`, 'interruptor', 'Interruptor', 'UI/clique', ['clique', 'botão', 'luz'], CC0, 'Kenney, "Interface Sounds" (CC0)'],
  // Trilha do vídeo "Caramelo e o pombo", composta por código no próprio projeto (trilha.cjs: "nenhum arquivo de som de terceiros").
  ['F:\\pure\\RicksClips\\ricksclips-style\\projects\\caramelo\\som\\musica.wav', 'trilha-caramelo', 'Trilha alegre (Caramelo e o pombo)', 'Músicas', ['alegre', 'comédia', 'pizzicato', 'marimba', 'infantil'],
    'Composta por código no projeto Caramelo (RicksClips), uso livre', 'Composta por código em F:\\pure\\RicksClips\\ricksclips-style\\projects\\caramelo\\trilha.cjs; sem som de terceiros. Convertida para MP3.', false, 'mp3'],
];

// Efeitos sintetizados pelo ffmpeg (lavfi): ruído filtrado, senoides e envelopes. [id, nome, categoria, tags, duração, fonte, filtros]
const R = '(2*random(0)-1)'; // ruído branco dentro do aevalsrc
const GERADOS = [
  ['whoosh-rapido', 'Whoosh rápido', 'Transição/whoosh', ['whoosh', 'corte', 'passagem'], 0.55, `anoisesrc=d=0.55:c=pink:a=0.9:r=48000`, `highpass=f=350,lowpass=f=5000,volume='pow(sin(PI*t/0.55),3)':eval=frame,flanger=delay=2:depth=6:speed=1.6`],
  ['whoosh-longo', 'Whoosh longo', 'Transição/whoosh', ['whoosh', 'passagem', 'vento'], 1.4, `anoisesrc=d=1.4:c=pink:a=0.9:r=48000`, `highpass=f=200,lowpass=f=3200,volume='pow(sin(PI*pow(t/1.4,0.7)),2)':eval=frame,flanger=delay=4:depth=8:speed=0.7,aecho=0.8:0.5:60:0.25`],
  ['swoosh-agudo', 'Swoosh agudo', 'Transição/whoosh', ['whoosh', 'texto', 'entrada'], 0.4, `anoisesrc=d=0.4:c=white:a=0.8:r=48000`, `highpass=f=1800,lowpass=f=9000,volume='pow(sin(PI*t/0.4),2)*exp(-t*2)':eval=frame`],
  ['riser', 'Riser (subida de tensão)', 'Transição/whoosh', ['riser', 'tensão', 'subida', 'antes da virada'], 3.0,
    `aevalsrc='0.35*sin(2*PI*(180*t+260*t*t))*t/3+0.25*sin(2*PI*(90*t+130*t*t))*t/3+0.3*${R}*pow(t/3,2)':s=48000:d=3`, `highpass=f=120,aecho=0.8:0.6:90:0.3,afade=t=out:st=2.85:d=0.15`],
  ['pop', 'Pop', 'UI/clique', ['pop', 'bolha', 'aparecer', 'comédia'], 0.22, `aevalsrc='sin(2*PI*(500*t+1600*(1-exp(-t*45))/45))*exp(-t*28)':s=48000:d=0.22`, `afade=t=in:d=0.002`],
  ['pop-duplo', 'Pop duplo', 'UI/clique', ['pop', 'aparecer', 'lista'], 0.4,
    `aevalsrc='sin(2*PI*(520*t+1500*(1-exp(-t*45))/45))*exp(-t*30)+gt(t,0.16)*sin(2*PI*(700*(t-0.16)+1800*(1-exp(-(t-0.16)*45))/45))*exp(-(t-0.16)*30)':s=48000:d=0.4`, `afade=t=in:d=0.002`],
  ['clique', 'Clique', 'UI/clique', ['clique', 'botão', 'interface'], 0.08, `aevalsrc='(0.6*sin(2*PI*2400*t)+0.5*${R})*exp(-t*260)':s=48000:d=0.08`, `highpass=f=900`],
  ['clique-suave', 'Clique suave', 'UI/clique', ['clique', 'tecla', 'interface'], 0.1, `aevalsrc='(0.7*sin(2*PI*1200*t)+0.25*${R})*exp(-t*160)':s=48000:d=0.1`, `lowpass=f=4000`],
  ['tic-tac', 'Tique-taque de relógio', 'Efeitos', ['relógio', 'tempo', 'espera', 'suspense'], 4.0,
    `aevalsrc='(sin(2*PI*(3000-800*gte(mod(t,1),0.5))*t)+0.4*${R})*exp(-mod(t,0.5)*220)':s=48000:d=4`, `highpass=f=700`],
  ['impacto-grave', 'Impacto grave', 'Impacto', ['impacto', 'grave', 'revelação', 'queda'], 1.6,
    `aevalsrc='0.9*sin(2*PI*(42*t+110*(1-exp(-t*14))/14))*exp(-t*3.2)+0.5*${R}*exp(-t*22)':s=48000:d=1.6`, `lowpass=f=1800,aecho=0.8:0.4:70:0.2`],
  ['boom-cinematico', 'Boom cinematográfico', 'Impacto', ['boom', 'trailer', 'impacto', 'título'], 3.2,
    `aevalsrc='0.9*sin(2*PI*(36*t+90*(1-exp(-t*9))/9))*exp(-t*1.6)+0.45*${R}*exp(-t*9)':s=48000:d=3.2`, `lowpass=f=1200,aecho=0.85:0.7:120|260:0.35|0.2,afade=t=out:st=2.6:d=0.6`],
  ['soco', 'Soco / pancada', 'Impacto', ['soco', 'pancada', 'comédia', 'luta'], 0.35,
    `aevalsrc='0.8*sin(2*PI*(80*t+220*(1-exp(-t*30))/30))*exp(-t*14)+0.7*${R}*exp(-t*40)':s=48000:d=0.35`, `lowpass=f=3000`],
  ['ding', 'Ding', 'UI/clique', ['ding', 'sino', 'acerto', 'ideia'], 1.6,
    `aevalsrc='0.6*sin(2*PI*1318*t)*exp(-t*3)+0.3*sin(2*PI*1318*2.76*t)*exp(-t*7)+0.15*sin(2*PI*1318*5.4*t)*exp(-t*12)':s=48000:d=1.6`, `afade=t=in:d=0.003`],
  ['acerto', 'Acerto (dois toques)', 'UI/clique', ['acerto', 'sucesso', 'quiz', 'certo'], 0.9,
    `aevalsrc='0.5*sin(2*PI*988*t)*exp(-t*7)+gt(t,0.12)*0.55*sin(2*PI*1318*(t-0.12))*exp(-(t-0.12)*4)':s=48000:d=0.9`, `afade=t=in:d=0.003`],
  ['erro-buzz', 'Erro (buzina)', 'Comédia', ['erro', 'errado', 'quiz', 'buzina'], 0.6,
    `aevalsrc='0.5*(sin(2*PI*150*t)+0.5*sin(2*PI*300*t)+0.33*sin(2*PI*450*t)+0.25*sin(2*PI*600*t))*lt(mod(t,0.3),0.26)':s=48000:d=0.6`, `lowpass=f=2500,afade=t=out:st=0.5:d=0.1`],
  ['boing', 'Boing', 'Comédia', ['boing', 'pulo', 'mola', 'desenho'], 0.9,
    `aevalsrc='0.7*sin(2*PI*(220*t+(60/12)*(1-cos(2*PI*12*t))*exp(-t*2)+140*(1-exp(-t*4))/4))*exp(-t*3.5)':s=48000:d=0.9`, `afade=t=in:d=0.003`],
  ['queda-apito', 'Queda (apito descendo)', 'Comédia', ['queda', 'cair', 'desenho', 'apito'], 1.2,
    `aevalsrc='0.45*sin(2*PI*(1600*t-520*t*t))*(1-t/1.2)':s=48000:d=1.2`, `afade=t=in:d=0.01`],
  ['glitch', 'Glitch digital', 'Transição/whoosh', ['glitch', 'falha', 'corte', 'terror', 'tecnologia'], 0.7,
    `aevalsrc='(0.6*sin(2*PI*(400+3000*gt(sin(2*PI*17*t),0.3))*t)+0.6*${R})*gt(sin(2*PI*23*t+3*sin(2*PI*7*t)),-0.2)':s=48000:d=0.7`, `acrusher=bits=6:samples=8:mix=1,highpass=f=200,afade=t=out:st=0.62:d=0.08`],
  ['passos', 'Passos (quatro)', 'Efeitos', ['passos', 'andar', 'chão'], 2.2,
    `aevalsrc='(0.8*${R}+0.6*sin(2*PI*90*t))*exp(-mod(t,0.5)*38)*lt(t,2.0)':s=48000:d=2.2`, `lowpass=f=900,highpass=f=50`],
  ['vento', 'Vento', 'Natureza', ['vento', 'ar livre', 'frio', 'ambiente'], 8.0, `anoisesrc=d=8:c=brown:a=0.9:r=48000`,
    `lowpass=f=900,highpass=f=60,tremolo=f=0.18:d=0.55,afade=t=in:d=1.2,afade=t=out:st=6.8:d=1.2`],
  ['drone-terror', 'Zumbido grave (terror)', 'Terror', ['drone', 'zumbido', 'tensão', 'arquivo'], 8.0,
    `aevalsrc='0.4*sin(2*PI*55*t)+0.35*sin(2*PI*58.3*t)+0.15*sin(2*PI*110.4*t)+0.06*${R}':s=48000:d=8`, `lowpass=f=700,tremolo=f=0.25:d=0.3,afade=t=in:d=1.5,afade=t=out:st=6.5:d=1.5`],
  ['coracao', 'Coração batendo', 'Terror', ['coração', 'tensão', 'medo', 'batida'], 3.2,
    `aevalsrc='0.9*sin(2*PI*52*t)*(exp(-mod(t,0.8)*24)+0.7*exp(-abs(mod(t,0.8)-0.22)*40)*gt(mod(t,0.8),0.22))':s=48000:d=3.2`, `lowpass=f=260`],
  ['estatica', 'Chiado de TV', 'Ambiente', ['estática', 'tv', 'chiado', 'retrô', 'terror'], 3.0, `anoisesrc=d=3:c=white:a=0.5:r=48000`,
    `highpass=f=500,lowpass=f=7000,tremolo=f=9:d=0.25,afade=t=in:d=0.05,afade=t=out:st=2.8:d=0.2`],
  ['brilho', 'Brilho mágico', 'Efeitos', ['brilho', 'mágica', 'estrela', 'aparecer'], 1.5,
    `aevalsrc='0.25*(sin(2*PI*2093*t)*exp(-t*4)+gt(t,0.08)*sin(2*PI*2637*(t-0.08))*exp(-(t-0.08)*4)+gt(t,0.16)*sin(2*PI*3136*(t-0.16))*exp(-(t-0.16)*4)+gt(t,0.24)*sin(2*PI*4186*(t-0.24))*exp(-(t-0.24)*4))':s=48000:d=1.5`, `aecho=0.8:0.6:80|160:0.3|0.2`],
];

async function normalizar(entrada, saida) {
  const v = await rodar('ffmpeg', ['-hide_banner', '-i', entrada, '-af', 'volumedetect', '-f', 'null', '-']);
  const pico = Number(/max_volume:\s*(-?[\d.]+) dB/.exec(v.erro)?.[1] ?? 0);
  const ganho = Math.min(30, -1 - pico); // pico em -1 dBFS
  const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-i', entrada, '-af', `volume=${ganho.toFixed(2)}dB`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', saida]);
  if (r.codigo !== 0) throw new Error('ffmpeg falhou ao normalizar: ' + r.erro.trim().split('\n').pop());
}

/** Importa e gera o que ainda não está na biblioteca. Devolve quantos entraram. */
export async function preparar(log = () => {}) {
  await fsp.mkdir(PASTA_SONS, { recursive: true });
  const d = await ler();
  const tem = new Set(d.sons.map((s) => s.id));
  let novos = 0;
  for (const [origem, id, nome, categoria, tags, licenca, credito, obrigatorio = false, converter] of IMPORTADOS) {
    if (tem.has(id)) continue;
    try { await fsp.access(origem); } catch { log(`não achei ${origem}`); continue; }
    const ext = converter ? '.' + converter : path.extname(origem).toLowerCase();
    const destino = path.join(PASTA_SONS, `${id}${ext}`);
    if (converter === 'mp3') {
      const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-i', origem, '-c:a', 'libmp3lame', '-b:a', '192k', destino]);
      if (r.codigo !== 0) { log(`falhou ao converter ${origem}`); continue; }
    } else await fsp.copyFile(origem, destino);
    d.sons.push(await catalogar(destino, { id, nome, categoria, tags, licenca, credito, creditoObrigatorio: obrigatorio, origem: 'importado', fonte: origem }));
    novos++; log(`importado: ${nome}`);
  }
  const tmpDir = path.join(PASTA_SONS, '_tmp');
  await fsp.mkdir(tmpDir, { recursive: true });
  try {
    for (const [id, nome, categoria, tags, dur, fonte, filtros] of GERADOS) {
      if (tem.has(id)) continue;
      const bruto = path.join(tmpDir, `${id}.wav`), destino = path.join(PASTA_SONS, `${id}.wav`);
      const r = await rodar('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', fonte, '-af', filtros, '-t', String(dur), '-ar', '48000', '-c:a', 'pcm_s16le', bruto]);
      if (r.codigo !== 0) { log(`falhou ao gerar ${id}: ${r.erro.trim().split('\n').pop()}`); continue; }
      await normalizar(bruto, destino);
      d.sons.push(await catalogar(destino, { id, nome, categoria, tags, licenca: LIC_GERADO, credito: 'Sintetizado pelo ShortsStudio com o ffmpeg (ruído filtrado, senoides e envelopes). Sem crédito obrigatório.', creditoObrigatorio: false, origem: 'gerado', fonte: 'ffmpeg' }));
      novos++; log(`gerado: ${nome}`);
    }
  } finally { await fsp.rm(tmpDir, { recursive: true, force: true }); }
  await gravar(d);
  return { novos, total: d.sons.length };
}

// ---------------------------------------------------------------- arquivo com Range
async function servirSom(req, res, som) {
  let alvo, st;
  try { alvo = arquivoDe(som); st = await fsp.stat(alvo); } catch {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ erro: 'Arquivo do som não encontrado' })); return RESPONDIDO;
  }
  const cab = { 'content-type': TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600' };
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (faixa && st.size > 0 && (faixa[1] !== '' || faixa[2] !== '')) {
    const ini = faixa[1] === '' ? Math.max(0, st.size - Number(faixa[2])) : Number(faixa[1]);
    const fim = faixa[1] !== '' && faixa[2] !== '' ? Math.min(Number(faixa[2]), st.size - 1) : st.size - 1;
    if (ini > fim || ini >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); res.end(); return RESPONDIDO; }
    res.writeHead(206, { ...cab, 'content-range': `bytes ${ini}-${fim}/${st.size}`, 'content-length': fim - ini + 1 });
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(alvo, { start: ini, end: fim }).pipe(res);
    return RESPONDIDO;
  }
  res.writeHead(200, { ...cab, 'content-length': st.size });
  if (req.method === 'HEAD') res.end(); else fs.createReadStream(alvo).pipe(res);
  return RESPONDIDO;
}

// ---------------------------------------------------------------- ações
async function enviar(q, req) {
  const nomeArq = String(q.get('nome') || 'som');
  const licenca = String(q.get('licenca') || '').trim().slice(0, 200);
  if (!licenca) { req.resume(); throw new Error('Informe a licença do som (ex.: CC0, CC BY 4.0, "gravado por mim").'); }
  const ext = path.extname(nomeArq).toLowerCase();
  if (!EXT_OK.has(ext)) { req.resume(); throw new Error('Formato não aceito. Envie MP3, WAV, OGG, M4A, AAC ou FLAC.'); }
  const categoria = CATEGORIAS.includes(q.get('categoria')) ? q.get('categoria') : 'Efeitos';
  await fsp.mkdir(PASTA_SONS, { recursive: true });
  const id = 'meu-' + novoId(8);
  const destino = path.join(PASTA_SONS, `${id}-${nomeSeguro(path.basename(nomeArq, ext)).slice(0, 30)}${ext}`);
  let total = 0;
  await new Promise((resolve, reject) => {
    const w = fs.createWriteStream(destino);
    req.on('data', (b) => { total += b.length; if (total > 200 * 1024 * 1024) { req.destroy(); reject(new Error('Arquivo grande demais (máx. 200 MB)')); } });
    req.pipe(w); w.on('finish', resolve); w.on('error', reject); req.on('error', reject);
  });
  try {
    const credito = String(q.get('credito') || '').trim().slice(0, 600);
    const tags = String(q.get('tags') || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 12);
    const nome = String(q.get('titulo') || '').trim().slice(0, 80) || path.basename(nomeArq, ext);
    const som = await catalogar(destino, { id, nome, categoria, tags, licenca, credito, creditoObrigatorio: /\bBY\b|atribui|attribution/i.test(licenca), origem: 'enviado', fonte: nomeArq });
    const d = await ler(); d.sons.push(som); await gravar(d);
    return som;
  } catch (e) { await fsp.rm(destino, { force: true }); throw e; }
}

async function usar(id, corpo) {
  const { s } = await achar(id);
  const pid = String(corpo?.projeto || '');
  const projeto = await projetos.ler(pid).catch(() => { throw new Error('Projeto não encontrado'); });
  const ext = path.extname(s.arquivo).slice(1).toLowerCase();
  const destino = await projetos.novoArquivoMidia(pid, s.id, ext);
  await fsp.copyFile(arquivoDe(s), destino);
  try {
    const m = await projetos.registrarMidia(pid, destino, s.nome, { som: s.id, licenca: s.licenca, credito: s.credito });
    projeto.midia = [...(projeto.midia || []), m];
    await projetos.salvar(pid, projeto);
    return { ok: true, midia: m, projeto: { id: pid, nome: projeto.nome } };
  } catch (e) { await fsp.rm(destino, { force: true }); throw e; }
}

async function editar(id, b) {
  const { d, s } = await achar(id);
  if (s.origem !== 'enviado') throw new Error('Só os sons que você enviou podem ser editados.');
  if (b.nome != null) s.nome = String(b.nome).trim().slice(0, 80) || s.nome;
  if (CATEGORIAS.includes(b.categoria)) s.categoria = b.categoria;
  if (Array.isArray(b.tags)) s.tags = b.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 12);
  if (b.credito != null) s.credito = String(b.credito).slice(0, 600);
  if (b.licenca != null) { const l = String(b.licenca).trim().slice(0, 200); if (!l) throw new Error('A licença não pode ficar vazia.'); s.licenca = l; }
  await gravar(d); return s;
}

async function apagar(id) {
  const { d, s } = await achar(id);
  if (s.origem !== 'enviado') throw new Error('Só os sons que você enviou podem ser apagados.');
  await fsp.rm(arquivoDe(s), { force: true });
  d.sons = d.sons.filter((x) => x.id !== id);
  await gravar(d); return { ok: true };
}

async function corpoJson(req) {
  const partes = []; for await (const b of req) partes.push(b);
  const t = Buffer.concat(partes).toString('utf8');
  if (!t) return {};
  try { return JSON.parse(t); } catch { throw new Error('JSON inválido no pedido'); }
}

export async function api(p, M, q, req, res) {
  if (p.length === 1 && M === 'GET') {
    const d = await ler();
    return { sons: d.sons.map(({ fonte, ...s }) => ({ ...s, url: `/api/sons/arquivo/${s.id}` })), categorias: CATEGORIAS };
  }
  if (p[1] === 'arquivo' && p.length === 3 && (M === 'GET' || M === 'HEAD')) {
    if (!ID_OK.test(p[2])) { res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ erro: 'Caminho inválido' })); return RESPONDIDO; }
    const s = (await ler()).sons.find((x) => x.id === p[2]);
    if (!s) { res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ erro: 'Som não encontrado' })); return RESPONDIDO; }
    return servirSom(req, res, s);
  }
  if (p[1] === 'enviar' && p.length === 2 && M === 'POST') return enviar(q, req);
  if (p[1] === 'preparar' && p.length === 2 && M === 'POST') return preparar();
  if (p.length === 3 && p[2] === 'usar' && M === 'POST') return usar(p[1], await corpoJson(req));
  if (p.length === 2 && M === 'PUT') return editar(p[1], await corpoJson(req));
  if (p.length === 2 && M === 'DELETE') return apagar(p[1]);
  return undefined;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--preparar')) {
  preparar((l) => console.log(l)).then((r) => console.log(`Pronto: ${r.novos} novo(s), ${r.total} no total.`)).catch((e) => { console.error(e.message); process.exit(1); });
}
