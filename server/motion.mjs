// Motion Design: "Monte uma propaganda". O usuário descreve o produto, a IA barata propõe as falas cena a cena,
// e o motor renderiza modelos de cena em HTML (server/motion/cenas.js) quadro a quadro, com narração edge-tts,
// legenda palavra por palavra, trilha composta em código e efeitos da biblioteca sons/.
// Cada propaganda vive em data/motion/<id>/: motion.json, arquivos/ (logo e prints), trabalho/ (áudio, cenas),
// propaganda.mp4 e conferencia/ (6 quadros conferidos).
//   GET    /api/motion                       lista
//   GET    /api/motion/opcoes                vozes, tons, modelos de cena, ícones
//   POST   /api/motion                       cria { briefing }
//   GET    /api/motion/<id>                  lê
//   PUT    /api/motion/<id>                  salva { briefing, roteiro }
//   DELETE /api/motion/<id>                  apaga
//   POST   /api/motion/<id>/arquivo?nome=&papel=logo|imagem    corpo = imagem
//   DELETE /api/motion/<id>/arquivo/<nome>
//   GET    /api/motion/<id>/f/<caminho>      arquivos/, propaganda.mp4, conferencia/
//   GET    /api/motion/<id>/dados            dados do palco para a prévia na tela (tempos estimados ou do último render)
//   POST   /api/motion/<id>/roteiro          tarefa: { provedor, modelo } ou { semIA: true }
//   POST   /api/motion/<id>/gerar            tarefa: { cena } (opcional: refaz só essa cena)
//   POST   /api/motion/<id>/capturar         tarefa: { url } prints do site do produto (hyperframes capture, sem IA)
// Render: HyperFrames (ferramentas/hyperframes, sem telemetria) num projeto em data/motion/<id>/hf/;
// se falhar, o motor próprio (server/motion/render.cjs, Playwright) assume. MOTION_MOTOR=proprio força o próprio.
//   POST   /api/motion/<id>/editor           cria um projeto do app com o vídeo { nome }
//   GET    /api/motion/palco/<arquivo>       palco.html / cenas.js (prévia ao vivo)
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PASTA_DADOS, PY_STUDIO, RAIZ, novoId, nomeSeguro, rodar, RESPONDIDO } from './util.mjs';
import * as projetos from './projetos.mjs';
import { criarTarefa, provedores, cfgDe } from './gerar.mjs';
import { compor, batida } from './motion/musica.mjs';

const PASTA = path.join(PASTA_DADOS, 'motion');
const MOTOR = path.join(RAIZ, 'server', 'motion');
const PASTA_SONS = path.join(RAIZ, 'sons');
const PY = PY_STUDIO;
const ID_OK = /^[a-z0-9]{6,16}$/;
const FPS = 30;

export const VOZES = [
  { id: 'pt-BR-FranciscaNeural', nome: 'Francisca (feminina)', genero: 'F' },
  { id: 'pt-BR-ThalitaMultilingualNeural', nome: 'Thalita (feminina, jovem)', genero: 'F' },
  { id: 'pt-BR-AntonioNeural', nome: 'Antônio (masculina)', genero: 'M' },
];
export const TONS = [['animado', 'Animado'], ['serio', 'Sério'], ['divertido', 'Divertido'], ['luxo', 'Luxo']];
const RATE = { animado: '+10%', divertido: '+12%', serio: '+4%', luxo: '-2%' };
const FORMATOS = { v: [1080, 1920], h: [1920, 1080], q: [1080, 1080] };
// mesmos nomes de server/motion/cenas.js (IC)
export const ICONES = ['check', 'x', 'estrela', 'raio', 'coracao', 'relogio', 'escudo', 'folha', 'xicara', 'caminhao', 'chat', 'dinheiro', 'presente', 'foguete', 'grafico', 'brilho', 'pessoa', 'celular', 'cadeado', 'mundo', 'fogo', 'sorriso', 'alvo', 'casa', 'carrinho', 'gota', 'sol', 'musica', 'camera', 'livro', 'ferramenta', 'pin', 'calendario', 'porcento', 'seta', 'mao'];
export const MODELOS = [
  { id: 'gancho', nome: 'Gancho (texto batendo)', campos: [['titulo', 'Texto na tela'], ['destaque', 'Palavra em destaque'], ['icone', 'Ícone', 'icone']] },
  { id: 'abertura', nome: 'Abertura com logo', campos: [['titulo', 'Nome na tela'], ['sub', 'Slogan']] },
  { id: 'beneficios', nome: 'Cartões de benefício', campos: [['titulo', 'Título'], ['itens', 'Cartões (um por linha: ícone: texto)', 'itens']] },
  { id: 'tela', nome: 'Tela/print com zoom e cursor', campos: [['titulo', 'Etiqueta'], ['imagem', 'Imagem', 'imagem']] },
  { id: 'numero', nome: 'Número que sobe', campos: [['valor', 'Número (real)'], ['prefixo', 'Antes do número'], ['sufixo', 'Depois do número'], ['rotulo', 'Legenda do número']] },
  { id: 'comparacao', nome: 'Antes × depois', campos: [['antesTitulo', 'Rótulo de antes'], ['antes', 'Antes (um por linha)', 'linhas'], ['depoisTitulo', 'Rótulo de depois'], ['depois', 'Depois (um por linha)', 'linhas']] },
  { id: 'depoimento', nome: 'Depoimento em balão', campos: [['texto', 'Depoimento (real)', 'area'], ['autor', 'Quem disse']] },
  { id: 'cta', nome: 'Fechamento com botão', campos: [['titulo', 'Chamada'], ['botao', 'Texto do botão'], ['site', 'Site ou @']] },
];
const IDS_MODELO = new Set(MODELOS.map((m) => m.id));

// ---------------------------------------------------------------- armazenamento
const pastaDe = (id) => { if (!ID_OK.test(String(id))) throw Object.assign(new Error('Propaganda inválida'), { status: 400 }); return path.join(PASTA, id); };
const arqDe = (id) => path.join(pastaDe(id), 'motion.json');
async function ler(id) { try { return JSON.parse(await fsp.readFile(arqDe(id), 'utf8')); } catch { throw Object.assign(new Error('Propaganda não encontrada'), { status: 404 }); } }
async function gravar(m) { m.alterado = Date.now(); const tmp = arqDe(m.id) + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(m, null, 1)); await fsp.rename(tmp, arqDe(m.id)); return m; }
const briefingPadrao = () => ({ marca: '', oque: '', publico: '', beneficios: [], cta: '', site: '', tom: 'animado', duracao: 15, formato: 'v', voz: VOZES[0].id, paleta: [], claquetinha: false, prova: '', depoimento: '', url: '' });
function limparBriefing(b = {}) {
  const s = (v, n) => String(v ?? '').trim().slice(0, n);
  const p = briefingPadrao();
  return {
    marca: s(b.marca, 60), oque: s(b.oque, 220), publico: s(b.publico, 160),
    beneficios: (Array.isArray(b.beneficios) ? b.beneficios : String(b.beneficios || '').split('\n')).map((x) => s(x, 90)).filter(Boolean).slice(0, 6),
    cta: s(b.cta, 90), site: s(b.site, 60),
    tom: TONS.some(([t]) => t === b.tom) ? b.tom : p.tom,
    duracao: [15, 30, 45].includes(Number(b.duracao)) ? Number(b.duracao) : 15,
    formato: FORMATOS[b.formato] ? b.formato : 'v',
    voz: VOZES.some((v) => v.id === b.voz) ? b.voz : p.voz,
    paleta: (Array.isArray(b.paleta) ? b.paleta : []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 3),
    claquetinha: !!b.claquetinha,
    prova: s(b.prova, 300), depoimento: s(b.depoimento, 300), url: /^https?:\/\/\S+$/i.test(String(b.url || '').trim()) ? s(b.url, 300) : '',
  };
}

async function listar() {
  await fsp.mkdir(PASTA, { recursive: true });
  const l = [];
  for (const d of await fsp.readdir(PASTA, { withFileTypes: true })) {
    if (!d.isDirectory() || !ID_OK.test(d.name)) continue;
    try { const m = JSON.parse(await fsp.readFile(path.join(PASTA, d.name, 'motion.json'), 'utf8')); l.push({ id: m.id, nome: m.briefing.marca || 'Sem nome', alterado: m.alterado, video: m.ultimo ? `/api/motion/${m.id}/f/propaganda.mp4?v=${m.ultimo.quando}` : null, duracao: m.ultimo?.duracao || null, formato: m.briefing.formato }); } catch { /* pasta sem motion.json */ }
  }
  return l.sort((a, b) => b.alterado - a.alterado);
}
async function criar(b) {
  const m = { id: novoId(10), criado: Date.now(), alterado: Date.now(), briefing: limparBriefing({ ...briefingPadrao(), ...(b || {}) }), logo: null, imagens: [], roteiro: null, ultimo: null };
  await fsp.mkdir(path.join(pastaDe(m.id), 'arquivos'), { recursive: true });
  return gravar(m);
}

const EXT_IMG = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
async function receberArquivo(id, nome, papel, req) {
  const m = await ler(id);
  const seguro = nomeSeguro(nome || 'imagem.png');
  const ext = path.extname(seguro).toLowerCase();
  if (!EXT_IMG.has(ext)) throw Object.assign(new Error('Envie uma imagem (PNG, JPG, WEBP, GIF ou SVG).'), { status: 400 });
  const final = `${path.basename(seguro, ext).slice(0, 40)}-${novoId(4)}${ext}`;
  const destino = path.join(pastaDe(id), 'arquivos', final);
  await fsp.mkdir(path.dirname(destino), { recursive: true });
  await new Promise((res, rej) => {
    let total = 0; const w = fs.createWriteStream(destino);
    req.on('data', (d) => { total += d.length; if (total > 30 * 1024 * 1024) { req.destroy(); w.destroy(); rej(Object.assign(new Error('Imagem grande demais (máx. 30 MB)'), { status: 413 })); } });
    req.pipe(w); w.on('finish', res); w.on('error', rej); req.on('error', rej);
  });
  if (papel === 'logo') { if (m.logo) await fsp.rm(path.join(pastaDe(id), 'arquivos', m.logo), { force: true }); m.logo = final; }
  else { m.imagens.push(final); m.imagens = m.imagens.slice(-8); }
  return gravar(m);
}
async function apagarArquivo(id, nome) {
  const m = await ler(id);
  if (m.logo === nome) m.logo = null; else if (m.imagens.includes(nome)) m.imagens = m.imagens.filter((x) => x !== nome); else throw new Error('Arquivo não encontrado');
  await fsp.rm(path.join(pastaDe(id), 'arquivos', path.basename(nome)), { force: true });
  return gravar(m);
}

// ---------------------------------------------------------------- roteiro
const corta = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const palavras = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');
const ICONE_POR_PALAVRA = [[/caf[eé]|x[ií]cara|bebida|ch[aá]/i, 'xicara'], [/entreg|frete|envio/i, 'caminhao'], [/r[aá]pid|agil|instant|minuto/i, 'raio'], [/segur|garant|prote/i, 'escudo'], [/natural|org[aâ]nic|sustent|vegan/i, 'folha'], [/pre[cç]o|barat|desconto|econom|gr[aá]tis|pix/i, 'dinheiro'], [/semana|dia|hora|tempo|fresc/i, 'relogio'], [/atendim|suporte|chat|whats/i, 'chat'], [/app|celular|online/i, 'celular'], [/qualidade|premium|especial|selecion/i, 'estrela'], [/sabor|amor|carinho/i, 'coracao'], [/cresc|result|venda/i, 'grafico'], [/presente|brinde/i, 'presente'], [/local|loja|perto/i, 'pin']];
const iconeDe = (t, i = 0) => ICONE_POR_PALAVRA.find(([re]) => re.test(t))?.[1] || ['check', 'estrela', 'raio', 'coracao', 'brilho'][i % 5];

function limparCena(c, m) {
  const b = m.briefing;
  const modelo = IDS_MODELO.has(c?.modelo) ? c.modelo : 'gancho';
  const d = c?.dados && typeof c.dados === 'object' ? c.dados : {};
  const fala = corta(c?.fala, 320);
  const lista = (v, n, k) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => corta(typeof x === 'object' ? x.texto : x, k)).filter(Boolean).slice(0, n);
  let dados;
  if (modelo === 'gancho') dados = { titulo: palavras(d.titulo || fala, 9), destaque: corta(d.destaque, 30), icone: ICONES.includes(d.icone) ? d.icone : '' };
  else if (modelo === 'abertura') dados = { titulo: corta(d.titulo || b.marca, 40), sub: palavras(d.sub, 8) };
  else if (modelo === 'beneficios') dados = { titulo: palavras(d.titulo, 6), itens: (Array.isArray(d.itens) ? d.itens : []).map((x, i) => { const texto = corta(typeof x === 'string' ? x : x?.texto, 60); return { icone: ICONES.includes(x?.icone) ? x.icone : iconeDe(texto, i), texto }; }).filter((x) => x.texto).slice(0, 5) };
  else if (modelo === 'tela') dados = { titulo: palavras(d.titulo, 6), imagem: m.imagens.includes(d.imagem) ? d.imagem : (m.imagens[0] || '') };
  else if (modelo === 'numero') dados = { valor: corta(d.valor, 14), prefixo: corta(d.prefixo, 6), sufixo: corta(d.sufixo, 16), rotulo: palavras(d.rotulo, 8) };
  else if (modelo === 'comparacao') dados = { antes: { titulo: corta(d.antes?.titulo || 'Antes', 20), itens: lista(d.antes?.itens, 3, 50) }, depois: { titulo: corta(d.depois?.titulo || ('Com ' + (b.marca || 'a gente')), 24), itens: lista(d.depois?.itens, 3, 50) } };
  else if (modelo === 'depoimento') dados = { texto: corta(d.texto || b.depoimento, 260), autor: corta(d.autor, 40), estrelas: 5 };
  else dados = { titulo: palavras(d.titulo || b.cta || 'Experimente hoje', 8), botao: palavras(d.botao || 'Saiba mais', 4), site: corta(d.site ?? b.site, 50) };
  return { id: c?.id && /^[a-z0-9]{4,12}$/.test(c.id) ? c.id : novoId(6), modelo, fala: fala || dados.titulo || b.marca || '...', dados };
}
function limparRoteiro(cenas, m) {
  let l = (Array.isArray(cenas) ? cenas : []).slice(0, 10).map((c) => limparCena(c, m));
  if (!l.length) throw new Error('O roteiro veio vazio.');
  // depoimento/número só com prova real informada
  l = l.filter((c) => !(c.modelo === 'depoimento' && !m.briefing.depoimento));
  const iCta = l.findIndex((c) => c.modelo === 'cta');
  if (iCta === -1) l.push(limparCena({ modelo: 'cta', fala: [m.briefing.cta, m.briefing.site].filter(Boolean).join('. ') || 'Experimente hoje.' }, m));
  else if (iCta !== l.length - 1) l.push(...l.splice(iCta, 1));
  return l;
}

// roteiro pronto, sem IA (também serve de reserva)
function roteiroBase(m) {
  const b = m.briefing; const marca = b.marca || 'A sua marca';
  const bens = b.beneficios.length ? b.beneficios : [b.oque || 'Feito para você'];
  const junta = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l.at(-1) : l[0]);
  const cenas = [
    { modelo: 'gancho', fala: b.publico ? `Para ${b.publico}: chegou ${marca}.` : `Já conhece ${marca}?`, dados: { titulo: `Chegou ${marca}`, destaque: marca.split(' ')[0], icone: iconeDe(b.oque) } },
    { modelo: 'abertura', fala: `${marca}. ${b.oque}.`.replace(/\.\./g, '.'), dados: { titulo: marca, sub: palavras(b.oque, 6) } },
    { modelo: 'beneficios', fala: `Com ${marca} você tem ${junta(bens.slice(0, 4).map((x) => x.toLowerCase()))}.`, dados: { titulo: 'Por que escolher', itens: bens.slice(0, 4).map((t, i) => ({ icone: iconeDe(t, i), texto: palavras(t, 5) })) } },
  ];
  if (m.imagens.length) cenas.push({ modelo: 'tela', fala: 'Veja como é simples.', dados: { titulo: 'Veja por dentro', imagem: m.imagens[0] } });
  cenas.push({ modelo: 'cta', fala: [b.cta || 'Experimente hoje', b.site ? 'Acesse ' + b.site : ''].filter(Boolean).join('. ') + '.', dados: { titulo: palavras(b.cta || 'Experimente hoje', 6), botao: 'Quero agora', site: b.site } });
  return limparRoteiro(cenas, m);
}

// palavras que cabem na duração: fala a ~2,9 palavras/s, menos o respiro de cada cena e o fechamento
const alvoPalavras = (b) => Math.round((b.duracao - 0.75 * ({ 15: 4.5, 30: 6.5, 45: 8.5 }[b.duracao]) - 1.2) * 2.9);
const contar = (cenas) => cenas.reduce((s, c) => s + c.fala.split(/\s+/).filter(Boolean).length, 0);
function pedidoRoteiro(m) {
  const b = m.briefing;
  const n = { 15: '4 ou 5', 30: '6 ou 7', 45: '8 ou 9' }[b.duracao];
  const alvo = alvoPalavras(b);
  const fmt = { v: 'vertical 9:16', h: 'horizontal 16:9', q: 'quadrado 1:1' }[b.formato];
  const mensagem = [
    `Escreva o roteiro de uma propaganda em motion design de ${b.duracao} segundos, formato ${fmt}, tom ${TONS.find(([t]) => t === b.tom)[1].toLowerCase()}.`,
    `Marca/produto: ${b.marca || '(sem nome)'}`, `O que é: ${b.oque || '-'}`, `Público: ${b.publico || 'geral'}`,
    `Benefícios/recursos:\n${b.beneficios.map((x) => '- ' + x).join('\n') || '- (não informado)'}`,
    `Chamada final (CTA): ${b.cta || 'Experimente'}${b.site ? ' · site/@: ' + b.site : ''}`,
    `Provas reais (use só isto; NUNCA invente números, prêmios ou depoimentos): ${b.prova || 'nenhuma'}`,
    `Depoimento real: ${b.depoimento || 'nenhum'}`,
    `Imagens/prints enviados: ${m.imagens.length ? m.imagens.join(', ') : 'nenhuma'}`,
    '',
    `Estrutura: gancho (prende em 2 s) → problema e benefícios → prova → CTA. Use ${n} cenas. A narração inteira (somando todas as falas) tem NO MÁXIMO ${alvo} palavras: a propaganda precisa caber em ${b.duracao} s. Cada fala tem 1 frase curta (2 no máximo).`,
    'Modelos de cena (campo "modelo") e os "dados" de cada um:',
    '- gancho: {"titulo": texto curto na tela (até 7 palavras), "destaque": uma palavra do título, "icone": nome de ícone}',
    '- abertura: {"titulo": nome da marca, "sub": slogan de até 6 palavras}',
    '- beneficios: {"titulo": até 5 palavras, "itens": [{"icone": "...", "texto": até 5 palavras}] (3 ou 4 itens)}. A fala cita os itens na mesma ordem.',
    '- tela: {"titulo": até 5 palavras, "imagem": nome de uma imagem enviada ou ""} (mostra o app, site ou produto com zoom e cursor)',
    '- numero: {"valor": número, "prefixo": "", "sufixo": "%" ou " clientes" etc, "rotulo": até 6 palavras}. SÓ com número das provas reais.',
    '- comparacao: {"antes": {"titulo": "Antes", "itens": ["..."]}, "depois": {"titulo": "Com ' + (b.marca || 'a marca') + '", "itens": ["..."]}} (2 ou 3 itens curtos em cada)',
    '- depoimento: {"texto": o depoimento real, "autor": nome}. SÓ se houver depoimento real.',
    `- cta: {"titulo": até 6 palavras, "botao": até 3 palavras, "site": "${b.site}"}. Sempre a última cena.`,
    'Ícones disponíveis: ' + ICONES.join(', ') + '.',
    'Regras: português do Brasil, fale com o público usando "você"; nada de promessa falsa, superlativo sem prova ("o melhor do mundo") ou marca de terceiros; a fala é narrada, então escreva números e siglas como se fala.',
    'Responda só com JSON: {"cenas":[{"modelo":"...","fala":"...","dados":{...}}]}',
  ].join('\n');
  return { sistema: 'Você é redator(a) de propagandas curtas em vídeo (motion design) em português do Brasil. Responde somente com JSON válido.', mensagem };
}
function extrairJson(texto) {
  const s = String(texto);
  const cerca = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  const bruto = cerca ? cerca[1] : s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1);
  try { return JSON.parse(bruto); } catch { throw new Error('O modelo não devolveu JSON válido. Tente de novo ou troque de modelo.'); }
}
function escreverRoteiro(id, { provedor, modelo, semIA } = {}) {
  return criarTarefa('Roteiro da propaganda', async ({ log, progresso }) => {
    const m = await ler(id);
    let cenas;
    if (semIA) { cenas = roteiroBase(m); log('Roteiro montado com o modelo pronto (sem IA).'); }
    else {
      const P = await provedores();
      progresso(0.2, 'Pedindo as falas');
      log(`Pedindo o roteiro a ${provedor}${modelo ? ' / ' + modelo : ''}…`);
      const r = await P.llm({ provedor, modelo, ...pedidoRoteiro(m), json: true, cfg: await cfgDe(provedor) });
      cenas = limparRoteiro(extrairJson(r.texto).cenas, m);
      const alvo = alvoPalavras(m.briefing);
      if (contar(cenas) > alvo * 1.2) {
        log(`Ficou longo (${contar(cenas)} palavras para ${alvo}); pedindo para encurtar…`);
        progresso(0.6, 'Encurtando as falas');
        const r2 = await P.llm({ provedor, modelo, json: true, cfg: await cfgDe(provedor), sistema: 'Você edita roteiros de propaganda. Responde somente com JSON válido.',
          mensagem: `Encurte as falas deste roteiro para somarem no máximo ${alvo} palavras no total, sem mudar a ordem, os modelos nem os dados (só o campo "fala"). Mantenha o sentido, o gancho e a chamada final. Responda com o mesmo JSON.

` + JSON.stringify({ cenas: cenas.map(({ modelo, fala, dados }) => ({ modelo, fala, dados })) }) });
        try { const c2 = limparRoteiro(extrairJson(r2.texto).cenas, m); if (contar(c2) < contar(cenas)) cenas = c2; } catch { /* fica o primeiro */ }
      }
      log(`✓ ${cenas.length} cenas, ${contar(cenas)} palavras (alvo até ${alvo}).`);
    }
    const atual = await ler(id);
    atual.roteiro = { cenas, quando: Date.now(), por: semIA ? 'modelo pronto' : provedor };
    await gravar(atual);
    return atual.roteiro;
  });
}

// ---------------------------------------------------------------- render
let _pw = null;
export async function playwright() {
  if (_pw) return _pw;
  const cands = [path.join(path.dirname(process.execPath), 'node_modules', 'playwright'), process.env.APPDATA && path.join(process.env.APPDATA, 'npm', 'node_modules', 'playwright'), path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'playwright'), path.join(RAIZ, 'node_modules', 'playwright')].filter(Boolean);
  for (const c of cands) { try { await fsp.access(path.join(c, 'package.json')); _pw = c; return c; } catch { /* próximo */ } }
  const r = await rodar(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root', '-g'], { limiteMs: 20000 }).catch(() => null);
  const g = r?.saida?.trim(); if (g) { const c = path.join(g, 'playwright'); try { await fsp.access(c); _pw = c; return c; } catch { /* sem playwright */ } }
  throw new Error('Playwright não está instalado (npm i -g playwright && npx playwright install chromium).');
}

const sha = (x) => crypto.createHash('sha1').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex');
let _motorHash = null;
async function motorHash() { if (!_motorHash) _motorHash = sha((await fsp.readFile(path.join(MOTOR, 'cenas.js'), 'utf8')) + (await fsp.readFile(path.join(MOTOR, 'palco.html'), 'utf8'))); return _motorHash; }
fs.watch?.(MOTOR, () => { _motorHash = null; })?.unref?.();

// roda um processo filho e entrega cada linha do stdout
function filho(cmd, args, aoLinha, tarefa) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { windowsHide: true });
    const antes = tarefa.cancelar; tarefa.cancelar = () => { try { p.kill(); } catch { /* já saiu */ } antes?.(); };
    let buf = '', erro = '';
    p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) aoLinha?.(l); } });
    p.stderr.on('data', (d) => { erro += d; });
    p.on('error', rej);
    p.on('close', (c) => { if (buf.trim()) aoLinha?.(buf.trim()); if (tarefa.estado !== 'rodando') rej(new Error('Cancelada')); else if (c === 0) res(); else rej(new Error(`${path.basename(cmd)} saiu com erro: ${erro.trim().split('\n').slice(-3).join(' ').slice(0, 400)}`)); });
  });
}
async function ff(args, limiteMs = 600000) {
  const r = await rodar('ffmpeg', ['-v', 'error', '-y', ...args], { limiteMs });
  if (r.codigo !== 0) throw new Error('ffmpeg: ' + r.erro.trim().split('\n').slice(-2).join(' ').slice(0, 400));
  return r;
}

// efeitos: nome simbólico → [arquivo em sons/, dB], com variante por tom
const SFX = {
  whoosh: { padrao: ['sfx-cc0/transicoes/whoosh-02.mp3', -12], luxo: ['whoosh-longo.wav', -18], divertido: ['whoosh-rapido.wav', -11] },
  whooshLeve: { padrao: ['whoosh-rapido.wav', -21] },
  corte: { padrao: ['sfx-cc0/impactos/impact-punch-medium-000.mp3', -13], divertido: ['impacto-madeira-medio-1.ogg', -8], luxo: ['sfx-cc0/impactos/impact-soft-medium-000.mp3', -16], serio: ['sfx-cc0/impactos/impact-soft-heavy-000.mp3', -13] },
  slam: { padrao: ['impacto-madeira-pesado-1.ogg', -6], luxo: ['boom-cinematico.wav', -13], serio: ['impacto-grave.wav', -10] },
  impacto: { padrao: ['sfx-cc0/impactos/impact-generic-light-001.mp3', -10], divertido: ['sfx-cc0/desenho/boing-cartoon-01.mp3', -15] },
  pop: { padrao: ['pop.wav', -15] },
  tique: { padrao: ['sfx-cc0/interface/tick-001.mp3', -22] },
  tick: { padrao: ['sfx-cc0/interface/tick-002.mp3', -17] },
  ding: { padrao: ['ding.wav', -13] },
  brilho: { padrao: ['brilho.wav', -14] },
  clique: { padrao: ['sfx-cc0/interface/click-001.mp3', -7] },
  swoosh: { padrao: ['swoosh-agudo.wav', -16] },
  errado: { padrao: ['sfx-cc0/interface/error-004.mp3', -21] },
  estrela: { padrao: ['sfx-cc0/interface/pluck-001.mp3', -15] },
  tecla: { padrao: ['sfx-cc0/interface/click-003.mp3', -24] },
  final: { padrao: ['sfx-cc0/vinhetas/vinheta-hit-03.mp3', -9], divertido: ['sfx-cc0/desenho/boing-cartoon-06.mp3', -13], luxo: ['sfx-cc0/impactos/impact-bell-heavy-000.mp3', -17] },
};
function efeitosDe(eventos, tom, total) {
  const l = []; const ult = {};
  for (const e of eventos) {
    const def = SFX[e.som]; if (!def) continue;
    const [arq, db] = def[tom] || def.padrao;
    if (e.t < 0 || e.t > total - 0.05) continue;
    if (ult[e.som] != null && e.t - ult[e.som] < 0.07) continue; // sem metralhadora
    ult[e.som] = e.t;
    l.push([e.t, arq, db]);
  }
  return l.filter(([, a]) => fs.existsSync(path.join(PASTA_SONS, a))).slice(0, 140);
}

async function lufs(arq) {
  const r = await rodar('ffmpeg', ['-hide_banner', '-nostats', '-i', arq, '-af', 'ebur128', '-f', 'null', '-'], { limiteMs: 120000 });
  const m = /I:\s+(-?[\d.]+) LUFS/.exec(r.erro.slice(r.erro.lastIndexOf('Summary')));
  return m ? Number(m[1]) : null;
}

// dados do palco: URLs de arquivo (render) ou HTTP (prévia na tela)
function dadosPalco(m, cenas, { http = false, mascote } = {}) {
  const b = m.briefing; const [W, H] = FORMATOS[b.formato];
  const url = (rel) => (http ? `/api/motion/${m.id}/f/${rel.split(path.sep).join('/')}` : pathToFileURL(path.join(pastaDe(m.id), rel)).href);
  const mq = (n) => (http ? `/mascote/${n}.png` : pathToFileURL(path.join(RAIZ, 'web', 'mascote', n + '.png')).href);
  return {
    W, H, fps: FPS, beat: batida(b.tom), tom: b.tom, marca: b.marca, paleta: b.paleta.length ? b.paleta : null,
    logo: m.logo ? url(path.join('arquivos', m.logo)) : null,
    imagens: Object.fromEntries(m.imagens.map((n) => [n, url(path.join('arquivos', n))])),
    fontes: http ? '/fonts/' : pathToFileURL(path.join(RAIZ, 'web', 'fonts')).href + '/',
    mascote: (mascote ?? b.claquetinha) ? { corpo: mq('corpo'), tampa: mq('tampa') } : null,
    cenas,
  };
}

// linha do tempo: cada cena dura narração + respiro, arredondada para cima em tempos de batida (o corte cai na batida)
function linhaDoTempo(cenas, narr, tom) {
  const beat = batida(tom);
  const MIN = { abertura: 2.2, cta: 3.6, numero: 2.8, tela: 3.0, comparacao: 3.2, beneficios: 2.6 };
  let ini = 0;
  return cenas.map((c, k) => {
    const n = narr[k];
    const lead = k === 0 ? 0.25 : 0.38;
    // o MP3 do edge-tts termina com ~0,7 s de silêncio: o que conta é o fim da última palavra
    const ultima = n.palavras.at(-1);
    const fala = ultima ? Math.min(n.dur, ultima.t + ultima.d) : n.dur;
    let bruto = Math.max(lead + fala + 0.35, MIN[c.modelo] || 2.0);
    if (k === cenas.length - 1) bruto += beat * 2; // segura o fechamento com o acorde final
    const dur = Math.round(Math.ceil(bruto / beat - 0.02) * beat * FPS) / FPS;
    const x = { ...c, ini: Math.round(ini * FPS) / FPS, dur, lead, narrDur: n.dur, arquivo: n.arquivo, palavras: n.palavras.map((w) => ({ w: w.w, t: +(w.t + lead).toFixed(3), d: +w.d.toFixed(3) })) };
    ini += dur;
    return x;
  });
}

const gerando = new Map();
function gerar(id, { cena } = {}) {
  if (gerando.has(id)) throw Object.assign(new Error('Esta propaganda já está sendo gerada.'), { status: 409 });
  const forcar = cena == null ? null : Number(cena);
  return criarTarefa(forcar == null ? 'Propaganda' : `Refazer cena ${forcar + 1}`, async ({ log, progresso, tarefa }) => {
    gerando.set(id, tarefa.id);
    try { return await gerarAgora(id, forcar, { log, progresso, tarefa }); } finally { gerando.delete(id); }
  });
}
async function gerarAgora(id, forcar, { log, progresso, tarefa }) {
  const m = await ler(id);
  const b = m.briefing;
  if (!m.roteiro?.cenas?.length) throw new Error('Escreva o roteiro antes de gerar.');
  const cenas = m.roteiro.cenas.map((c) => limparCena(c, m));
  const base = pastaDe(id), trab = path.join(base, 'trabalho'), aud = path.join(trab, 'audio'), segs = path.join(trab, 'cenas'), conf = path.join(base, 'conferencia');
  for (const d of [aud, segs, conf]) await fsp.mkdir(d, { recursive: true });
  const [W, H] = FORMATOS[b.formato];

  // 1) narração (cache por texto + voz + ritmo)
  progresso(0.02, 'Narração');
  const rate = RATE[b.tom] || '+8%';
  const narr = []; const faltam = [];
  for (const [i, c] of cenas.entries()) {
    const chave = sha([c.fala, b.voz, rate]).slice(0, 10);
    const mp3 = path.join(aud, `n-${chave}.mp3`), js = mp3.replace(/\.mp3$/, '.json');
    try { narr[i] = JSON.parse(await fsp.readFile(js, 'utf8')); await fsp.access(mp3); } catch { narr[i] = null; faltam.push({ i, texto: c.fala, arquivo: mp3 }); }
  }
  if (faltam.length) {
    log(`Narrando ${faltam.length} cena(s) com ${b.voz.replace('pt-BR-', '').replace('Neural', '')}…`);
    const job = path.join(trab, 'narrar.json'), saida = path.join(trab, 'narrar-saida.json');
    await fsp.writeFile(job, JSON.stringify({ voz: b.voz, rate, trechos: faltam }));
    await filho(PY, [path.join(MOTOR, 'narrar.py'), job, saida], null, tarefa);
    for (const r of JSON.parse(await fsp.readFile(saida, 'utf8'))) { if (!r.palavras.length) throw new Error(`A narração da cena ${r.i + 1} veio sem marcas de palavra.`); narr[r.i] = r; await fsp.writeFile(r.arquivo.replace(/\.mp3$/, '.json'), JSON.stringify(r)); }
  } else log('Narração já pronta (sem mudança nas falas).');
  progresso(0.12, 'Narração pronta');

  // 2) linha do tempo e dados do palco
  const tl = linhaDoTempo(cenas, narr, b.tom);
  const total = +(tl.at(-1).ini + tl.at(-1).dur).toFixed(3);
  log(`Duração: ${total.toFixed(1)} s em ${tl.length} cenas (alvo ${b.duracao} s).`);
  if (total > b.duracao * 1.25) log(`⚠ Ficou ${Math.round(total - b.duracao)} s mais longo que o alvo: encurte as falas para chegar perto de ${b.duracao} s.`);
  const dados = dadosPalco(m, tl);
  const mh = await motorHash();
  const ctaBotao = tl.find((c) => c.modelo === 'cta')?.dados?.botao || '';
  const logoInfo = m.logo ? (await fsp.stat(path.join(base, 'arquivos', m.logo)).catch(() => ({ size: 0 }))).size : 0;
  const hashes = tl.map((c, k) => sha([mh, W, H, b.tom, dados.paleta, logoInfo, b.claquetinha, b.marca, c.modelo, c.dados, c.fala, c.palavras, c.dur, c.lead, k, k === tl.length - 1, c.modelo === 'tela' ? [ctaBotao, m.imagens] : 0]).slice(0, 12));
  const saidaDe = (k) => path.join(segs, `c${k}-${hashes[k]}.mp4`);
  const renderizar = [];
  for (let k = 0; k < tl.length; k++) { let ok = false; try { await fsp.access(saidaDe(k)); ok = true; } catch { /* falta */ } if (!ok || k === forcar) renderizar.push({ k, saida: saidaDe(k) }); }
  if (forcar != null && forcar >= tl.length) throw new Error('Essa cena não existe mais no roteiro.');
  log(renderizar.length ? `Renderizando ${renderizar.length} de ${tl.length} cena(s)…` : 'Nenhuma cena mudou: só refazendo o áudio e a montagem.');

  // 3) efeitos sonoros (o palco diz quando cada coisa acontece) → mixagem → render
  progresso(0.13, 'Posicionando efeitos');
  const { eventos } = await rodarPalco({ dados, cenas: [], soEventos: true, trab, tarefa, log });
  const audio = await montarAudio({ tl, eventos, total, b, aud, log });
  progresso(0.18, 'Mixagem pronta');
  let motor = null;
  if (renderizar.length) {
    const avanco = (f, txt) => progresso(0.18 + 0.7 * Math.min(1, f), txt);
    if (process.env.MOTION_MOTOR !== 'proprio') {
      try { await renderHF({ m, tl, dados, total, audio, renderizar, saidaDe, base, trab, tarefa, log, avanco }); motor = 'HyperFrames'; }
      catch (e) { if (tarefa.estado !== 'rodando') throw e; log('⚠ HyperFrames não conseguiu (' + e.message.slice(0, 220) + '). Usando o motor próprio.'); }
    }
    if (!motor) {
      const totalQ = renderizar.reduce((s2, x) => s2 + Math.round(tl[x.k].dur * FPS), 0) || 1;
      const feitos = {};
      await rodarPalco({ dados, cenas: renderizar, trab, tarefa, log, aoQuadro: (o) => { feitos[o.k] = o.n; const f = Object.values(feitos).reduce((s2, v) => s2 + v, 0); avanco(f / totalQ, `Cena ${o.k + 1}: quadro ${o.n} de ${o.de}`); } });
      motor = 'motor próprio (Playwright)';
    }
    log(`Render feito com ${motor}.`);
  }

  // 4) montagem: junta as cenas e põe o som
  const lista = path.join(trab, 'cenas.txt');
  await fsp.writeFile(lista, tl.map((_, k) => `file '${saidaDe(k).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  const mudo = path.join(trab, 'video-mudo.mp4'), tmp = path.join(base, 'propaganda.tmp.mp4'), final = path.join(base, 'propaganda.mp4');
  progresso(0.9, 'Montando o vídeo');
  await ff(['-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', mudo]);
  await ff(['-i', mudo, '-i', audio.mix, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(total), '-movflags', '+faststart', tmp]);
  await fsp.rename(tmp, final);
  // limpa cenas antigas que não fazem mais parte
  const vivos = new Set(tl.map((_, k) => path.basename(saidaDe(k))));
  for (const f of await fsp.readdir(segs)) if (!vivos.has(f) && !f.endsWith('.tmp.mp4')) await fsp.rm(path.join(segs, f), { force: true });

  // 5) conferência: 6 quadros + folha
  progresso(0.95, 'Conferindo quadros');
  const quadros = [];
  for (let i = 0; i < 6; i++) {
    const t = total * (i + 0.5) / 6; const arq = path.join(conf, `q${i + 1}.jpg`);
    await ff(['-ss', t.toFixed(2), '-i', final, '-frames:v', '1', '-q:v', '3', arq]);
    quadros.push({ t: +t.toFixed(2), arquivo: `conferencia/q${i + 1}.jpg`, cena: tl.findIndex((c) => t >= c.ini && t < c.ini + c.dur) + 1 });
  }
  const larg = b.formato === 'h' ? 640 : 360;
  await ff([...quadros.flatMap((q) => ['-i', path.join(base, q.arquivo)]), '-filter_complex', quadros.map((_, i) => `[${i}]scale=${larg}:-2[s${i}]`).join(';') + ';[s0][s1][s2]hstack=3[a];[s3][s4][s5]hstack=3[b];[a][b]vstack', '-q:v', '3', path.join(conf, 'folha.jpg')]);
  const medido = await lufs(final);
  log(`Loudness final: ${medido ?? '?'} LUFS (alvo −14).`);

  const atual = await ler(id);
  atual.ultimo = { quando: Date.now(), duracao: total, motor: motor || atual.ultimo?.motor || null, lufs: medido, efeitos: audio.efeitos, cenas: tl.map((c) => ({ id: c.id, modelo: c.modelo, ini: c.ini, dur: c.dur, palavras: c.palavras, fala: c.fala })), conferencia: quadros, renderizadas: renderizar.map((x) => x.k) };
  await gravar(atual);
  progresso(1, 'Pronto');
  return { video: `/api/motion/${id}/f/propaganda.mp4?v=${atual.ultimo.quando}`, duracao: total, lufs: medido, motor: atual.ultimo.motor, conferencia: quadros };
}

// palco no Playwright (motor próprio): só monta e devolve os efeitos, ou renderiza cenas em MP4
async function rodarPalco({ dados, cenas, soEventos = false, trab, tarefa, log, aoQuadro }) {
  const job = path.join(trab, soEventos ? 'palco-eventos.json' : 'render.json');
  await fsp.writeFile(job, JSON.stringify({ playwright: await playwright(), palco: pathToFileURL(path.join(MOTOR, 'palco.html')).href, dados, fps: FPS, paginas: Math.min(4, cenas.length || 1), cenas, soEventos }));
  let eventos = null, erro = null;
  await filho(process.execPath, [path.join(MOTOR, 'render.cjs'), job], (l) => {
    let o; try { o = JSON.parse(l); } catch { return; }
    if (o.eventos) eventos = o.eventos;
    else if (o.k != null) aoQuadro?.(o);
    else if (o.feito != null) log(`✓ cena ${o.feito + 1} renderizada`);
    else if (o.aviso) log('⚠ ' + o.aviso);
    else if (o.erro) erro = o.erro;
  }, tarefa).catch((e) => { throw new Error(erro || e.message); });
  if (erro) throw new Error(erro);
  return { eventos: eventos || [] };
}

// ---------------------------------------------------------------- HyperFrames (render principal; Apache-2.0, local, sem telemetria)
const HF_DIR = path.join(RAIZ, 'ferramentas', 'hyperframes');
const HF_BIN = path.join(HF_DIR, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
const HF_ENV = { DO_NOT_TRACK: '1', HYPERFRAMES_NO_TELEMETRY: '1', HYPERFRAMES_SKIP_SKILLS: '1' };
const HF_RES = { v: 'portrait', h: 'landscape', q: 'square' };
const cssPalco = () => fs.readFileSync(path.join(MOTOR, 'palco.html'), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
function hf(args, { cwd, aoLinha, tarefa, limiteMs = 30 * 60000 }) {
  return new Promise((res, rej) => {
    const p = spawn(process.execPath, [HF_BIN, ...args], { cwd, windowsHide: true, env: { ...process.env, ...HF_ENV } });
    const antes = tarefa.cancelar; tarefa.cancelar = () => { try { p.kill(); } catch { /* já saiu */ } antes?.(); };
    const relogio = setTimeout(() => p.kill(), limiteMs);
    let saida = '', buf = '';
    const linha = (d) => { saida += d; buf += d; let i; while ((i = buf.search(/[\r\n]/)) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) aoLinha?.(l); } };
    p.stdout.on('data', linha); p.stderr.on('data', linha);
    p.on('error', (e) => { clearTimeout(relogio); rej(e); });
    p.on('close', (c) => {
      clearTimeout(relogio);
      if (tarefa.estado !== 'rodando') return rej(new Error('Cancelada'));
      if (c === 0) return res(saida);
      const e = new Error(saida.split(/\r?\n/).filter((l) => l.trim() && !/@hf-progress/.test(l)).slice(-4).join(' ').slice(0, 500) || 'saiu com código ' + c);
      e.saida = saida; rej(e);
    });
  });
}
// primeiro objeto JSON completo de um texto (a saída pode trazer mais linhas depois)
function primeiroJson(s) {
  const i = s.indexOf('{'); if (i < 0) return null;
  let prof = 0, str = false, esc = false;
  for (let k = i; k < s.length; k++) {
    const ch = s[k];
    if (str) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true; else if (ch === '{') prof++; else if (ch === '}' && --prof === 0) { try { return JSON.parse(s.slice(i, k + 1)); } catch { return null; } }
  }
  return null;
}
async function copiarSeMudou(de, para) {
  try { const [a, b2] = await Promise.all([fsp.stat(de), fsp.stat(para)]); if (a.size === b2.size && a.mtimeMs <= b2.mtimeMs) return; } catch { /* ainda não existe */ }
  await fsp.mkdir(path.dirname(para), { recursive: true }); await fsp.copyFile(de, para);
}
// data/motion/<id>/hf/: projeto HyperFrames com o palco (cenas.js), os arquivos do usuário e o som já mixado.
async function projetoHF({ m, dados, total, audio, base, tarefa, log }) {
  const dir = path.join(base, 'hf');
  try { await fsp.access(path.join(dir, 'hyperframes.json')); }
  catch { log('Criando o projeto HyperFrames…'); await hf(['init', 'hf', '--example', 'blank', '--resolution', HF_RES[m.briefing.formato], '--non-interactive', '--skip-skills'], { cwd: base, tarefa, limiteMs: 180000 }); }
  const A = path.join(dir, 'assets');
  await copiarSeMudou(path.join(MOTOR, 'cenas.js'), path.join(dir, 'cenas.js'));
  for (const n of ['corpo', 'tampa']) await copiarSeMudou(path.join(RAIZ, 'web', 'mascote', n + '.png'), path.join(A, 'mascote', n + '.png'));
  for (const f of ['inter', 'bricolage', 'luckiestguy', 'montserrat', 'nunito900', 'cinzel', 'anton']) await copiarSeMudou(path.join(RAIZ, 'web', 'fonts', f + '.woff2'), path.join(A, 'fonts', f + '.woff2'));
  for (const n of [m.logo, ...m.imagens].filter(Boolean)) await copiarSeMudou(path.join(base, 'arquivos', n), path.join(A, 'arquivos', n));
  await fsp.copyFile(audio.mix, path.join(A, 'mix.wav'));
  const d = {
    ...dados, fontes: 'assets/fonts/', logo: m.logo ? 'assets/arquivos/' + m.logo : null,
    imagens: Object.fromEntries(m.imagens.map((n) => [n, 'assets/arquivos/' + n])),
    mascote: dados.mascote ? { corpo: 'assets/mascote/corpo.png', tampa: 'assets/mascote/tampa.png' } : null,
    cenas: dados.cenas.map(({ arquivo, ...c }) => c),
  };
  const T = total.toFixed(3);
  const titulo = String(m.briefing.marca || 'Propaganda').replace(/[<&>"]/g, '');
  const html = `<!doctype html>
<html lang="pt-BR" data-resolution="${HF_RES[m.briefing.formato]}">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=${d.W}, height=${d.H}">
<title>${titulo}</title>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>${cssPalco()}
html, body { margin: 0; width: ${d.W}px; height: ${d.H}px; overflow: hidden; background: #000; }
#root { position: relative; width: ${d.W}px; height: ${d.H}px; overflow: hidden; }
</style>
</head>
<body>
<!-- Gerado pelo ShortsStudio (Motion Design). O palco é desenhado por cenas.js a partir de window.__DADOS; o GSAP só move o relógio. -->
<div id="root" data-composition-id="main" data-start="0" data-duration="${T}" data-width="${d.W}" data-height="${d.H}" data-fps="${FPS}">
  <div id="palco" class="clip" data-start="0" data-duration="${T}" data-track-index="0"></div>
  <audio id="som" src="assets/mix.wav" data-start="0" data-duration="${T}" data-track-index="1" data-volume="1"></audio>
</div>
<script>window.__DADOS = ${JSON.stringify(d).replace(/</g, '\\u003c')};</script>
<script src="cenas.js"></script>
<script>
  window.__timelines = window.__timelines || {};
  const relogio = { t: 0 };
  const tl = gsap.timeline({ paused: true });
  tl.to(relogio, { t: ${T}, duration: ${T}, ease: "none", onUpdate: () => window.render(relogio.t) }, 0);
  window.__timelines["main"] = tl;
  window.montar(window.__DADOS).then(() => window.render(tl.time()));
</script>
</body>
</html>
`;
  await fsp.writeFile(path.join(dir, 'index.html'), html);
  return dir;
}
// recorta um trecho do vídeo do HyperFrames numa cena com a mesma codificação das outras (para o concat sem reencodar)
async function normalizarCena(de, para, ini, dur) {
  await ff(['-ss', ini.toFixed(3), '-i', de, '-t', dur.toFixed(3), '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-g', String(FPS), '-frames:v', String(Math.round(dur * FPS)), para + '.tmp.mp4']);
  await fsp.rename(para + '.tmp.mp4', para);
}
async function renderHF({ m, tl, dados, total, audio, renderizar, saidaDe, base, trab, tarefa, log, avanco }) {
  await fsp.access(HF_BIN).catch(() => { throw new Error('HyperFrames não está instalado em ferramentas/hyperframes'); });
  const dir = await projetoHF({ m, dados, total, audio, base, tarefa, log });
  // conferência antes do render: erro para (e cai no motor próprio); aviso só vai para o registro
  avanco(0.01, 'HyperFrames: conferindo a composição');
  let chk = null;
  try { const s = await hf(['check', '.', '--json', '--no-craft', '--no-contrast', '--samples', '5', '--budget', '90s'], { cwd: dir, tarefa, limiteMs: 180000 }); chk = primeiroJson(s); }
  catch (e) { if (tarefa.estado !== 'rodando') throw e; chk = primeiroJson(String(e.saida || '')); if (!chk) log('Conferência do HyperFrames: ' + e.message.slice(0, 200)); }
  if (chk) {
    // o relatório vem por seção (lint, runtime, layout, motion, audio…), cada uma com findings
    const itens = Object.entries(chk).flatMap(([sec, v]) => (v && typeof v === 'object' && Array.isArray(v.findings) ? v.findings.map((x) => ({ ...x, sec })) : []));
    const erros = itens.filter((x) => /error/i.test(String(x.severity || '')));
    const avisos = itens.length - erros.length;
    log(`Conferência do HyperFrames: ${chk.ok === false ? 'com erros' : 'ok'} (${erros.length} erro(s), ${avisos} aviso(s)).`);
    // os avisos de "deriva" vêm das formas do fundo, que andam de propósito
    for (const x of [...erros, ...itens.filter((x) => !/error/i.test(x.severity) && !/rotation_pivot_drift|escaped_container/.test(x.code))].slice(0, 4)) log(`  · ${x.sec}/${x.code}: ${String(x.message || '').slice(0, 140)}`);
    await fsp.writeFile(path.join(trab, 'hf-check.json'), JSON.stringify(chk, null, 1));
    if (chk.ok === false && erros.length) throw new Error(`a conferência achou ${erros.length} erro(s): ${erros[0].sec}/${erros[0].code}`);
  }
  // muitas cenas mudaram: renderiza tudo de uma vez; poucas: só os trechos delas (--start/--end)
  const tudo = renderizar.length > tl.length / 2;
  const trechos = tudo ? [{ ini: 0, fim: total, cenas: tl.map((_, k) => k) }] : renderizar.map((x) => ({ ini: tl[x.k].ini, fim: tl[x.k].ini + tl[x.k].dur, cenas: [x.k] }));
  const pesoTotal = trechos.reduce((s, x) => s + (x.fim - x.ini), 0);
  let feito = 0;
  for (const [i, tr] of trechos.entries()) {
    const saida = path.join(trab, `hf-${i}.mp4`);
    const args = ['render', '.', '-o', saida, '--fps', String(FPS), '--quality', 'looks'];
    if (!tudo) args.push('--start', tr.ini.toFixed(3), '--end', tr.fim.toFixed(3));
    log(tudo ? 'HyperFrames: renderizando a propaganda inteira…' : `HyperFrames: renderizando a cena ${tr.cenas[0] + 1}…`);
    let ultimoProg = null;
    await hf(args, { cwd: dir, tarefa, aoLinha: (l) => {
      const mm = /@hf-progress\s+(\{.*\})/.exec(l); if (!mm) return;
      let o; try { o = JSON.parse(mm[1]); } catch { return; }
      ultimoProg = o;
      let f = o.progress ?? o.percent ?? o.pct ?? (o.frame != null && (o.totalFrames || o.total) ? o.frame / (o.totalFrames || o.total) : null);
      if (f == null || !isFinite(f)) return; if (f > 1) f /= 100;
      const etapa = { compile: 'preparando', start_browsers: 'abrindo o navegador', capture: 'quadros', encode: 'codificando', assemble: 'montando', audio: 'som' }[o.code] || o.code || o.stage || o.phase || '';
      avanco(0.05 + 0.9 * (feito + f * (tr.fim - tr.ini)) / pesoTotal, `HyperFrames${etapa ? ' · ' + etapa : ''}: ${Math.round(f * 100)}%${tudo ? '' : ` (cena ${tr.cenas[0] + 1})`}`);
    } });
    if (ultimoProg) await fsp.writeFile(path.join(trab, 'hf-ultimo-progresso.json'), JSON.stringify(ultimoProg));
    for (const k of tr.cenas) await normalizarCena(saida, saidaDe(k), tudo ? tl[k].ini : 0, tl[k].dur);
    await fsp.rm(saida, { force: true });
    feito += tr.fim - tr.ini;
  }
}

async function montarAudio({ tl, eventos, total, b, aud, log }) {
  // trilha composta em código
  const cortes = tl.slice(1).map((c) => c.ini);
  const cta = tl.at(-1).ini;
  const musica = path.join(aud, 'musica.wav');
  await compor({ dur: total, tom: b.tom, cortes, cta, arquivo: musica });
  // voz: cada cena no seu tempo, −15 LUFS
  const voz = path.join(aud, 'voz.wav');
  const vin = [], vf = [];
  tl.forEach((c, i) => { const ms = Math.round((c.ini + c.lead) * 1000); vin.push('-i', c.arquivo); vf.push(`[${i}]aformat=sample_rates=48000:channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`); });
  await ff([...vin, '-filter_complex', `${vf.join(';')};${tl.map((_, i) => `[v${i}]`).join('')}amix=inputs=${tl.length}:normalize=0,apad=whole_dur=${total},atrim=0:${total},highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,loudnorm=I=-15:TP=-2:LRA=7`, '-ar', '48000', '-ac', '2', voz]);
  // efeitos
  const fx = efeitosDe(eventos, b.tom, total);
  const efe = path.join(aud, 'efeitos.wav');
  if (fx.length) {
    const fin = [], fl = [];
    fx.forEach(([t, arq, db], i) => { fin.push('-i', path.join(PASTA_SONS, arq)); const ms = Math.max(0, Math.round(t * 1000)); fl.push(`[${i}]aformat=sample_rates=48000:channel_layouts=stereo,volume=${db}dB,adelay=${ms}|${ms}[f${i}]`); });
    await ff([...fin, '-filter_complex', `${fl.join(';')};${fx.map((_, i) => `[f${i}]`).join('')}amix=inputs=${fx.length}:normalize=0,apad=whole_dur=${total},atrim=0:${total},alimiter=limit=0.7`, '-ar', '48000', efe]);
  } else await ff(['-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`, '-t', String(total), efe]);
  log(`Trilha composta (${b.tom}) e ${fx.length} efeitos posicionados.`);
  // mistura: trilha −15 LUFS baixada ~19 dB sob a voz, sobe no fechamento; trilha e efeitos cedem à voz
  const sobe = cta - 0.5;
  const fc = `[1]loudnorm=I=-15:TP=-2,volume='pow(10,if(lt(t,${sobe}),-18,if(lt(t,${cta}),-18+6*(t-${sobe})/0.5,-15))/20)':eval=frame[mu];` +
    `[0]asplit=3[v][k1][k2];[mu][k1]sidechaincompress=threshold=0.05:ratio=3:attack=20:release=300[mud];` +
    `[2][k2]sidechaincompress=threshold=0.08:ratio=2:attack=5:release=200,volume=-3dB[fxd];` +
    `[v][mud][fxd]amix=inputs=3:normalize=0,alimiter=limit=0.89`;
  const pre = path.join(aud, 'pre-mix.wav');
  await ff(['-i', voz, '-i', musica, '-i', efe, '-filter_complex', fc, '-ar', '48000', pre]);
  // loudnorm em duas passadas: mede e aplica de forma linear (~−14 LUFS, pico −1,5 dBTP)
  const r = await rodar('ffmpeg', ['-hide_banner', '-nostats', '-i', pre, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { limiteMs: 120000 });
  const j = JSON.parse(r.erro.slice(r.erro.lastIndexOf('{'), r.erro.lastIndexOf('}') + 1));
  const mix = path.join(aud, 'mix.wav');
  await ff(['-i', pre, '-af', `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`, '-ar', '48000', mix]);
  return { mix, efeitos: fx.length };
}

// ---------------------------------------------------------------- prints do site do produto (hyperframes capture)
// Só o endereço que o usuário digitou; sem a legenda automática por IA (--skip-vision).
function capturar(id, { url } = {}) {
  let u; try { u = new URL(String(url || '').trim()); } catch { throw Object.assign(new Error('Endereço inválido.'), { status: 400 }); }
  if (!/^https?:$/.test(u.protocol)) throw Object.assign(new Error('O endereço precisa começar com http ou https.'), { status: 400 });
  return criarTarefa('Prints do site', async ({ log, progresso, tarefa }) => {
    const base = pastaDe(id); await ler(id);
    const dir = path.join(base, 'trabalho', 'captura');
    await fsp.rm(dir, { recursive: true, force: true }); await fsp.mkdir(path.dirname(dir), { recursive: true });
    log('Abrindo ' + u.hostname + '…'); progresso(0.1, 'Abrindo o site');
    let saida;
    try { saida = await hf(['capture', u.href, '-o', dir, '--skip-vision', '--max-screenshots', '8', '--timeout', '60s', '--json'], { cwd: base, tarefa, limiteMs: 300000, aoLinha: (l) => { const mm = /CAPTURE_PHASE\s+(\{.*\})/.exec(l); if (mm) { try { const o = JSON.parse(mm[1]); progresso({ browser: 0.15, navigation: 0.3, screenshots: 0.6, assets: 0.8, complete: 0.95 }[o.phase] ?? 0.5, 'Site: ' + o.phase); } catch { /* segue */ } } } }); }
    catch (e) { const t = String(e.saida || e.message); let j = null; try { j = JSON.parse(t.slice(t.lastIndexOf('{"ok"'))); } catch { /* sem json */ } throw new Error(j?.error?.message ? 'Não deu para capturar o site: ' + j.error.message : 'Não deu para capturar o site: ' + e.message.slice(0, 200)); }
    const fotos = (await fsp.readdir(path.join(dir, 'screenshots')).catch(() => [])).filter((x) => /^scroll-\d+\.png$/.test(x)).sort().slice(0, 4);
    if (!fotos.length) throw new Error('O site abriu, mas não saiu nenhum print.');
    const m = await ler(id); const novas = [];
    for (const [i, x] of fotos.entries()) { const n = `site-${u.hostname.replace(/[^a-z0-9]+/gi, '-').slice(0, 30)}-${i + 1}-${novoId(4)}.png`; await fsp.copyFile(path.join(dir, 'screenshots', x), path.join(base, 'arquivos', n)); novas.push(n); }
    m.imagens = [...m.imagens, ...novas].slice(-8);
    let cores = [];
    try { cores = (JSON.parse(await fsp.readFile(path.join(dir, 'extracted', 'tokens.json'), 'utf8')).colors || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8); } catch { /* sem cores */ }
    m.siteCores = cores;
    await gravar(m);
    await fsp.rm(dir, { recursive: true, force: true });
    log(`✓ ${novas.length} print(s) de ${u.hostname}.`);
    return { imagens: novas, cores, saida: (saida || '').length };
  });
}

// ---------------------------------------------------------------- prévia (tempos estimados)
function previa(m, mascote) {
  const cenas = m.roteiro?.cenas?.map((c) => limparCena(c, m)) || [];
  const ult = m.ultimo?.cenas || [];
  const beat = batida(m.briefing.tom);
  let ini = 0;
  const tl = cenas.map((c, k) => {
    const mesmo = ult[k] && ult[k].fala === c.fala;
    let palavrasC, dur;
    const lead = k === 0 ? 0.25 : 0.38;
    if (mesmo) { palavrasC = ult[k].palavras; dur = ult[k].dur; }
    else {
      const ws = c.fala.split(/\s+/).filter(Boolean); let t = lead;
      palavrasC = ws.map((w) => { const d = 0.16 + w.length * 0.045; const x = { w: w.replace(/[.,!?;:]/g, ''), t: +t.toFixed(3), d: +d.toFixed(3) }; t += d + (/[.,!?;:]$/.test(w) ? 0.22 : 0.03); return x; });
      const fim = palavrasC.length ? palavrasC.at(-1).t + palavrasC.at(-1).d : lead + 1;
      dur = Math.ceil(Math.max(fim + 0.32, 2.2) / beat) * beat + (k === cenas.length - 1 ? beat * 2 : 0);
    }
    const x = { ...c, ini: +ini.toFixed(3), dur: +dur.toFixed(3), lead, palavras: palavrasC }; ini += dur; return x;
  });
  return dadosPalco(m, tl, { http: true, mascote });
}

// ---------------------------------------------------------------- abrir no editor
async function abrirNoEditor(id, { nome } = {}) {
  const m = await ler(id);
  const fonte = path.join(pastaDe(id), 'propaganda.mp4');
  try { await fsp.access(fonte); } catch { throw new Error('Gere a propaganda antes de abrir no editor.'); }
  const formato = { v: 'short', q: 'quadrado', h: 'paisagem' }[m.briefing.formato];
  const p = await projetos.criar(corta(nome, 60) || `Propaganda — ${m.briefing.marca || 'sem nome'}`, formato);
  try {
    const dest = await projetos.novoArquivoMidia(p.id, 'propaganda-' + (m.briefing.marca || 'motion'), 'mp4');
    await fsp.copyFile(fonte, dest);
    const midia = await projetos.registrarMidia(p.id, dest, `Propaganda ${m.briefing.marca}`.trim());
    p.midia.push(midia);
    const vid = p.trilhas.find((t) => t.tipo === 'video');
    vid.clipes.push({ id: novoId(8), tipo: 'video', midia: midia.id, nome: midia.nome, inicio: 0, duracao: +midia.duracao.toFixed(3), corte: 0, velocidade: 1, volume: 1, fadeIn: 0, fadeOut: 0, x: 0, y: 0, escala: 1, rot: 0, opacidade: 1, ajuste: 'cobrir' });
    p.roteiro = { tema: m.briefing.oque, texto: (m.roteiro?.cenas || []).map((c) => c.fala).join('\n') };
    p.origem = { tipo: 'motion', motion: id };
    p.nomeado = true;
    await projetos.salvar(p.id, p);
  } catch (e) { await projetos.apagar(p.id).catch(() => {}); throw e; }
  return { id: p.id };
}

// ---------------------------------------------------------------- arquivos (com Range, para o vídeo)
const TIPOS = { '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
async function servir(req, res, base, rel) {
  const alvo = path.resolve(base, rel);
  if (!alvo.startsWith(base + path.sep)) { res.writeHead(400); return res.end(); }
  let st; try { st = await fsp.stat(alvo); } catch { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"erro":"Não encontrado"}'); }
  const cab = { 'content-type': TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
  const fx = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (fx && st.size) {
    const ini = fx[1] === '' ? Math.max(0, st.size - Number(fx[2])) : Number(fx[1]);
    const fim = fx[1] !== '' && fx[2] !== '' ? Math.min(Number(fx[2]), st.size - 1) : st.size - 1;
    if (ini > fim) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...cab, 'content-range': `bytes ${ini}-${fim}/${st.size}`, 'content-length': fim - ini + 1 });
    return fs.createReadStream(alvo, { start: ini, end: fim }).pipe(res);
  }
  const extra = /[?&]baixar=1/.test(req.url) ? { 'content-disposition': `attachment; filename="${path.basename(alvo)}"` } : {};
  res.writeHead(200, { ...cab, ...extra, 'content-length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(alvo).pipe(res);
}

// ---------------------------------------------------------------- rotas
async function corpoJson(req) { const ch = []; for await (const d of req) ch.push(d); const s = Buffer.concat(ch).toString('utf8'); if (!s) return {}; try { return JSON.parse(s); } catch { throw new Error('JSON inválido no pedido'); } }

export async function api(p, M, q, req, res) {
  if (p.length === 1 && M === 'GET') return listar();
  if (p.length === 1 && M === 'POST') return criar((await corpoJson(req)).briefing);
  if (p[1] === 'opcoes' && M === 'GET') return { vozes: VOZES, tons: TONS, modelos: MODELOS, icones: ICONES, duracoes: [15, 30, 45], formatos: [['v', 'Vertical 9:16'], ['h', 'Horizontal 16:9'], ['q', 'Quadrado 1:1']] };
  if (p[1] === 'palco' && M === 'GET' && /^(palco\.html|cenas\.js)$/.test(p[2] || '')) { await servir(req, res, MOTOR, p[2]); return RESPONDIDO; }
  const id = p[1];
  if (!id || !ID_OK.test(id)) return undefined;
  if (p.length === 2 && M === 'GET') return ler(id);
  if (p.length === 2 && M === 'PUT') {
    const b = await corpoJson(req); const m = await ler(id);
    if (b.briefing) m.briefing = limparBriefing(b.briefing);
    if (b.roteiro !== undefined) m.roteiro = b.roteiro ? { ...(m.roteiro || {}), cenas: limparRoteiro(b.roteiro.cenas, m), editado: Date.now() } : null;
    return gravar(m);
  }
  if (p.length === 2 && M === 'DELETE') { if (gerando.has(id)) throw new Error('Espere terminar a geração.'); await fsp.rm(pastaDe(id), { recursive: true, force: true }); return { ok: true }; }
  if (p[2] === 'arquivo' && M === 'POST') return receberArquivo(id, q.get('nome'), q.get('papel'), req);
  if (p[2] === 'arquivo' && p[3] && M === 'DELETE') return apagarArquivo(id, p[3]);
  if (p[2] === 'f' && (M === 'GET' || M === 'HEAD')) {
    const rel = p.slice(3).join('/');
    if (!/^(arquivos\/[^/]+|propaganda\.mp4|conferencia\/[^/]+\.jpg)$/.test(rel)) return undefined;
    await servir(req, res, pastaDe(id), rel); return RESPONDIDO;
  }
  if (p[2] === 'dados' && M === 'GET') return previa(await ler(id), q.get('mascote') == null ? undefined : q.get('mascote') === '1');
  if (p[2] === 'roteiro' && M === 'POST') return escreverRoteiro(id, await corpoJson(req));
  if (p[2] === 'gerar' && M === 'POST') return gerar(id, await corpoJson(req));
  if (p[2] === 'capturar' && M === 'POST') return capturar(id, await corpoJson(req));
  if (p[2] === 'editor' && M === 'POST') return abrirNoEditor(id, await corpoJson(req));
  return undefined;
}
