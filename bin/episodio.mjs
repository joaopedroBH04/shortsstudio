#!/usr/bin/env node
// Linha de produção de um episódio cujas cenas já foram animadas (pelo agente ou enviadas como vídeo).
// Faz pela linha de comando o que se faria na tela: montar, dar o acabamento da série e exportar.
//
//   node bin/episodio.mjs montar     <projeto> <mídia das cenas>
//   node bin/episodio.mjs acabamento <projeto> "<título linha 1|linha 2>" <frase da virada (1 = primeira)>
//   node bin/episodio.mjs legenda    <projeto>                 (só põe a legenda na altura segura atual)
//   node bin/episodio.mjs abertura   <projeto> <segundo em que a ação começa>   (acelera um começo parado)
//   node bin/episodio.mjs exportar   <projeto> [destino.mp4]
//   node bin/episodio.mjs capa       <projeto> "<título linha 1|linha 2>" <segundo do quadro> <nº do episódio> [destino.png]
//   node bin/episodio.mjs tudo       <projeto> <mídia> "<título>" <virada> [destino.mp4]
//                                    (com CAPA_SEG=<segundo> e EP=<nº> no ambiente, gera também a capa ao lado do MP4)
//
// O ShortsStudio precisa estar aberto (npm start). A montagem e a exportação rodam no Chromium do
// Playwright, com o mesmo montar.js e o mesmo exportador da tela, então o resultado é igual ao manual.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { RAIZ } from '../server/util.mjs';
import { playwright as acharPlaywright } from '../server/motion.mjs';
import { compor } from '../server/motion/musica.mjs';

const URL_APP = `http://localhost:${process.env.PORTA || 4830}`;
const B = `${URL_APP}/api`;

// Identidade sonora e visual da série (a mesma dos episódios 1 a 3 de "Por Dentro da Tecnologia").
const SERIE = {
  musica: { tom: 'animado', volume: 0.13 },
  efeitos: { abertura: ['boom-cinematico', 0.45], corte: ['whoosh-rapido', 0.3], subida: ['riser', 0.22], virada: ['brilho', 0.35], cta: ['swoosh-agudo', 0.4] },
  titulo: { fonte: 'Anton', tamanho: 118, cor: '#ffffff', fundo: '#ff6a00', y: -600, rot: -2, ateSeg: 4.2 },
  legenda: { posicao: 'baixo', modelo: 'karaoke' },
  // Capa: quadro do episódio (sem legenda) + o mesmo título do gancho + selo com o nome e o número.
  // Tudo que importa fica entre y=300 e y=1490: dentro do recorte 3:4 da grade do TikTok e acima do contador de visualizações que ela põe embaixo à esquerda.
  capa: { nome: 'RAIO-X TECH', laranja: '#ff6a00', ciano: '#3ff3ff', fundo: '#0b2230' },
};

const api = async (u, corpo, metodo) => {
  const r = await fetch(B + u, { method: metodo || (corpo ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${u}: ${j.erro || r.status}`);
  return j;
};
const nid = () => Math.random().toString(36).slice(2, 10);

async function comNavegador(fn) {
  const { chromium } = createRequire(import.meta.url)(await acharPlaywright());
  const nav = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const p = await nav.newPage({ viewport: { width: 1400, height: 900 } });
    p.on('pageerror', (e) => console.error('[página]', e.message));
    return await fn(p);
  } finally { await nav.close(); }
}

async function montar(id, midia) {
  return comNavegador(async (p) => {
    await p.goto(URL_APP + '/');
    return p.evaluate(async ({ id, midia, legenda }) => {
      const { montar } = await import('/montar.js');
      const projeto = await (await fetch(`/api/projetos/${id}`)).json();
      montar(projeto, { videoInteiro: midia, legenda, destaques: [] });
      const r = await fetch(`/api/projetos/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(projeto) });
      if (!r.ok) throw new Error('não consegui salvar o projeto');
      return projeto.trilhas.map((t) => `${t.nome}: ${t.clipes.length}`).join(', ');
    }, { id, midia, legenda: SERIE.legenda });
  });
}

// Trilha composta na batida dos cortes, efeitos sonoros nos cortes/virada/CTA e título de gancho no topo.
async function acabamento(id, titulo, viradaN) {
  let p = await api(`/projetos/${id}`);
  const frases = p.narracao.frases;
  const total = p.midia.find((m) => m.id === p.narracao.midia).duracao;
  const cortes = frases.slice(1).map((f) => f.inicio);
  const virada = frases[(Number(viradaN) || 0) - 1];
  const cta = frases.at(-1).inicio;

  const wav = path.join(os.tmpdir(), `trilha-${id}.wav`);
  await compor({ dur: total + 0.5, tom: SERIE.musica.tom, cortes, cta, arquivo: wav });
  const env = await fetch(`${B}/projetos/${id}/midia?nome=trilha-eletronica.wav`, { method: 'POST', body: await fs.readFile(wav) });
  const mTrilha = await env.json();
  if (!env.ok) throw new Error(mTrilha.erro);
  await fs.rm(wav, { force: true });

  const som = {};
  for (const [sid] of Object.values(SERIE.efeitos)) som[sid] = (await api(`/sons/${sid}/usar`, { projeto: id })).midia;

  p = await api(`/projetos/${id}`); // usar() grava as mídias dos sons no projeto
  if (!p.midia.some((m) => m.id === mTrilha.id)) p.midia.push(mTrilha);
  const audio = (m, inicio, volume, extra = {}) => ({ id: nid(), tipo: 'audio', midia: m.id, nome: m.nome, inicio: Math.max(0, inicio), duracao: Math.min(m.duracao, total - Math.max(0, inicio)), corte: 0, velocidade: 1, volume, fadeIn: 0, fadeOut: 0, ...extra });
  const fx = (chave, inicio, extra) => { const [sid, vol] = SERIE.efeitos[chave]; return audio(som[sid], inicio, vol, extra); };

  p.trilhas.find((t) => t.nome === 'Música').clipes = [audio(mTrilha, 0, SERIE.musica.volume, { duracao: total, fadeIn: 0.2, fadeOut: 1.2 })];
  let tFx = p.trilhas.find((t) => t.nome === 'Efeitos');
  if (!tFx) { tFx = { id: nid(), tipo: 'audio', nome: 'Efeitos', clipes: [] }; p.trilhas.push(tFx); }
  tFx.clipes = [fx('abertura', 0)];
  for (const c of cortes) if (Math.abs(c - (virada?.inicio ?? -9)) > 0.1) tFx.clipes.push(fx('corte', c - 0.12));
  if (virada) {
    tFx.clipes.push(fx('subida', virada.inicio - som[SERIE.efeitos.subida[0]].duracao + 0.05, { fadeIn: 0.5 }));
    tFx.clipes.push(fx('virada', virada.inicio - 0.05));
  }
  tFx.clipes.push(fx('cta', cta - 0.05));

  const T = SERIE.titulo;
  p.trilhas.find((t) => t.tipo === 'texto').clipes = [{
    id: nid(), tipo: 'texto', inicio: 0, duracao: Math.min(frases[1]?.fim ?? 3, T.ateSeg), x: 0, y: T.y, escala: 1, rot: T.rot, opacidade: 1,
    entrada: { tipo: 'soco', dur: 0.25 }, saida: { tipo: 'fade', dur: 0.2 },
    texto: { conteudo: titulo.split('|').join('\n'), fonte: T.fonte, tamanho: T.tamanho, cor: T.cor, contorno: 0, corContorno: '#000000', fundo: T.fundo, caixaAlta: true, sombra: 18, alinhamento: 'centro', entrelinha: 1.05 },
  }];
  await api(`/projetos/${id}`, p, 'PUT');
  return `trilha + ${tFx.clipes.length} efeitos + título "${titulo}"`;
}

// Abertura mais rápida para um vídeo de cenas que começa parado: o trecho parado (0 → acao) passa em
// velocidade 2x com um zoom de impacto desde o quadro 0, e o resto da 1ª cena estica levemente para que
// a 2ª cena continue começando junto com a 2ª frase (o resto do vídeo fica intacto e sincronizado).
async function abertura(id, acaoStr) {
  const acao = Number(acaoStr);
  const p = await api(`/projetos/${id}`);
  const tCenas = p.trilhas.find((t) => t.nome === 'Cenas');
  const orig = tCenas?.clipes.find((c) => c.inicio === 0) || tCenas?.clipes[0];
  if (!orig) throw new Error('Sem vídeo de cenas na trilha "Cenas".');
  if (tCenas.clipes.length > 1) throw new Error('A abertura já foi ajustada (a trilha "Cenas" tem mais de um clipe).');
  const corte1 = p.narracao.frases[1]?.inicio;
  if (!(acao > 0) || !(corte1 > acao)) throw new Error(`O início da ação (${acao}) precisa vir antes da 2ª frase (${corte1}).`);
  const vel1 = 2, fim1 = acao / vel1;
  const vel2 = (corte1 - acao) / (corte1 - fim1);
  if (vel2 < 0.5) throw new Error(`O resto da 1ª cena ficaria lento demais (${vel2.toFixed(2)}x). Use um início de ação menor.`);
  const base = { ...orig, kf: undefined };
  const a = { ...base, id: nid(), inicio: 0, duracao: fim1, corte: 0, velocidade: vel1,
    kf: { escala: [{ t: 0, v: 1.32, e: 'linear' }, { t: fim1, v: 1, e: 'sai' }], rot: [{ t: 0, v: -3, e: 'linear' }, { t: fim1, v: 0, e: 'sai' }] } };
  const b = { ...base, id: nid(), inicio: fim1, duracao: corte1 - fim1, corte: acao, velocidade: vel2 };
  const c = { ...base, id: nid(), inicio: corte1, duracao: orig.duracao - corte1, corte: corte1, velocidade: 1 };
  for (const x of [a, b, c]) if (!x.kf) delete x.kf;
  tCenas.clipes = [a, b, c];
  await api(`/projetos/${id}`, p, 'PUT');
  return `parado 0–${acao}s em ${vel1}x com zoom de impacto; resto da 1ª cena em ${vel2.toFixed(2)}x; 2ª cena segue em ${corte1}s`;
}

// Leva a legenda de um projeto antigo para a altura segura usada hoje pelo montar.js.
async function legenda(id) {
  // montar.js é código da tela (importa módulos do navegador): lemos só a constante.
  const ALTURA_LEGENDA = Number((await fs.readFile(path.join(RAIZ, 'web', 'montar.js'), 'utf8')).match(/ALTURA_LEGENDA = ([\d.]+)/)?.[1] || 0.15);
  const p = await api(`/projetos/${id}`);
  const y = Math.round(p.altura * ALTURA_LEGENDA);
  let n = 0;
  for (const t of p.trilhas) for (const c of t.clipes) if (c.tipo === 'legenda' && c.y > 0) { c.y = y; n++; }
  await api(`/projetos/${id}`, p, 'PUT');
  return `${n} legenda(s) em y=${y}`;
}

async function exportar(id, destino) {
  const pasta = path.join(RAIZ, 'projetos', id, 'exportado');
  const antes = new Set(await fs.readdir(pasta).catch(() => []));
  const msg = await comNavegador(async (p) => {
    await p.goto(`${URL_APP}/#/editor/${id}`);
    await p.getByRole('button', { name: 'Exportar MP4' }).click({ timeout: 30000 });
    await p.locator('.modal button', { hasText: /^Exportar$/ }).click();
    const t0 = Date.now();
    while (Date.now() - t0 < 40 * 60 * 1000) {
      await p.waitForTimeout(5000);
      const t = await p.locator('.modal p.dica').first().innerText().catch(() => '');
      if (/^Pronto|^Falhou/.test(t)) return t;
    }
    return 'Falhou: passou de 40 minutos';
  });
  if (/^Falhou/.test(msg)) throw new Error(msg);
  const novos = (await fs.readdir(pasta)).filter((f) => f.endsWith('.mp4') && !antes.has(f));
  if (!novos.length) throw new Error('A exportação terminou, mas não achei o MP4 novo em ' + pasta);
  let arq = path.join(pasta, novos[0]);
  if (destino) { await fs.mkdir(path.dirname(path.resolve(destino)), { recursive: true }); await fs.copyFile(arq, destino); arq = path.resolve(destino); }
  return arq;
}

// Capa 1080x1920 no padrão da série. O quadro vem do vídeo das cenas (sem legenda nem título queimados).
async function capa(id, titulo, segundo, numero, destino, { zoom = Number(process.env.CAPA_ZOOM) || 1.06, desloc = Number(process.env.CAPA_DESLOC) || 240 } = {}) {
  const p = await api(`/projetos/${id}`);
  const idCenas = p.trilhas.find((t) => t.nome === 'Cenas')?.clipes[0]?.midia;
  const m = p.midia.find((x) => x.id === idCenas);
  if (!m) throw new Error('O projeto não tem o vídeo das cenas na trilha "Cenas" (rode montar antes).');
  const quadro = path.join(os.tmpdir(), `capa-${id}.png`);
  const { rodar } = await import('../server/util.mjs');
  await rodar(process.env.SHORTS_FFMPEG || 'ffmpeg', ['-y', '-v', 'error', '-ss', String(Number(segundo) || 0), '-i', path.join(RAIZ, 'projetos', id, 'midia', m.arquivo), '-frames:v', '1', quadro]);
  const img = 'data:image/png;base64,' + (await fs.readFile(quadro)).toString('base64');
  await fs.rm(quadro, { force: true });
  const C = SERIE.capa;
  const [l1, l2 = ''] = titulo.toUpperCase().split('|');
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const fonte = async (f) => 'data:font/woff2;base64,' + (await fs.readFile(path.join(RAIZ, 'web', 'fonts', f))).toString('base64');
  const html = `<!doctype html><meta charset="utf-8"><style>
    @font-face { font-family: Anton; src: url(${await fonte('anton.woff2')}); }
    @font-face { font-family: Montserrat; src: url(${await fonte('montserrat.woff2')}); font-weight: 100 900; }
    html, body { margin: 0; }
    #c { width: 1080px; height: 1920px; position: relative; overflow: hidden; background: ${C.fundo}; }
    #c > img.fundo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: blur(40px) brightness(.7); transform: scale(1.3); }
    #c > img.quadro { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: translateY(${desloc}px) scale(${zoom}); }
    .sombra { position: absolute; inset: 0; background:
      linear-gradient(180deg, rgba(5,18,26,.92) 0%, rgba(5,18,26,.55) 30%, rgba(5,18,26,0) 44%),
      linear-gradient(0deg, rgba(5,18,26,.9) 0%, rgba(5,18,26,.35) 20%, rgba(5,18,26,0) 32%),
      radial-gradient(ellipse at 50% 55%, rgba(0,0,0,0) 55%, rgba(0,0,0,.45) 100%); }
    .titulo { position: absolute; top: 330px; left: 50px; right: 50px; text-align: center; font-family: Anton; line-height: 1.02; letter-spacing: 1px; }
    .l1 { font-size: 150px; color: #fff; text-shadow: 0 8px 0 rgba(0,0,0,.55), 0 0 30px rgba(0,0,0,.6); }
    .l2 { margin-top: 18px; }
    .l2 span { display: inline-block; font-size: 138px; color: #fff; background: ${C.laranja}; padding: 6px 34px 14px; border-radius: 18px; transform: rotate(-2deg); box-shadow: 0 14px 0 rgba(0,0,0,.35), 0 0 60px rgba(255,106,0,.45); }
    .selo { position: absolute; left: 50%; top: 1370px; transform: translateX(-50%); display: flex; align-items: center; gap: 22px; padding: 14px 34px 14px 16px; border-radius: 999px; border: 4px solid ${C.ciano}; background: rgba(5,18,26,.78); box-shadow: 0 0 34px rgba(63,243,255,.55), inset 0 0 18px rgba(63,243,255,.25); white-space: nowrap; }
    .num { font-family: Anton; font-size: 64px; line-height: 1; color: ${C.fundo}; background: ${C.ciano}; border-radius: 999px; min-width: 92px; height: 92px; display: grid; place-items: center; padding: 0 10px; box-sizing: border-box; }
    .nome { font-family: Montserrat; font-weight: 900; font-size: 40px; letter-spacing: 3px; color: #fff; }
  </style><div id="c"><img class="fundo" src="${img}"><img class="quadro" src="${img}"><div class="sombra"></div>
    <div class="titulo"><div class="l1">${esc(l1)}</div>${l2 ? `<div class="l2"><span>${esc(l2)}</span></div>` : ''}</div>
    <div class="selo"><div class="num">#${esc(String(numero || ''))}</div><div class="nome">${esc(C.nome)}</div></div></div>`;
  const alvo = path.resolve(destino || path.join(RAIZ, 'projetos', id, 'exportado', 'capa.png'));
  await fs.mkdir(path.dirname(alvo), { recursive: true });
  await comNavegador(async (pg) => {
    await pg.setViewportSize({ width: 1080, height: 1920 });
    await pg.setContent(html, { waitUntil: 'networkidle' });
    await pg.evaluate(() => document.fonts.ready);
    await pg.locator('#c').screenshot({ path: alvo });
  });
  return alvo;
}

const [cmd, id, ...resto] = process.argv.slice(2);
const uso = () => { console.error('Uso: node bin/episodio.mjs montar|acabamento|legenda|exportar|tudo <projeto> ... (veja o topo do arquivo)'); process.exit(2); };
if (!id) uso();
await fetch(B + '/canais').catch(() => { console.error(`O ShortsStudio não está aberto em ${URL_APP} (rode npm start).`); process.exit(1); });
try {
  if (cmd === 'montar') console.log('montado:', await montar(id, resto[0]));
  else if (cmd === 'acabamento') console.log('acabamento:', await acabamento(id, resto[0], resto[1]));
  else if (cmd === 'legenda') console.log('legenda:', await legenda(id));
  else if (cmd === 'abertura') console.log('abertura:', await abertura(id, resto[0]));
  else if (cmd === 'exportar') console.log('exportado:', await exportar(id, resto[0]));
  else if (cmd === 'tudo') {
    const [midia, titulo, virada, destino] = resto;
    console.log('montado:', await montar(id, midia));
    console.log('acabamento:', await acabamento(id, titulo, virada));
    const mp4 = await exportar(id, destino);
    console.log('exportado:', mp4);
    if (process.env.CAPA_SEG) console.log('capa:', await capa(id, titulo, process.env.CAPA_SEG, process.env.EP, mp4.replace(/\.mp4$/i, '') + '-capa.png'));
  } else if (cmd === 'capa') console.log('capa:', await capa(id, resto[0], resto[1], resto[2], resto[3]));
  else uso();
} catch (e) { console.error('Erro:', e.message); process.exit(1); }
