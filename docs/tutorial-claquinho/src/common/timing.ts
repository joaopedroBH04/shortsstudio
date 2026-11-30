import tempos from "../../tempos.json";

export const FPS = 30;
export const W = 1080;
export const H = 1920;
export const sToF = (s: number) => Math.round(s * FPS);

export type Frase = { n: number; texto: string; inicio: number; fim: number };
export type Palavra = { w: string; s: number; e: number };

export const FRASES: Frase[] = tempos.frases;
export const PALAVRAS: Palavra[] = tempos.palavras;
export const DURACAO_S: number = tempos.duracao;
export const TOTAL_FRAMES = sToF(DURACAO_S) + 12; // meio segundo de respiro no fim

/** Cada cena vai do começo da sua frase até o começo da próxima (sem buraco entre cenas). */
export const faixaDaFrase = (n: number) => {
  const i = FRASES.findIndex((x) => x.n === n);
  const ini = FRASES[i].inicio;
  const fim = i + 1 < FRASES.length ? FRASES[i + 1].inicio : DURACAO_S + 0.4;
  return { from: sToF(ini), durationInFrames: sToF(fim) - sToF(ini), ini, fim };
};

export const palavrasDaFrase = (n: number): Palavra[] => {
  const f = FRASES.find((x) => x.n === n)!;
  return PALAVRAS.filter((p) => p.s >= f.inicio - 0.001 && p.s < f.fim - 0.001);
};

/** 0..1: quanto o Claquinho está "falando" agora (sobe rápido no começo de cada palavra e cai). */
export const fala = (t: number) => {
  let v = 0;
  for (const p of PALAVRAS) {
    if (p.s > t) break;
    const dt = t - p.s;
    const dur = Math.max(0.12, Math.min(0.45, p.e - p.s));
    if (dt < dur) v = Math.max(v, Math.sin((dt / dur) * Math.PI));
  }
  return v;
};

/** Tempo (s) desde o começo da palavra mais recente; serve para bater a claquete. */
export const desdePalavra = (t: number) => {
  let ult = -99;
  for (const p of PALAVRAS) { if (p.s > t) break; ult = p.s; }
  return t - ult;
};
