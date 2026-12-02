#!/usr/bin/env node
// Linha de produção de um episódio cujas cenas já foram animadas (pelo agente ou enviadas como vídeo).
// Faz pela linha de comando o que se faria na tela: montar, dar o acabamento da série e exportar.
//
//   node bin/episodio.mjs montar     <projeto> <mídia das cenas>
//   node bin/episodio.mjs acabamento <projeto> "<título linha 1|linha 2>" <frase da virada (1 = primeira)>
//   node bin/episodio.mjs legenda    <projeto>                 (só põe a legenda na altura segura atual)
//   node bin/episodio.mjs exportar   <projeto> [destino.mp4]
//   node bin/episodio.mjs tudo       <projeto> <mídia> "<título>" <virada> [destino.mp4]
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
  efeitos: { abertura: ['boom-cinematico', 0.45], corte: ['whoosh-rapido', 0.3], subida: ['riser', 0.28], virada: ['glitch', 0.5], cta: ['swoosh-agudo', 0.4] },
  titulo: { fonte: 'Anton', tamanho: 118, cor: '#ffffff', fundo: '#ff6a00', y: -600, rot: -2, ateSeg: 4.2 },
  legenda: { posicao: 'baixo', modelo: 'karaoke' },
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

const [cmd, id, ...resto] = process.argv.slice(2);
const uso = () => { console.error('Uso: node bin/episodio.mjs montar|acabamento|legenda|exportar|tudo <projeto> ... (veja o topo do arquivo)'); process.exit(2); };
if (!id) uso();
await fetch(B + '/canais').catch(() => { console.error(`O ShortsStudio não está aberto em ${URL_APP} (rode npm start).`); process.exit(1); });
try {
  if (cmd === 'montar') console.log('montado:', await montar(id, resto[0]));
  else if (cmd === 'acabamento') console.log('acabamento:', await acabamento(id, resto[0], resto[1]));
  else if (cmd === 'legenda') console.log('legenda:', await legenda(id));
  else if (cmd === 'exportar') console.log('exportado:', await exportar(id, resto[0]));
  else if (cmd === 'tudo') {
    const [midia, titulo, virada, destino] = resto;
    console.log('montado:', await montar(id, midia));
    console.log('acabamento:', await acabamento(id, titulo, virada));
    console.log('exportado:', await exportar(id, destino));
  } else uso();
} catch (e) { console.error('Erro:', e.message); process.exit(1); }
