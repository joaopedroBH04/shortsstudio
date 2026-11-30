// Prompts mãe de roteiro: um pedido curto e completo por situação, editável em Configurações.
// Curtos de propósito (gastam poucos tokens) e com marcadores trocados na hora:
//   {tema} {segundos} {palavras} {canal} — o canal ativo entra em {canal} (vazio se não houver).
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS, novoId } from './util.mjs';

const ARQ = path.join(PASTA_DADOS, 'prompts-mae.json');
const REGRAS = `Formato: uma frase por linha (cada linha vira uma cena), 6 a 16 palavras por frase, a primeira é o gancho. Só as frases: sem título, numeração, emojis ou indicação de cena. Números por extenso.`;

export const PADRAO = [
  { id: 'historia', nome: 'História "Nesse mundo"', situacao: 'Ficção curta com regra absurda e virada emocional', tipo: 'historia', segundos: 60,
    texto: `Escreva a narração de um Short de {segundos} s (~{palavras} palavras) em português do Brasil.\nTema: {tema}\nAbra com a regra do mundo ("Nesse mundo, ..."). Narrador em primeira pessoa com um problema causado pela regra. Virada emocional na última ou penúltima frase.\n{canal}\n${REGRAS}` },
  { id: 'real', nome: 'História real', situacao: 'Caso verídico contado a partir de uma pergunta', tipo: 'real', segundos: 75,
    texto: `Escreva a narração de um Short de {segundos} s (~{palavras} palavras) em português do Brasil sobre um caso real.\nTema: {tema}\nAbra com UMA pergunta que dá vontade de saber a resposta; guarde a resposta para o fim. Cada frase traz um fato novo. Nada de fala, data ou número inventado; lenda é dita como lenda.\n{canal}\n${REGRAS}` },
  { id: 'fatos', nome: 'Fatos curiosos (lista)', situacao: 'Três fatos rápidos, do bom para o melhor', tipo: 'curiosidade', segundos: 30,
    texto: `Escreva a narração de um Short de {segundos} s (~{palavras} palavras) com 3 fatos curiosos verdadeiros.\nTema: {tema}\nGancho que promete o último fato como o mais chocante. Um fato por bloco de 2 ou 3 frases, do menos ao mais surpreendente. Só fatos que você tem certeza; sem números duvidosos.\n{canal}\n${REGRAS}` },
  { id: 'curiosidade', nome: 'Curiosidade (por que...?)', situacao: 'Uma pergunta explicada com prova', tipo: 'curiosidade', segundos: 45,
    texto: `Escreva a narração de um Short de {segundos} s (~{palavras} palavras) que responde a uma pergunta.\nTema: {tema}\nPergunta no gancho, mistério em 1 frase, explicação simples, a prova ("dá para ver quando...") e um fecho que surpreende. Linguagem de quem explica para um amigo.\n{canal}\n${REGRAS}` },
  { id: 'terror', nome: 'Terror (regras de sobrevivência)', situacao: 'Segunda pessoa, tensão crescente', tipo: 'terror', segundos: 60,
    texto: `Escreva a narração de um Short de terror de {segundos} s (~{palavras} palavras), falando direto com quem assiste ("você").\nTema: {tema}\nTrês regras de sobrevivência, tensão crescente, e um fecho que deixa uma escolha ou dúvida. Sem violência explícita.\n{canal}\n${REGRAS}` },
  { id: 'infantil', nome: 'Infantil', situacao: 'Historinha gentil com lição sem sermão', tipo: 'infantil', segundos: 45,
    texto: `Escreva a narração de um Short infantil de {segundos} s (~{palavras} palavras) para crianças de 3 a 8 anos.\nTema: {tema}\nFrases bem curtas, vocabulário simples, um bichinho ou criança protagonista, humor físico, uma pequena lição no fim sem dizer que é lição. Nada de medo ou perigo imitável.\n{canal}\n${REGRAS}` },
  { id: 'resumo', nome: 'Resumo (livro, jogo, saga)', situacao: 'Uma história inteira em um fio só', tipo: 'resumo', segundos: 90,
    texto: `Escreva a narração de um Short de {segundos} s (~{palavras} palavras) que resume uma obra.\nTema: {tema}\nConte em um fio só, na ordem que mais emociona, com os fatos da obra conferidos. Gancho com o momento mais forte. Não invente acontecimentos nem use falas protegidas.\n{canal}\n${REGRAS}` },
  { id: 'quiz', nome: 'Quiz que faz comentar', situacao: 'Pergunta com resposta no fim e convite para comentar', tipo: 'curiosidade', segundos: 30,
    texto: `Escreva a narração de um Short de quiz de {segundos} s (~{palavras} palavras).\nTema: {tema}\nUma pergunta com 3 opções ditas em voz alta, uma pausa ("pensa rápido"), a resposta certa com uma explicação de uma frase e um convite honesto para comentar o que a pessoa chutou. Resposta 100% correta.\n{canal}\n${REGRAS}` },
];

async function ler() { try { return JSON.parse(await fsp.readFile(ARQ, 'utf8')); } catch { return { meus: [], editados: {} }; } }
async function gravar(d) { await fsp.mkdir(PASTA_DADOS, { recursive: true }); const tmp = ARQ + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(d, null, 1)); await fsp.rename(tmp, ARQ); }

/** Padrões (com as edições do usuário por cima) + os criados por ele. */
export async function listar() {
  const d = await ler();
  const padroes = PADRAO.map((p) => ({ ...p, ...(d.editados?.[p.id] || {}), padrao: true, editado: !!d.editados?.[p.id] }));
  return [...padroes, ...(d.meus || []).map((p) => ({ ...p, padrao: false }))];
}

export async function salvar(dados) {
  const d = await ler();
  const limpo = { nome: String(dados.nome || '').trim().slice(0, 80), situacao: String(dados.situacao || '').trim().slice(0, 160), tipo: String(dados.tipo || 'livre'), segundos: Math.min(300, Math.max(10, Number(dados.segundos) || 60)), texto: String(dados.texto || '').trim().slice(0, 6000) };
  if (!limpo.nome) throw new Error('Dê um nome ao prompt mãe.');
  if (!limpo.texto.includes('{tema}')) throw new Error('O texto precisa ter o marcador {tema}, onde entra o tema do vídeo.');
  if (PADRAO.some((p) => p.id === dados.id)) { d.editados = { ...(d.editados || {}), [dados.id]: limpo }; await gravar(d); return { id: dados.id, ...limpo }; }
  const id = dados.id && (d.meus || []).some((p) => p.id === dados.id) ? dados.id : 'm' + novoId(8);
  d.meus = [...(d.meus || []).filter((p) => p.id !== id), { id, ...limpo }];
  await gravar(d); return { id, ...limpo };
}

export async function apagar(id) {
  const d = await ler();
  if (PADRAO.some((p) => p.id === id)) { if (d.editados) delete d.editados[id]; }  // padrão: volta ao original
  else d.meus = (d.meus || []).filter((p) => p.id !== id);
  await gravar(d); return { ok: true };
}

/** Monta o pedido final para o modelo de texto. */
export async function montar(id, { tema, segundos, canal = '', texto: textoProprio }) {
  const p = String(textoProprio || '').includes('{tema}') ? { texto: String(textoProprio), segundos } : (await listar()).find((x) => x.id === id);
  if (!p) return null;
  const s = Number(segundos) || p.segundos || 60;
  const texto = p.texto.replaceAll('{tema}', tema).replaceAll('{segundos}', String(s)).replaceAll('{palavras}', String(Math.round((s / 60) * 155))).replaceAll('{canal}', canal || '').replace(/\n{3,}/g, '\n\n');
  return { sistema: 'Roteirista de Shorts narrados. Responda só com as frases.', mensagem: texto.trim() };
}

export async function api(p, M, q, req, lerJson) {
  if (p.length === 1 && M === 'GET') return listar();
  if (p.length === 1 && M === 'POST') return salvar(await lerJson(req));
  if (p.length === 2 && M === 'DELETE') return apagar(p[1]);
  return undefined;
}
