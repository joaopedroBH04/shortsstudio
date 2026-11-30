// Exportação: o navegador desenha cada quadro (o mesmo compositor da prévia) e manda em JPEG;
// aqui os quadros entram no ffmpeg por pipe e o áudio da linha do tempo é mixado por filtro.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { novoId, nomeSeguro } from './util.mjs';
import { pastaDo, caminhoMidia } from './projetos.mjs';

const emAndamento = new Map();

function filtroAudio(segmentos, id, duracaoTotal) {
  // Cada segmento: { arquivo, inicio, corte, duracao, velocidade, volume, fadeIn, fadeOut }
  const entradas = [], partes = [], rotulos = [];
  segmentos.forEach((s, i) => {
    const vel = Math.min(2, Math.max(0.5, Number(s.velocidade) || 1));
    const dur = Math.max(0.02, Number(s.duracao) || 0);
    const fonte = dur * vel;
    entradas.push('-i', caminhoMidia(id, s.arquivo));
    const f = [
      `atrim=start=${(Number(s.corte) || 0).toFixed(3)}:duration=${fonte.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
      'aformat=sample_rates=48000:channel_layouts=stereo',
    ];
    if (Math.abs(vel - 1) > 0.001) f.push(`atempo=${vel.toFixed(4)}`);
    f.push(`volume=${Math.max(0, Number(s.volume ?? 1)).toFixed(3)}`);
    if (s.fadeIn > 0) f.push(`afade=t=in:st=0:d=${Number(s.fadeIn).toFixed(3)}`);
    if (s.fadeOut > 0) f.push(`afade=t=out:st=${Math.max(0, dur - s.fadeOut).toFixed(3)}:d=${Number(s.fadeOut).toFixed(3)}`);
    const atraso = Math.max(0, Math.round((Number(s.inicio) || 0) * 1000));
    f.push(`adelay=${atraso}:all=1`);
    partes.push(`[${i + 1}:a]${f.join(',')}[a${i}]`);
    rotulos.push(`[a${i}]`);
  });
  if (!rotulos.length) return { entradas: [], filtro: null };
  // alimiter com level=0 para ele não renormalizar a saída por conta própria.
  partes.push(`${rotulos.join('')}amix=inputs=${rotulos.length}:normalize=0:dropout_transition=0,alimiter=limit=0.89:level=0,apad=whole_dur=${duracaoTotal.toFixed(3)}[mix]`);
  return { entradas, filtro: partes.join(';') };
}

// Extrai, para cada clipe de vídeo, os quadros que a exportação vai usar, já na cadência do projeto.
async function extrairVideos(id, pasta, videos, fps) {
  const feitos = [];
  const um = async (v, i) => {
    const dir = path.join(pasta, String(i));
    await fsp.mkdir(dir, { recursive: true });
    const taxa = fps / Math.min(4, Math.max(0.25, Number(v.velocidade) || 1));
    const args = ['-y', '-v', 'error', '-ss', (Number(v.corte) || 0).toFixed(3), '-t', Math.max(0.05, Number(v.fonte) || 0).toFixed(3), '-i', caminhoMidia(id, v.arquivo),
      '-an', '-vf', `fps=${taxa.toFixed(4)},scale='min(iw,1440)':-2`, '-q:v', '2', path.join(dir, '%05d.jpg')];
    await new Promise((resolve, reject) => {
      const p = spawn('ffmpeg', args, { windowsHide: true }); let erro = '';
      p.stderr.on('data', (d) => { erro += d; }); p.on('error', reject);
      p.on('close', (c) => (c === 0 ? resolve() : reject(new Error('Não consegui ler os quadros de ' + v.arquivo + ': ' + erro.trim().slice(-300)))));
    });
    feitos[i] = (await fsp.readdir(dir)).filter((x) => x.endsWith('.jpg')).length;
  };
  // dois por vez para não travar o PC
  for (let i = 0; i < videos.length; i += 2) await Promise.all(videos.slice(i, i + 2).map((v, k) => um(v, i + k)));
  return feitos;
}

export async function iniciar(id, { fps, duracao, largura, altura, audio = [], videos = [], nome, qualidade = 18 }) {
  const pasta = path.join(pastaDo(id), 'exportado');
  await fsp.mkdir(pasta, { recursive: true });
  const arquivo = `${nomeSeguro(nome || 'short')}-${novoId(4)}.mp4`;
  const saida = path.join(pasta, arquivo);
  const { entradas, filtro } = filtroAudio(audio, id, duracao);
  const args = ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0', ...entradas];
  if (filtro) args.push('-filter_complex', filtro, '-map', '0:v', '-map', '[mix]', '-c:a', 'aac', '-b:a', '192k');
  else args.push('-map', '0:v');
  args.push('-vf', `scale=${largura}:${altura}:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p`, '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(qualidade),
    '-r', String(fps), '-t', duracao.toFixed(3), '-movflags', '+faststart', saida);
  const proc = spawn('ffmpeg', args, { windowsHide: true });
  const jobId = novoId(8);
  const pastaQuadros = path.join(pastaDo(id), 'exportado', '_quadros-' + jobId);
  let contagens = [];
  try { if (videos.length) contagens = await extrairVideos(id, pastaQuadros, videos, fps); }
  catch (e) { proc.kill(); await fsp.rm(pastaQuadros, { recursive: true, force: true }); throw e; }
  const job = { id: jobId, projeto: id, proc, erro: '', quadros: 0, saida, arquivo, fim: null, pastaQuadros };
  proc.stderr.on('data', (d) => { job.erro = (job.erro + d).slice(-4000); });
  proc.stdin.on('error', () => { /* o ffmpeg fechou antes: o erro aparece no fim */ });
  job.fim = new Promise((resolve) => proc.on('close', (codigo) => resolve(codigo)));
  emAndamento.set(job.id, job);
  return { job: job.id, videos: contagens };
}

export function arquivoDeQuadro(jobId, indice, n) {
  const job = emAndamento.get(jobId);
  if (!job) throw new Error('Exportação não encontrada');
  return path.join(job.pastaQuadros, String(Number(indice) | 0), String(Math.max(1, Number(n) | 0)).padStart(5, '0') + '.jpg');
}

export async function quadro(jobId, jpeg) {
  const job = emAndamento.get(jobId);
  if (!job) throw new Error('Exportação não encontrada');
  if (job.proc.exitCode != null) throw new Error('O ffmpeg parou: ' + (job.erro.trim() || 'sem mensagem'));
  if (!job.proc.stdin.write(jpeg)) await once(job.proc.stdin, 'drain');
  job.quadros++;
  return { quadros: job.quadros };
}

export async function terminar(jobId) {
  const job = emAndamento.get(jobId);
  if (!job) throw new Error('Exportação não encontrada');
  job.proc.stdin.end();
  const codigo = await job.fim;
  emAndamento.delete(jobId);
  await fsp.rm(job.pastaQuadros, { recursive: true, force: true }).catch(() => {});
  if (codigo !== 0) throw new Error('O ffmpeg falhou: ' + (job.erro.trim() || `código ${codigo}`));
  const st = await fsp.stat(job.saida);
  return { url: `/projetos/${job.projeto}/exportado/${encodeURIComponent(job.arquivo)}`, arquivo: job.saida, bytes: st.size, quadros: job.quadros, projeto: job.projeto };
}

export function cancelar(jobId) {
  const job = emAndamento.get(jobId);
  if (job) { job.proc.kill(); emAndamento.delete(jobId); fsp.rm(job.pastaQuadros, { recursive: true, force: true }).catch(() => {}); }
  return { ok: true };
}
