// Tempo de cada palavra com faster-whisper (local, CPU).
import { apagar, arquivoTemp, existe, paraWav } from './comum.mjs';
import { pedir } from './motor.mjs';

/**
 * -> { palavras: [{ w, s, e }], duracao }   (s/e em segundos)
 * Se `texto` vier, as palavras devolvidas são as do texto original (grafia certa), com os
 * tempos do que o Whisper ouviu. Extras devolvidos: casadas/total (qualidade do alinhamento).
 */
export async function tempos({ audio, texto, idioma = 'pt', modelo = 'small', timeout } = {}) {
  if (!audio || !(await existe(audio))) throw new Error(`Áudio não encontrado para medir os tempos: ${audio}`);
  // Reamostra para WAV mono 16 kHz com ffmpeg; o Python lê o array direto (abrir pelo PyAV quebra).
  const tmp = await arquivoTemp('-16k.wav');
  try {
    await paraWav(audio, tmp, { taxa: 16000 });
    // `timeout` (ms) é opcional: vídeos longos passam dos 15 min padrão do motor.
    const r = await pedir('tempos', { audio: tmp, texto: texto || '', idioma, modelo }, timeout ? { timeout: Number(timeout) } : {});
    return { palavras: r.palavras, duracao: r.duracao, casadas: r.casadas, total: r.total };
  } finally { await apagar(tmp); }
}
