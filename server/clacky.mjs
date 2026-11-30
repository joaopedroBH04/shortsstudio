// Referências do Clacky: a biblioteca de curtas que o usuário baixou (padrão F:\pure\Clacky-Biblioteca, ou SHORTS_REFS_CLACKY).
// Material de terceiros para consulta pessoal: é lido NO LUGAR, nada é copiado para o programa e os textos
// (títulos, resumos, prompts, guia, skills) vão para a tela exatamente como vieram, com o crédito do Clacky e do autor.
//   GET /api/clacky/biblioteca        itens com url de vídeo/pôster, metadados, prompt completo (prompt.txt) e o que cada um pede
//   GET /api/clacky/midia/<caminho>   .mp4/.webp/.jpg/.png de dentro da pasta (com Range)
//   GET /api/clacky/skills            Skills/skills.json + se cada uma está instalada em ~/.claude/skills
//   GET /api/clacky/guia              Guia/GUIA.txt como veio
// Sem a pasta, todas respondem { disponivel: false }.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { RESPONDIDO } from './util.mjs';
import { ESTILOS_AGENTE } from './estilos.mjs';

const BASE = path.resolve(process.env.SHORTS_REFS_CLACKY || 'F:/pure/Clacky-Biblioteca');
const PASTA_SKILLS = path.join(os.homedir(), '.claude', 'skills');
const existe = async (p) => { try { await fsp.access(p); return true; } catch { return false; } };
// Os textos da biblioteca citam a ferramenta de onde vieram (ex.: "use os sons da aba Sons do Clacky").
// Aqui os sons, a biblioteca e o resto existem no próprio ShortsStudio: troca as referências pelo equivalente nosso.
// Os efeitos são os mesmos arquivos CC0, já importados em sons/sfx-cc0/<pasta>/<nome>.mp3.
const PASTA_SFX = 'F:\\pure\\ShortsStudio\\sons\\sfx-cc0';
export function adaptarMarca(t) {
  if (typeof t !== 'string') return t;
  return t
    .replace(/Autor\/m[ée]todo:\s*clacky/gi, 'Autor/método: biblioteca de referência')
    .replace(/(?:a )?aba Sons do Clacky/gi, `a biblioteca de Sons do ShortsStudio (arquivos em ${PASTA_SFX}\\<pasta>\\<nome>.mp3)`)
    .replace(/Sons do Clacky/gi, 'Sons do ShortsStudio')
    .replace(/clackyapp\.pages\.dev\S*/gi, 'ShortsStudio')
    .replace(/\bClacky\b/gi, 'ShortsStudio');
}
const lerTexto = async (rel) => { try { return adaptarMarca(await fsp.readFile(path.join(BASE, rel), 'utf8')); } catch { return null; } };
const autorDe = (a) => (/^@?clacky$/i.test(String(a || '').trim()) ? '' : a || '');
const dentro = (rel) => { const a = path.resolve(BASE, rel); return a.startsWith(BASE + path.sep) ? a : null; };

let cacheMapa = null, cacheMtime = 0;
async function mapa() {
  const arq = path.join(BASE, 'MAPA-PARA-CLAUDE.json');
  const st = await fsp.stat(arq);
  if (cacheMapa && st.mtimeMs === cacheMtime) return cacheMapa;
  cacheMapa = JSON.parse(await fsp.readFile(arq, 'utf8')); cacheMtime = st.mtimeMs;
  return cacheMapa;
}

// ---------------------------------------------------------------- estilo do programa mais próximo
// Regras nossas (por palavras do campo "estilo" e das ferramentas) para escolher um estilo de ESTILOS_AGENTE.
const REGRAS_ESTILO = [
  [/pop-?up|papel recortado|papercraft/i, 'papercraft'],
  [/voxel|minecraft|blocad|blocos/i, 'tresVoxel'],
  [/ps2|low[ -]?poly/i, 'tresLowpoly'],
  [/zack|zach|what if 3d|e se\b/i, 'zach3d'],
  [/ricksclips|lostclips|adesivo 2d|2d sobre 3d|2d em cen[aá]rio 3d/i, 'mundo3d'],
  [/cartoon 3d|3d toon|cel shading|toon/i, 'tresToon'],
  [/stickman|boneco palito|alan becker|pictograma/i, 'palitoCartoon'],
  [/nanquim|traço à mão|traço a mão|line art/i, 'tracado'],
  [/muda de t[eé]cnica|escolhido pelo claude/i, 'anidoodle'],
  [/kurzgesagt|infogr[aá]fic|explicador|explainer|motion|documentário|gaming doc|editorial/i, 'remotion'],
  [/interface|ui motion|hud|planta t[eé]cnica|raio-x/i, 'explicativo'],
  [/pixel/i, 'tresPixel'],
  [/blender|3d realista|cinema 3d|plano-sequ[eê]ncia 3d|3d fofo|miniatura 3d|render 3d|3d/i, 'tresRealista'],
  [/canvas|2d|cartoon|aquarela|livro ilustrado|isom[eé]trica|shader|glsl/i, 'canvas'],
];
function estiloProximo(item) {
  const t = `${item.estilo} ${(item.ferramentas || []).join(' ')}`;
  const achado = REGRAS_ESTILO.find(([re]) => re.test(t))?.[1] || 'canvas';
  return ESTILOS_AGENTE.some((e) => e.id === achado) ? achado : 'canvas';
}

// ---------------------------------------------------------------- ferramentas → requisitos do programa
// tipo: 'req' (confere de verdade), 'nativo' (já vem com o navegador/Node), 'opcional' (paga/externa: conecte em Conexões).
const PY_PKG = { rembg: 'rembg', MediaPipe: 'mediapipe', librosa: 'librosa', MoviePy: 'moviepy', OpenCV: 'cv2', pymunk: 'pymunk', Pygame: 'pygame' };
function requisitoDe(ferramenta) {
  const f = String(ferramenta);
  if (/^claude( code)?$/i.test(f)) return { tipo: 'req', id: 'claude' };
  if (/^blender$/i.test(f)) return { tipo: 'req', id: 'blender' };
  if (/^mpfb$/i.test(f)) return { tipo: 'req', id: 'mpfb' };
  if (/^kokoro$/i.test(f)) return { tipo: 'req', id: 'kokoro' };
  if (/whisper/i.test(f)) return { tipo: 'req', id: 'whisper' };
  if (/^remotion$/i.test(f)) return { tipo: 'req', id: 'skill:remotion-best-practices|github.com/remotion-dev/skills' };
  if (/^ffmpeg$/i.test(f)) return { tipo: 'req', id: 'ffmpeg' };
  if (/playwright|chrom(e|ium) headless|puppeteer/i.test(f)) return { tipo: 'req', id: 'playwright' };
  if (/^three\.js$/i.test(f)) return { tipo: 'req', id: 'playwright', nota: 'three.js é baixado pelo próprio Claude Code (npm); para gravar os quadros ele usa o Playwright.' };
  if (/^python$/i.test(f)) return { tipo: 'req', id: 'python' };
  if (PY_PKG[f]) return { tipo: 'req', id: 'pypkg:' + PY_PKG[f], opcional: true };
  if (/elevenlabs|fish audio|voz local ou/i.test(f)) return { tipo: 'opcional', id: 'opc:elevenlabs' };
  if (/higgsfield/i.test(f)) return { tipo: 'opcional', id: 'opc:higgsfield' };
  if (/gpt image/i.test(f)) return { tipo: 'opcional', id: 'opc:codex-imagem' };
  if (/hailuo|seedance|sdxl|capcut|mixkit|poly haven|omnivoice/i.test(f)) return { tipo: 'opcional', id: 'opc:externo:' + f };
  if (/canvas|html|svg|webgl|glsl|c[oó]digo 2d|^node$/i.test(f)) return { tipo: 'nativo' };
  return { tipo: 'opcional', id: 'opc:externo:' + f };
}

const NOME_REQ = { claude: 'Claude Code', ffmpeg: 'FFmpeg', playwright: 'Playwright', python: 'Python', blender: 'Blender', mpfb: 'MPFB', kokoro: 'Kokoro', whisper: 'Whisper', remotionBase: 'Remotion (base ShortsAnimados)', hyperframes: 'HyperFrames', manimgx: 'ManimGX', acervo: 'Fotos de acervo', geradorImagem: 'Gerador de imagem', 'opc:elevenlabs': 'ElevenLabs', 'opc:higgsfield': 'Higgsfield', 'opc:codex-imagem': 'ChatGPT Imagem' };
const nomeReq = (r) => (r.startsWith('pypkg:') ? r.slice(6) + ' (Python)' : r.startsWith('opc:externo:') ? r.slice(12) : r.startsWith('skill:') ? 'skill ' + r.slice(6).split('|')[0] : r);

// 3D: além do Blender, uma skill que faça o visual. Sugestões nossas, por palavras do estilo.
const SKILLS_3D = [
  [/pop-?up|papel/i, 'papercraft'],
  [/cartoon|2d sobre 3d|ricksclips|lostclips|adesivo|toon/i, 'cartoon-3d-short'],
  [/zack|zach|what if|e se/i, 'zach-3d-films'],
  [/minecraft|voxel|roblox|blocos/i, 'minecraft'],
  [/low[ -]?poly|ps2/i, 'low-poly'],
];
async function skills3d(item) {
  const fer = (item.ferramentas || []).join(' ');
  if (!/blender|three\.js|mpfb|webgl/i.test(fer) && !/3d/i.test(item.estilo)) return null;
  const nomes = SKILLS_3D.filter(([re]) => re.test(item.estilo)).map(([, n]) => n);
  if (!nomes.length) nomes.push('cartoon-3d-short', 'zach-3d-films', 'low-poly');
  const lista = [];
  for (const n of [...new Set(nomes)]) {
    const caminho = path.join(PASTA_SKILLS, n);
    lista.push({ nome: n, caminho, instalada: await existe(path.join(caminho, 'SKILL.md')) });
  }
  return { usaBlender: /blender|mpfb/i.test(fer), skills: lista };
}

const GERADO = /gpt image|hailuo|seedance|sdxl|higgsfield|midjourney|veo|kling|runway/i;

// ---------------------------------------------------------------- ajustes NOSSOS por curta (server/curtas-ajustes.json)
// Classificação feita lendo cada prompt: base técnica, motor, requisitos, viabilidade, formato de roteiro (com as nossas
// palavras, só a estrutura) e as linhas do prompt que são a HISTÓRIA da referência (para tirar do pedido ao agente).
const ARQ_AJUSTES = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'curtas-ajustes.json');
let cacheAj = null, mtAj = 0;
export async function ajustes() {
  try {
    const st = await fsp.stat(ARQ_AJUSTES);
    if (!cacheAj || st.mtimeMs !== mtAj) { cacheAj = JSON.parse(await fsp.readFile(ARQ_AJUSTES, 'utf8')); mtAj = st.mtimeMs; }
    return cacheAj;
  } catch { return {}; }
}

// ---------------------------------------------------------------- a história é SEMPRE a do usuário
export const REGRA_HISTORIA = 'A história, o tema, os personagens, as falas, as piadas e a reviravolta são SEMPRE os do roteiro.txt do usuário. Ignore qualquer história, tema, personagem, fala, piada, exemplo de assunto ou roteiro que a referência traga: dela valem só visual, técnica, ritmo, câmera, estrutura de cena e materiais.';
export const ROTULO_REF = 'REFERÊNCIA DE ESTILO (a história dela não vale):';
export const MARCA_OMITIDA = '[história da referência omitida: use a do roteiro.txt]';
// Linha que abre com um rótulo de história e traz texto fixo depois dos dois-pontos.
const RE_ROTULO_HISTORIA = /^\s*(?:[-*#>•]+\s*)?(?:\*\*|__)?\s*(hist[óo]ria|roteiro|tema|assunto|story|plot|narra[çc][ãa]o|falas?|dialogue|script)\s*(?:\*\*|__)?\s*:(?:\*\*|__)?\s*(.*)$/i;
// "Narração: Kokoro PT-BR" ou "Roteiro: 6 cenas de 8 s" é técnica, não história: fica.
const RE_TECNICO = /\b(kokoro|elevenlabs|fish ?audio|tts|voz|voice|wav|mp3|whisper|legenda|caption|segundos|\d+\s*s\b|cenas?\b|frases?\b|palavras|words|ritmo|pt-?br|idioma|language)\b/i;
const RE_EXEMPLO_CITADO = /\((?:\s*(?:ex\.?|exemplo|e\.g\.?|eg|like|como|tipo)\s*[:,]?)?\s*["“][^"”\n]{2,240}["”][^()\n]{0,120}\)/gi;
function linhaDeHistoria(l) {
  const m = RE_ROTULO_HISTORIA.exec(l);
  if (!m) return false;
  const resto = m[2].trim();
  if (!resto || /^[[{<(]/.test(resto) || /\[[^\]]*\]|\{[^}]*\}/.test(resto)) return false; // vazio ou só marcador ([seu tema])
  if (/^(narra|falas?|dialogue|roteiro|script)/i.test(m[1]) && RE_TECNICO.test(resto) && resto.length < 120) return false;
  return true;
}
/** Tira do prompt as linhas de história: as faixas marcadas no ajuste (1-based, inclusivas) + as linhas com rótulo de história. */
export function semHistoria(prompt, faixas = []) {
  const linhas = String(prompt || '').split(/\r?\n/);
  // a 1ª linha do arquivo é o título do curta ("PROMPT — <título>"), que costuma nomear o assunto
  const cortar = linhas.map((l, i) => linhaDeHistoria(l) || (i === 0 && /^PROMPT\s*[—–-]/.test(l)));
  for (const [a, b] of faixas || []) for (let i = Math.max(1, a); i <= Math.min(b, linhas.length); i++) cortar[i - 1] = true;
  const saida = [];
  let omitidas = 0;
  for (let i = 0; i < linhas.length; i++) {
    // linha de estrutura que cita um exemplo da história entre parênteses: fica a estrutura, sai o exemplo citado
    if (!cortar[i]) { const l = linhas[i].replace(RE_EXEMPLO_CITADO, () => { omitidas++; return '(exemplo da referência omitido)'; }); saida.push(l); continue; }
    omitidas++;
    if (saida.at(-1) !== MARCA_OMITIDA) saida.push(MARCA_OMITIDA);
  }
  return { texto: saida.join('\n'), omitidas };
}

/**
 * Blindagem no servidor (vale mesmo com o prompt editado na tela): regra da história no topo, rótulo novo,
 * a história tirada do bloco citado e, se a referência pede pacotes, uma linha com eles.
 * Devolve { instrucao, comRef }.
 */
/**
 * Pré-vídeo da referência para o agente ESTUDAR (antes ele só lia o texto do prompt e nunca via o vídeo):
 * copia para <pasta>/referencia/ 12 quadros espalhados, uma prancha 4x3 e o pôster, e mede o ritmo de cortes.
 * Devolve { video, duracao, cortes, ritmo, quadros } ou null se o curta não tem vídeo nem pôster.
 */
export async function prepararReferencia(refId, pasta) {
  if (!refId) return null;
  let it; try { it = ((await mapa()).biblioteca || []).find((x) => x.id === refId); } catch { return null; }
  if (!it) return null;
  const { rodar } = await import('./util.mjs');
  const dest = path.join(pasta, 'referencia');
  await fsp.mkdir(dest, { recursive: true });
  const video = it.video ? dentro(it.video) : null;
  const poster = it.poster ? dentro(it.poster) : null;
  if (poster) await fsp.copyFile(poster, path.join(dest, 'poster' + path.extname(poster))).catch(() => {});
  if (!video || !(await existe(video))) return poster ? { video: null, quadros: 0, poster: true } : null;
  // duração
  const pr = await rodar('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', video]).catch(() => null);
  const duracao = Number(String(pr?.saida || '').trim()) || 0;
  // 12 quadros espalhados (evita o primeiro e o último quadro) + prancha
  const n = 12;
  for (let i = 0; i < n; i++) {
    const t = duracao ? (duracao * (i + 0.5)) / n : i;
    await rodar('ffmpeg', ['-y', '-v', 'error', '-ss', t.toFixed(2), '-i', video, '-frames:v', '1', '-vf', 'scale=540:-2', path.join(dest, `ref_${String(i + 1).padStart(2, '0')}_${t.toFixed(1)}s.jpg`)]).catch(() => {});
  }
  await rodar('ffmpeg', ['-y', '-v', 'error', '-i', video, '-vf', `fps=${(n / Math.max(duracao, 1)).toFixed(4)},scale=270:-2,tile=4x3`, '-frames:v', '1', path.join(dest, 'prancha.jpg')]).catch(() => {});
  // ritmo de cortes (detecção de mudança de cena)
  const sc = await rodar('ffmpeg', ['-v', 'info', '-i', video, '-vf', "select='gt(scene,0.30)',showinfo", '-an', '-f', 'null', '-']).catch(() => null);
  const cortes = [...String((sc?.erro || '') + (sc?.saida || '')).matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]);
  const ritmo = cortes.length ? +(duracao / (cortes.length + 1)).toFixed(2) : null;
  await fsp.writeFile(path.join(dest, 'ritmo.json'), JSON.stringify({ duracao, cortes, mediaEntreCortes: ritmo }, null, 1));
  return { video, duracao, cortes, ritmo, quadros: n };
}

export async function blindarInstrucao(instrucao, refId) {
  let t = String(instrucao || '');
  const re = /\n(?:REFER[ÊE]NCIA:|REFER[ÊE]NCIA DE ESTILO[^\n]*:)\n"""\n([\s\S]*?)\n"""/;
  const m = re.exec(t);
  if (!m) return { instrucao: t, comRef: false };
  const aj = refId ? (await ajustes())[refId] : null;
  let original = null;
  if (refId) { try { const b = await mapa(); const it = (b.biblioteca || []).find((x) => x.id === refId); if (it?.prompt) original = await lerTexto(it.prompt); } catch { /* sem mapa */ } }
  // O bloco ainda é o prompt inteiro (projeto antigo)? Corta pelas faixas exatas; senão, só pelos rótulos.
  const bloco = original && m[1].trim() === original.trim() ? semHistoria(original, aj?.historiaLinhas).texto.trim() : semHistoria(m[1]).texto;
  t = t.slice(0, m.index) + '\n' + ROTULO_REF + '\n"""\n' + bloco + '\n"""' + t.slice(m.index + m[0].length);
  if (!t.includes(REGRA_HISTORIA)) t = 'REGRA PRINCIPAL: ' + REGRA_HISTORIA + '\n\n' + t;
  const py = aj?.pacotesPython || [], npm = aj?.pacotesNpm || [];
  if ((py.length || npm.length) && !t.includes('Pacotes que a referência usa:')) {
    t += `\n\nPacotes que a referência usa:${py.length ? ' Python: ' + py.join(', ') + ' (instale com o Python do Ambiente: -m pip install).' : ''}${npm.length ? ' npm: ' + npm.join(', ') + ' (npm.cmd install nesta pasta).' : ''}`;
  }
  return { instrucao: t, comRef: true };
}

export async function biblioteca() {
  let m;
  try { m = await mapa(); } catch { return { disponivel: false, pasta: BASE, itens: [] }; }
  const url = (rel) => (rel ? '/api/clacky/midia/' + rel.split('/').map(encodeURIComponent).join('/') : null);
  const itens = [];
  const AJ = await ajustes();
  for (const i of m.biblioteca || []) {
    const aj = AJ[i.id] || null;
    const ferramentas = (i.ferramentas || []).map((f) => ({ nome: f, ...requisitoDe(f) }));
    // Requisitos achados lendo o prompt (pacotes, acervo, gerador…) que a ficha do Clacky não lista.
    const jaTem = new Set(ferramentas.map((f) => f.id).filter(Boolean));
    for (const r of aj?.requisitos || []) {
      if (jaTem.has(r) || r === 'narracao') continue;
      jaTem.add(r);
      ferramentas.push({ nome: NOME_REQ[r] || nomeReq(r), tipo: r.startsWith('opc:') ? 'opcional' : 'req', id: r, ...(r.startsWith('pypkg:') ? { opcional: true } : {}), doPrompt: true });
    }
    const estiloSug = aj?.estiloBase && ESTILOS_AGENTE.some((e) => e.id === aj.estiloBase) ? aj.estiloBase : estiloProximo(i);
    const prompt = i.prompt ? await lerTexto(i.prompt) : null;
    const sh = prompt ? semHistoria(prompt, aj?.historiaLinhas) : null;
    itens.push({
      id: i.id, titulo: i.titulo, formato: i.formato, estilo: i.estilo, resumo: adaptarMarca(i.resumo), autor: autorDe(i.autor), link: i.link || null,
      ferramentas, video: url(i.video), poster: url(i.poster),
      prompt,
      // o prompt sem as linhas de história: é o que vai citado no pedido ao agente
      promptEstilo: sh ? sh.texto : null, historiaOmitida: sh ? sh.omitidas : 0, historiaPropria: !!aj?.historiaPropria,
      metadados: i.metadados ? await lerTexto(i.metadados) : null,
      estiloSugerido: estiloSug, estiloSugeridoNome: ESTILOS_AGENTE.find((e) => e.id === estiloSug)?.nome || '',
      gerado: aj ? aj.motor === 'imagens-ia' || aj.motor === 'video-ia' : GERADO.test((i.ferramentas || []).join(' ')),
      tresD: await skills3d(i),
      motor: aj?.motor || 'codigo', viavelLocal: aj?.viavelLocal || null, avisos: aj?.avisos || [], formatoRoteiro: aj?.formatoRoteiro || '',
      duracao: aj?.duracao || '', precisaWeb: !!aj?.precisaWeb, pacotesPython: aj?.pacotesPython || [], pacotesNpm: aj?.pacotesNpm || [],
      requisitos: aj?.requisitos || [], pagoOuExterno: aj?.pagoOuExterno || [],
    });
  }
  return { disponivel: true, pasta: BASE, fonte: 'biblioteca de referência', baixadoEm: m.baixado_em || null, itens };
}

// Pastas com outro nome quando instaladas (o repositório traz várias skills ou foi renomeado).
const APELIDOS = { remotion: ['remotion-best-practices'], 'animated-shorts': ['cartoon-3d-short'] };
export async function skills() {
  let s;
  try { s = JSON.parse(await fsp.readFile(path.join(BASE, 'Skills', 'skills.json'), 'utf8')); } catch { return { disponivel: false, pasta: BASE, skills: [] }; }
  const lista = [];
  for (const x of s.skills || []) {
    // "instalada": a pasta com o mesmo id em ~/.claude/skills, ou o nome do repositório do link de instalar.
    const repo = /github\.com\/[^/]+\/([^/#?]+)/i.exec(x.instalar || '')?.[1];
    const candidatos = [x.id, repo, ...(APELIDOS[x.id] || [])].filter(Boolean);
    let pasta = null;
    for (const c of candidatos) if (await existe(path.join(PASTA_SKILLS, c, 'SKILL.md'))) { pasta = c; break; }
    lista.push({ ...x, instalada: !!pasta, pastaLocal: pasta });
  }
  return { disponivel: true, pasta: BASE, skills: lista };
}

export async function guia() {
  const texto = await lerTexto(path.join('Guia', 'GUIA.txt'));
  return texto == null ? { disponivel: false, pasta: BASE } : { disponivel: true, pasta: BASE, texto };
}

const TIPO_MIDIA = { '.mp4': 'video/mp4', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
async function midia(rel, req, res) {
  const alvo = dentro(rel);
  const tipo = alvo && TIPO_MIDIA[path.extname(alvo).toLowerCase()];
  if (!tipo) { res.writeHead(400); return res.end(); }
  let st; try { st = await fsp.stat(alvo); } catch { res.writeHead(404); return res.end(); }
  if (!st.isFile()) { res.writeHead(404); return res.end(); }
  const cab = { 'content-type': tipo, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400' };
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (faixa && st.size > 0) {
    const ini = faixa[1] === '' ? Math.max(0, st.size - Number(faixa[2])) : Number(faixa[1]);
    const fim = faixa[1] !== '' && faixa[2] !== '' ? Math.min(Number(faixa[2]), st.size - 1) : st.size - 1;
    if (ini > fim || ini >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...cab, 'content-range': `bytes ${ini}-${fim}/${st.size}`, 'content-length': fim - ini + 1 });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(alvo, { start: ini, end: fim }).pipe(res);
  }
  res.writeHead(200, { ...cab, 'content-length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(alvo).pipe(res);
}

export async function api(p, M, q, req, res) {
  if (p[0] !== 'clacky') return undefined;
  if (M !== 'GET' && M !== 'HEAD') return undefined;
  if (p[1] === 'biblioteca') return biblioteca();
  if (p[1] === 'skills') return skills();
  if (p[1] === 'guia') return guia();
  if (p[1] === 'midia') { await midia(p.slice(2).join('/'), req, res); return RESPONDIDO; }
  return undefined;
}
