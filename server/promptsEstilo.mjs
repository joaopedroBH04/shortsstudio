// Prompts de estilo editáveis (Configurações → Prompts de estilo).
// Guarda só as edições em data/prompts-estilo.json e aplica por cima dos textos originais de estilos.mjs,
// então "Restaurar" volta ao original sem perder nada.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_DADOS } from './util.mjs';
import { ESTILOS_AGENTE, ESTILOS_IMAGEM } from './estilos.mjs';

const ARQ = path.join(PASTA_DADOS, 'prompts-estilo.json');
const ORIGINAL = {
  agente: Object.fromEntries(ESTILOS_AGENTE.map((e) => [e.id, e.instrucao || ''])),
  imagem: Object.fromEntries(ESTILOS_IMAGEM.map((e) => [e.id, e.prefixo || ''])),
};

async function ler() { try { return JSON.parse(await fsp.readFile(ARQ, 'utf8')); } catch { return { agente: {}, imagem: {} }; } }
async function gravar(d) { await fsp.mkdir(PASTA_DADOS, { recursive: true }); const tmp = ARQ + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(d, null, 1)); await fsp.rename(tmp, ARQ); }

/** Aplica as edições nos estilos em memória (chamado ao subir e a cada mudança). */
export async function aplicar() {
  const d = await ler();
  for (const e of ESTILOS_AGENTE) e.instrucao = d.agente?.[e.id] ?? ORIGINAL.agente[e.id];
  for (const e of ESTILOS_IMAGEM) e.prefixo = d.imagem?.[e.id] ?? ORIGINAL.imagem[e.id];
}
await aplicar();

export async function listar() {
  const d = await ler();
  const linha = (tipo, e, campo) => ({ tipo, id: e.id, nome: e.nome, grupo: tipo === 'agente' ? (e.grupo || 'Estilos da casa') : 'Imagens geradas', texto: e[campo] || '', original: ORIGINAL[tipo][e.id], editado: d[tipo]?.[e.id] != null });
  return [...ESTILOS_AGENTE.map((e) => linha('agente', e, 'instrucao')), ...ESTILOS_IMAGEM.map((e) => linha('imagem', e, 'prefixo'))];
}

export async function salvar({ tipo, id, texto }) {
  if (!['agente', 'imagem'].includes(tipo) || !(id in ORIGINAL[tipo])) throw new Error('Estilo desconhecido.');
  const t = String(texto || '').trim().slice(0, 12000);
  if (!t) throw new Error('O prompt não pode ficar vazio. Use "Restaurar" para voltar ao original.');
  const d = await ler(); d[tipo] = { ...(d[tipo] || {}), [id]: t }; await gravar(d); await aplicar();
  return { ok: true };
}

export async function restaurar({ tipo, id }) {
  const d = await ler(); if (d[tipo]) delete d[tipo][id]; await gravar(d); await aplicar();
  return { ok: true };
}

export async function api(p, M, q, req, lerJson) {
  if (p[0] !== 'prompts-estilo') return undefined;
  if (p.length === 1 && M === 'GET') return listar();
  if (p.length === 1 && M === 'POST') return salvar(await lerJson(req));
  if (p[1] === 'restaurar' && M === 'POST') return restaurar(await lerJson(req));
  return undefined;
}
