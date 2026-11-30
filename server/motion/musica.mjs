// Trilha própria da propaganda, composta em código (sem licença de terceiros): um estilo por tom.
// Os cortes das cenas caem em tempos da batida; prato (ou swell, no luxo) em cada corte, subida antes do CTA,
// acorde final. Saída: WAV 48 kHz estéreo 16 bits.
import fsp from 'node:fs/promises';

const SR = 48000;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const ESTILOS = {
  animado: { bpm: 124, prog: [[48, 52, 55, 60], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 53]] },     // C G Am F
  divertido: { bpm: 128, prog: [[41, 45, 48, 53], [48, 52, 55, 60], [50, 53, 57, 62], [46, 50, 53, 58]] },   // F C Dm Bb
  serio: { bpm: 100, prog: [[45, 48, 52, 57], [41, 45, 48, 53], [48, 52, 55, 60], [43, 47, 50, 55]] },       // Am F C G
  luxo: { bpm: 88, prog: [[50, 53, 57, 64], [46, 50, 53, 57], [43, 46, 50, 57], [45, 49, 52, 55]] },         // Dm9 Bbmaj7 Gm9 A7
};
export const batida = (tom) => 60 / (ESTILOS[tom] || ESTILOS.animado).bpm;

/** compor({ dur, tom, cortes:[s], cta:s, arquivo }) */
export async function compor({ dur, tom = 'animado', cortes = [], cta = null, arquivo }) {
  const E = ESTILOS[tom] || ESTILOS.animado;
  const BEAT = 60 / E.bpm, BAR = BEAT * 4;
  const N = Math.round(SR * dur);
  const L = new Float32Array(N), R = new Float32Array(N);
  let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  const add = (i, v, pan = 0) => { if (i < 0 || i >= N) return; L[i] += v * (1 - Math.max(0, pan)); R[i] += v * (1 + Math.min(0, pan)); };
  const acorde = (t) => E.prog[Math.floor(t / BAR) % E.prog.length];
  const c0 = cortes.length ? cortes[0] : BAR;
  const fecho = cta ?? dur - BAR;
  // 0 intro (1ª cena), 1 corpo, 2 virada (1 tempo antes do CTA), 3 fechamento
  const sec = (t) => (t < c0 ? 0 : t < fecho - BEAT * 2 ? 1 : t < fecho ? 2 : 3);
  const duck = (t) => { const ph = ((t % BEAT) + BEAT) % BEAT; return 1 - (tom === 'luxo' ? 0.25 : 0.5) * Math.exp(-ph * 9); };
  const fimAc = Math.max(fecho + BEAT, dur - BEAT * 3);
  const fimMusica = fimAc;

  // ---- instrumentos
  const bumbo = (t0, g = 0.6) => { const i0 = Math.round(t0 * SR); let ph = 0; for (let k = 0; k < SR * 0.35; k++) { const tt = k / SR; const f = 45 + 110 * Math.exp(-tt * 28); ph += 2 * Math.PI * f / SR; add(i0 + k, Math.sin(ph) * Math.exp(-tt * 7) * g + (k < 60 ? rnd() * 0.2 * g : 0)); } };
  const palma = (t0, g) => { const i0 = Math.round(t0 * SR); let lp = 0; for (let k = 0; k < SR * 0.22; k++) { const tt = k / SR; const env = Math.exp(-tt * 30) + 0.6 * Math.exp(-Math.max(0, tt - 0.012) * 30) * (tt > 0.012) + 0.4 * Math.exp(-Math.max(0, tt - 0.024) * 18) * (tt > 0.024); const n = rnd(); lp += (n - lp) * 0.45; add(i0 + k, (n - lp) * env * g, (k % 2) * 0.1); } };
  const chimbal = (t0, g, dec = 70) => { const i0 = Math.round(t0 * SR); let prev = 0; for (let k = 0; k < SR * 0.05; k++) { const n = rnd(); const hp = n - prev; prev = n; add(i0 + k, hp * Math.exp(-k / SR * dec) * g, 0.3); } };
  const prato = (t0, g = 0.12, d = 2.6) => { const i0 = Math.round(t0 * SR); let prev = 0; for (let k = 0; k < SR * 1.6; k++) { const n = rnd(); const hp = n - prev; prev = n; add(i0 + k, hp * Math.exp(-k / SR * d) * g, (k % 3 - 1) * 0.2); } };
  const swell = (t1, g = 0.1) => { const len = BEAT * 2, i0 = Math.round((t1 - len) * SR); let lp = 0; for (let k = 0; k < SR * len; k++) { const p = k / (SR * len); lp += (rnd() - lp) * (0.01 + 0.2 * p); add(i0 + k, lp * p * p * g * 3); } };
  const baixo = (t0, nota, len, g = 0.42, brilho = 0.08) => { const f = mtof(nota); const i0 = Math.round(t0 * SR); let ph = 0, lp = 0; for (let k = 0; k < SR * len; k++) { const tt = k / SR; ph = (ph + f / SR) % 1; const saw = 2 * ph - 1; lp += (saw - lp) * brilho; const env = Math.min(1, tt * 400) * Math.exp(-tt * (len > 0.5 ? 1.2 : 5)) * Math.min(1, (len - tt) * 40); add(i0 + k, (lp * 0.8 + Math.sin(2 * Math.PI * ph) * 0.6) * env * g * duck(t0 + tt)); } };
  const voz = (t0, len, notas, g, brilho, pan, ataque = 200, decai = null) => {
    const i0 = Math.round(t0 * SR); const ph = notas.map(() => [0, 0.33, 0.66]); const lp = [0, 0];
    for (let k = 0; k < SR * len; k++) {
      const tt = k / SR; let v = 0;
      notas.forEach((m, j) => { const f = mtof(m); [-0.12, 0, 0.12].forEach((d, q) => { ph[j][q] = (ph[j][q] + f * Math.pow(2, d / 12) / SR) % 1; v += 2 * ph[j][q] - 1; }); });
      v /= notas.length * 3; lp[0] += (v - lp[0]) * brilho; lp[1] += (lp[0] - lp[1]) * brilho;
      const env = Math.min(1, tt * ataque) * Math.exp(-tt * (decai ?? (len < 0.3 ? 9 : 0.6))) * Math.min(1, (len - tt) * 20);
      add(i0 + k, lp[1] * env * g * duck(t0 + tt), pan);
    }
  };
  // marimba/piano: seno com harmônicos e decaimento rápido
  const pluck = (t0, nota, g, pan = 0, dec = 9, harm = 0.35) => { const f = mtof(nota); const i0 = Math.round(t0 * SR); for (let k = 0; k < SR * 0.6; k++) { const tt = k / SR; const w = 2 * Math.PI * f * tt; add(i0 + k, (Math.sin(w) + harm * Math.sin(2 * w) * Math.exp(-tt * 14) + 0.12 * Math.sin(3 * w) * Math.exp(-tt * 20)) * Math.exp(-tt * dec) * Math.min(1, tt * 800) * g, pan); } };

  // ---- arranjo
  const tempos = Math.floor(fimMusica / BEAT);
  for (let b = 0; b < tempos; b++) {
    const t = b * BEAT, s = sec(t), ch = acorde(t);
    if (tom === 'animado') {
      if (s !== 2 || b % 2 === 0) bumbo(t);
      if ((s === 1 || s === 3) && b % 2 === 1) palma(t, 0.3);
      for (let q = 0; q < 4; q++) { if (s === 2 || (s === 0 && q % 2)) continue; chimbal(t + q * BEAT / 4, 0.08 * (q === 2 ? 1 : 0.45)); }
      for (let q = 0; q < 2; q++) if (s !== 2) baixo(t + q * BEAT / 2, ch[0] - 12 + (q ? 12 : 0), BEAT / 2 - 0.01);
      if (s !== 2) voz(t + BEAT / 2, 0.2, ch.slice(1).map((m) => m + 12), s === 0 ? 0.5 : 0.7, 0.22, b % 2 ? 0.25 : -0.25);
      if (s === 1 || s === 3) for (let q = 0; q < 4; q++) pluck(t + q * BEAT / 4, ch[[0, 1, 2, 3, 2, 1, 3, 2][(b * 4 + q) % 8]] + 24, 0.06, q % 2 ? 0.45 : -0.45, 26, 0);
    } else if (tom === 'divertido') {
      if (b % 2 === 0 && s !== 2) bumbo(t, 0.55);
      if (b % 2 === 1 && s !== 0) palma(t, 0.32);
      for (let q = 0; q < 2; q++) if (s !== 2) chimbal(t + q * BEAT * 0.58, 0.07 * (q ? 0.6 : 1), 90); // levemente suingado
      if (s !== 2) { baixo(t, ch[0] - 12, BEAT * 0.3, 0.45, 0.12); if (b % 2) baixo(t + BEAT * 0.58, ch[0], BEAT * 0.25, 0.32, 0.12); }
      if (s !== 2) for (let q = 0; q < 2; q++) pluck(t + q * BEAT * 0.58, ch[(b * 2 + q) % 4] + 24, 0.13, q ? 0.35 : -0.35, 11);
      if ((s === 1 || s === 3) && b % 4 === 3) pluck(t + BEAT * 0.58, ch[3] + 36, 0.06, 0.2, 7, 0);
    } else if (tom === 'serio') {
      if (b % 2 === 0 && s !== 2) bumbo(t, 0.45);
      if (s === 1 || s === 3) for (let q = 0; q < 2; q++) chimbal(t + q * BEAT / 2, 0.045, 80);
      for (let q = 0; q < 2; q++) if (s !== 2) baixo(t + q * BEAT / 2, ch[0] - 12, BEAT / 2 - 0.01, 0.34, 0.05);
      if (b % 4 === 0) voz(t, BAR - 0.02, ch.map((m) => m + 12), 0.32, 0.03, 0, 4, 0.15);
      if ((s === 1 || s === 3) && b % 2 === 1) pluck(t + BEAT / 2, ch[2] + 24, 0.07, 0.3, 6, 0.2);
    } else { // luxo
      if (b % 4 === 0 && s !== 2) bumbo(t, 0.38);
      if ((s === 1 || s === 3) && b % 2 === 1) chimbal(t, 0.03, 40);
      if (b % 4 === 0) { voz(t, BAR - 0.02, ch.map((m) => m + 12), 0.36, 0.025, 0, 2.5, 0.1); baixo(t, ch[0] - 12, BAR - 0.05, 0.36, 0.03); }
      pluck(t, ch[[0, 2, 1, 3][b % 4]] + 24, 0.085, (b % 2 ? 0.3 : -0.3), 3.5, 0.5);
      if (b % 2) pluck(t + BEAT / 2, ch[3] + 24, 0.04, 0.4, 4, 0.5);
    }
  }
  // virada antes do CTA
  if (tom === 'animado' || tom === 'divertido') for (let k = 0; k < 8; k++) palma(fecho - BEAT * 2 + k * BEAT / 4, 0.08 + k * 0.03);
  { const a = fecho - BEAT * 4, i0 = Math.round(a * SR); let lp = 0; for (let k = 0; k < SR * BEAT * 4; k++) { const p = k / (SR * BEAT * 4); lp += (rnd() - lp) * (0.02 + 0.5 * p); add(i0 + k, lp * p * p * (tom === 'luxo' ? 0.12 : 0.22)); } }
  // corte: prato (ou swell suave)
  for (const c of [...cortes, fecho]) { if (tom === 'luxo') swell(c, 0.06); else prato(c, tom === 'serio' ? 0.07 : 0.11); }
  // acorde final
  const ult = E.prog[0];
  voz(fimAc, Math.max(0.3, dur - fimAc - 0.05), [...ult.map((m) => m + 12), ult[0] + 24], 0.55, 0.08, 0, 100, 0.7);
  pluck(fimAc, ult[0] + 24, 0.12, 0, 2.5, 0.4); pluck(fimAc, ult[2] + 24, 0.08, 0.2, 2.5, 0.4);

  // normaliza, fades e grava
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.89 / (pk || 1);
  const buf = Buffer.alloc(44 + N * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    const t = i / SR; const fade = Math.min(1, t / 0.04, (dur - t) / 0.5);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * g * fade)) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * g * fade)) * 32767), 46 + i * 4);
  }
  await fsp.writeFile(arquivo, buf);
  return { bpm: E.bpm, pico: pk };
}
