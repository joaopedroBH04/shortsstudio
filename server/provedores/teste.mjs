// Teste dos provedores gratuitos e sem chave. Saídas em F:\pure\ShortsStudio\data\teste\
//
//   node server/provedores/teste.mjs              roda tudo
//   node server/provedores/teste.mjs edge kokoro  roda só os citados
//   nomes: catalogo testar edge piper kokoro tempos pollinations pollinations-texto claude-cli agente baixar erros
import fs from 'node:fs/promises';
import path from 'node:path';
import { RAIZ } from './comum.mjs';
import * as P from './index.mjs';

const SAIDA = path.join(RAIZ, 'data', 'teste');
const FRASE = 'Nesse mundo, todo estúdio cabe dentro de um computador.\nE cada vídeo começa com uma boa história.';
const quais = process.argv.slice(2);
const resultados = [];

async function caso(nome, fn) {
  if (quais.length && !quais.includes(nome)) return;
  const t0 = Date.now();
  process.stdout.write(`\n== ${nome}\n`);
  try {
    const r = await fn();
    const seg = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`   OK em ${seg}s`, r ?? '');
    resultados.push({ nome, ok: true, seg, r });
  } catch (e) {
    const seg = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`   FALHOU em ${seg}s: ${e.message}`);
    resultados.push({ nome, ok: false, seg, erro: e.message });
  }
}
const exigir = (cond, msg) => { if (!cond) throw new Error(msg); };

await fs.mkdir(SAIDA, { recursive: true });

await caso('catalogo', async () => {
  const ids = new Set();
  for (const p of P.CATALOGO) {
    exigir(!ids.has(p.id), `id repetido: ${p.id}`); ids.add(p.id);
    for (const k of ['id', 'nome', 'tipo', 'gratuito', 'semChave', 'campos', 'modelos', 'ondePegarChave', 'observacao']) exigir(k in p, `${p.id} sem ${k}`);
    if (p.usaChaveDe) exigir(P.CATALOGO.some((x) => x.id === p.usaChaveDe), `${p.id}: usaChaveDe aponta para id inexistente`);
  }
  return `${P.CATALOGO.length} provedores: ${[...ids].join(', ')}`;
});

await caso('testar', async () => {
  const linhas = [];
  for (const id of ['claude-cli', 'kokoro', 'edge', 'piper', 'pollinations', 'pollinations-texto', 'gemini', 'higgsfield', 'pexels']) {
    const r = await P.testar(id, {});
    linhas.push(`\n     ${id}: ${r.ok ? 'ok' : 'NÃO'} - ${r.detalhe}`);
  }
  return linhas.join('');
});

await caso('edge', async () => {
  const v = await P.vozes('edge');
  exigir(v[0]?.idioma === 'pt-BR', 'lista de vozes do Edge sem pt-BR no topo');
  const r = await P.tts({ provedor: 'edge', voz: 'pt-BR-AntonioNeural', texto: FRASE, saida: path.join(SAIDA, 'edge.wav') });
  exigir(r.duracao > 2, 'áudio curto demais');
  return { ...r, vozes: v.length, ptBR: v.filter((x) => x.idioma === 'pt-BR').map((x) => x.id).join(', ') };
});

await caso('piper', async () => {
  const v = await P.vozes('piper');
  exigir(v.length, 'nenhuma voz do Piper instalada');
  const r = await P.tts({ provedor: 'piper', voz: v[0].id, texto: FRASE, saida: path.join(SAIDA, 'piper.wav') });
  exigir(r.duracao > 2, 'áudio curto demais');
  return { ...r, vozes: v.map((x) => x.id).join(', ') };
});

await caso('kokoro', async () => {
  const frio = Date.now();
  const r1 = await P.tts({ provedor: 'kokoro', voz: 'pm_alex', texto: FRASE, saida: path.join(SAIDA, 'kokoro.wav') });
  const tFrio = ((Date.now() - frio) / 1000).toFixed(1);
  const quente = Date.now();
  const r2 = await P.tts({ provedor: 'kokoro', voz: 'pf_dora', texto: FRASE, saida: path.join(SAIDA, 'kokoro-dora.wav'), opcoes: { velocidade: 1.05 } });
  const tQuente = ((Date.now() - quente) / 1000).toFixed(1);
  exigir(r1.duracao > 2 && r2.duracao > 2, 'áudio curto demais');
  return { arquivo: r1.arquivo, duracao: r1.duracao, primeiraChamada: `${tFrio}s`, segundaChamada: `${tQuente}s (áudio de ${r2.duracao}s)` };
});

await caso('tempos', async () => {
  const audio = path.join(SAIDA, 'kokoro.wav');
  const t0 = Date.now();
  const comTexto = await P.tempos({ audio, texto: FRASE, idioma: 'pt' });
  const t1 = Date.now();
  const semTexto = await P.tempos({ audio: path.join(SAIDA, 'edge.wav') });
  const t2 = Date.now();
  await fs.writeFile(path.join(SAIDA, 'tempos.json'), JSON.stringify({ comTexto, semTexto }, null, 1), 'utf8');
  exigir(comTexto.palavras.length === FRASE.split(/\s+/).length, 'número de palavras diferente do texto');
  exigir(comTexto.palavras.every((p, i, a) => p.e > p.s && (i === 0 || p.s >= a[i - 1].s)), 'tempos fora de ordem');
  exigir(comTexto.palavras.at(-1).e <= comTexto.duracao + 0.5, 'tempo além do fim do áudio');
  return {
    comTexto: `${comTexto.casadas}/${comTexto.total} casadas, ${((t1 - t0) / 1000).toFixed(1)}s para ${comTexto.duracao}s de áudio`,
    semTexto: `${semTexto.palavras.length} palavras, ${((t2 - t1) / 1000).toFixed(1)}s para ${semTexto.duracao}s de áudio`,
    amostra: comTexto.palavras.slice(0, 5).map((p) => `${p.w}@${p.s}`).join(' '),
    ouvido: semTexto.palavras.map((p) => p.w).join(' ').slice(0, 120),
  };
});

await caso('pollinations', async () => {
  const r = await P.imagem({ provedor: 'pollinations', prompt: 'a cozy home video studio at night, warm lights, cinematic illustration', largura: 1080, altura: 1920, saida: path.join(SAIDA, 'pollinations.jpg') });
  const st = await fs.stat(r.arquivo);
  exigir(st.size > 20000, 'imagem pequena demais');
  return { ...r, kb: Math.round(st.size / 1024) };
});

await caso('pollinations-texto', async () => {
  const a = await P.llm({ provedor: 'pollinations-texto', sistema: 'Você é um roteirista de vídeos curtos.', mensagem: 'Escreva uma frase de abertura sobre o mar.' });
  exigir(a.texto.length > 10, 'resposta vazia');
  const b = await P.llm({ provedor: 'pollinations', json: true, mensagem: 'Devolva {"cenas": [..]} com 2 cenas curtas (campo "texto") sobre o mar.' });
  const j = JSON.parse(b.texto);
  exigir(Array.isArray(j.cenas), 'JSON sem o campo cenas');
  return { texto: a.texto.slice(0, 120), json: b.texto.replace(/\s+/g, ' ').slice(0, 160) };
});

await caso('claude-cli', async () => {
  const r = await P.llm({ provedor: 'claude-cli', modelo: 'haiku', sistema: 'Responda em uma palavra.', mensagem: 'Responda apenas: OK' });
  return r.texto.slice(0, 100);
});

await caso('agente', async () => {
  const pasta = path.join(SAIDA, 'agente');
  await fs.mkdir(pasta, { recursive: true });
  const logs = [];
  const tarefa = P.agente({ pasta, prompt: 'Responda apenas: OK', onLog: (t) => { logs.push(t); console.log(`   | ${t}`); } });
  exigir(typeof tarefa.cancelar === 'function', 'promise sem .cancelar');
  const r = await tarefa;
  exigir(r.ok, r.erro || `código ${r.codigo}`);
  return { codigo: r.codigo, resultado: r.resultado, linhas: logs.length };
});

await caso('baixar', async () => {
  const r = await P.baixar({ url: 'https://image.pollinations.ai/models', saida: path.join(SAIDA, 'baixar.json') });
  let recusou = false;
  try { await P.baixar({ url: 'file:///C:/Windows/win.ini', saida: path.join(SAIDA, 'nao.txt') }); } catch { recusou = true; }
  exigir(recusou, 'aceitou um endereço que não é http/https');
  return { bytes: r.bytes, recusaFile: recusou };
});

await caso('erros', async () => {
  // Sem chave, cada provedor pago tem de falhar com uma mensagem que diga o que fazer.
  const tentativas = {
    gemini: () => P.llm({ provedor: 'gemini', mensagem: 'oi' }),
    openai: () => P.llm({ provedor: 'openai', mensagem: 'oi' }),
    'gemini-tts': () => P.tts({ provedor: 'gemini-tts', texto: 'oi', saida: path.join(SAIDA, 'x.wav') }),
    elevenlabs: () => P.tts({ provedor: 'elevenlabs', voz: 'x', texto: 'oi', saida: path.join(SAIDA, 'x.wav') }),
    'openai-imagem': () => P.imagem({ provedor: 'openai-imagem', prompt: 'x', saida: path.join(SAIDA, 'x.png') }),
    higgsfield: () => P.video({ provedor: 'higgsfield', prompt: 'x', saida: path.join(SAIDA, 'x.mp4') }),
    'gemini-video': () => P.video({ provedor: 'gemini-video', prompt: 'x', saida: path.join(SAIDA, 'x.mp4') }),
    pexels: () => P.acervo({ provedor: 'pexels', busca: 'mar' }),
    pixabay: () => P.acervo({ provedor: 'pixabay', busca: 'mar', tipo: 'imagem' }),
    desconhecido: () => P.llm({ provedor: 'nao-existe', mensagem: 'oi' }),
  };
  const linhas = [];
  for (const [nome, fn] of Object.entries(tentativas)) {
    let msg = null;
    try { await fn(); } catch (e) { msg = e.message; }
    exigir(msg, `${nome} deveria ter falhado sem chave`);
    linhas.push(`\n     ${nome}: ${msg}`);
  }
  return linhas.join('');
});

P.desligarMotor();
const falhas = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - falhas.length}/${resultados.length} passaram.${falhas.length ? ` Falharam: ${falhas.map((f) => f.nome).join(', ')}` : ''}`);
await fs.writeFile(path.join(SAIDA, 'resultado.json'), JSON.stringify(resultados, null, 1), 'utf8');
process.exit(falhas.length ? 1 : 0);
