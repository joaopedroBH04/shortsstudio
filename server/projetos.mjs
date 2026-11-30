// Projetos: um JSON por pasta em projetos/<id>/projeto.json, mídia em projetos/<id>/midia/.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PASTA_PROJETOS, novoId, nomeSeguro, sondar } from './util.mjs';

const ID_OK = /^[a-z0-9]{6,16}$/;
export function pastaDo(id) {
  if (!ID_OK.test(id)) throw new Error('Projeto inválido');
  return path.join(PASTA_PROJETOS, id);
}
const arqDo = (id) => path.join(pastaDo(id), 'projeto.json');

export function projetoVazio(nome, formato = 'short') {
  const tam = { short: [1080, 1920], quadrado: [1080, 1080], paisagem: [1920, 1080] }[formato] || [1080, 1920];
  return {
    versao: 1,
    id: novoId(10),
    nome: nome || 'Short sem nome',
    largura: tam[0], altura: tam[1], fps: 30,
    criado: Date.now(), alterado: Date.now(),
    roteiro: { tema: '', texto: '' },
    midia: [],
    trilhas: [
      { id: novoId(6), tipo: 'legenda', nome: 'Legenda', clipes: [] },
      { id: novoId(6), tipo: 'texto', nome: 'Texto', clipes: [] },
      { id: novoId(6), tipo: 'video', nome: 'Vídeo 1', clipes: [] },
      { id: novoId(6), tipo: 'audio', nome: 'Narração', clipes: [] },
      { id: novoId(6), tipo: 'audio', nome: 'Música', clipes: [] },
    ],
  };
}

export async function listar() {
  await fsp.mkdir(PASTA_PROJETOS, { recursive: true });
  const itens = [];
  for (const d of await fsp.readdir(PASTA_PROJETOS, { withFileTypes: true })) {
    if (!d.isDirectory() || !ID_OK.test(d.name)) continue;
    try {
      const p = JSON.parse(await fsp.readFile(path.join(PASTA_PROJETOS, d.name, 'projeto.json'), 'utf8'));
      const fim = Math.max(0, ...p.trilhas.flatMap((t) => t.clipes.map((c) => c.inicio + c.duracao)));
      let capa = null;
      try { const st = await fsp.stat(path.join(PASTA_PROJETOS, d.name, 'midia', '_capa.jpg')); capa = `/projetos/${p.id}/midia/_capa.jpg?v=${Math.round(st.mtimeMs)}`; } catch { /* sem capa ainda */ }
      let exportados = 0;
      try { exportados = (await fsp.readdir(path.join(PASTA_PROJETOS, d.name, 'exportado'))).filter((x) => x.endsWith('.mp4')).length; } catch { /* nunca exportado */ }
      itens.push({ id: p.id, nome: p.nome, alterado: p.alterado, largura: p.largura, altura: p.altura, duracao: fim, capa, exportados,
        origem: p.origem?.tipo || null, lote: p.origem?.lote || null, pontuacao: p.origem?.pontuacao ?? null, canal: p.canal || null,
        cenas: p.trilhas.filter((t) => t.tipo === 'video').reduce((n, t) => n + t.clipes.filter((c) => c.tipo !== 'cor').length, 0) });
    } catch { /* pasta sem projeto válido: ignora */ }
  }
  return itens.sort((a, b) => b.alterado - a.alterado);
}

export async function criar(nome, formato) {
  const p = projetoVazio(nome, formato);
  await fsp.mkdir(path.join(pastaDo(p.id), 'midia'), { recursive: true });
  await salvar(p.id, p);
  return p;
}

export async function ler(id) {
  return JSON.parse(await fsp.readFile(arqDo(id), 'utf8'));
}

// Grava em arquivo temporário e troca, para um fechamento no meio não corromper o projeto.
export async function salvar(id, projeto) {
  projeto.id = id; projeto.alterado = Date.now();
  const tmp = arqDo(id) + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(projeto, null, 1));
  await fsp.rename(tmp, arqDo(id));
  return projeto;
}

export async function apagar(id) {
  await fsp.rm(pastaDo(id), { recursive: true, force: true });
}

// Registra um arquivo que já está em projetos/<id>/midia/ e devolve a entrada de mídia.
export async function registrarMidia(id, arquivoAbs, nomeMostrado, extra = {}) {
  const info = await sondar(arquivoAbs);
  const base = path.basename(arquivoAbs);
  return {
    id: novoId(8), nome: nomeMostrado || base, tipo: info.tipo,
    url: `/projetos/${id}/midia/${encodeURIComponent(base)}`, arquivo: base,
    duracao: info.duracao, largura: info.largura, altura: info.altura, temAudio: info.temAudio,
    ...extra,
  };
}

// Recebe o corpo de um envio e grava na pasta de mídia com nome único.
export async function gravarEnvio(id, nomeOriginal, req) {
  const pasta = path.join(pastaDo(id), 'midia');
  await fsp.mkdir(pasta, { recursive: true });
  const seguro = nomeSeguro(nomeOriginal);
  const ext = path.extname(seguro) || '.bin';
  const destino = path.join(pasta, `${path.basename(seguro, ext)}-${novoId(5)}${ext.toLowerCase()}`);
  await new Promise((resolve, reject) => {
    const w = fs.createWriteStream(destino);
    req.pipe(w); w.on('finish', resolve); w.on('error', reject); req.on('error', reject);
  });
  return destino;
}

export function caminhoMidia(id, arquivo) {
  const pasta = path.join(pastaDo(id), 'midia');
  const alvo = path.resolve(pasta, arquivo);
  if (!alvo.startsWith(pasta + path.sep)) throw new Error('Caminho de mídia inválido');
  return alvo;
}

export async function novoArquivoMidia(id, base, ext) {
  const pasta = path.join(pastaDo(id), 'midia');
  await fsp.mkdir(pasta, { recursive: true });
  return path.join(pasta, `${nomeSeguro(base)}-${novoId(5)}.${ext}`);
}

// Capa do projeto: um quadro do vídeo desenhado pelo editor (JPEG pequeno).
export async function gravarCapa(id, jpeg) {
  if (!jpeg?.length || jpeg.length > 3 * 1024 * 1024) throw new Error('Capa inválida');
  const pasta = path.join(pastaDo(id), 'midia');
  await fsp.mkdir(pasta, { recursive: true });
  await fsp.writeFile(path.join(pasta, '_capa.jpg'), jpeg);
  return { ok: true };
}

/** Cópia do projeto: o JSON é copiado e a mídia vira hardlink (mesmo disco), sem duplicar espaço. */
export async function duplicar(id) {
  const orig = await ler(id);
  const novo = projetoVazio(orig.nome + ' (cópia)');
  const copia = { ...JSON.parse(JSON.stringify(orig)), id: novo.id, nome: orig.nome + ' (cópia)', criado: Date.now() };
  const pastaNova = path.join(pastaDo(novo.id), 'midia');
  await fsp.mkdir(pastaNova, { recursive: true });
  for (const m of orig.midia) {
    const de = caminhoMidia(id, m.arquivo), para = path.join(pastaNova, m.arquivo);
    try { await fsp.link(de, para); } catch { try { await fsp.copyFile(de, para); } catch { /* arquivo ausente: o editor avisa */ } }
    m.url = `/projetos/${novo.id}/midia/${encodeURIComponent(m.arquivo)}`;
  }
  copia.midia = orig.midia;
  for (const extra of ['_capa.jpg']) { try { await fsp.copyFile(path.join(pastaDo(id), 'midia', extra), path.join(pastaNova, extra)); } catch { /* sem capa */ } }
  await salvar(novo.id, copia);
  return copia;
}
