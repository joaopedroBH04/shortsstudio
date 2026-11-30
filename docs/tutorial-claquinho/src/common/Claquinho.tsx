import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { FPS, fala, desdePalavra } from "./timing";

// Claquinho, o mascote do ShortsStudio, em duas camadas (corpo + claquete) com olhos e boca desenhados por cima.
// Posições tiradas de web/mascote.js (em % do quadrado de 512 px): olhos, dobradiça da claquete e boca.
const OLHOS = [{ x: 32.67, y: 54.15 }, { x: 51.08, y: 54.15 }];
const OLHO_L = 5.6, OLHO_A = 9.2;
const BOCA = { x: 36.2, y: 58.2, w: 11.6, h: 7.4 };

export const Claquinho: React.FC<{
  size?: number;
  style?: React.CSSProperties;
  /** "fala" = boca e claquete no ritmo da voz; "trabalha" = bate a claquete sem parar; "feliz" = pula. */
  modo?: "fala" | "trabalha" | "feliz";
  olhar?: number; // -1 (esquerda) .. 1 (direita)
  entradaFrame?: number; // frame local em que ele entra (pulo)
  localFrame?: number;
  absOffset?: number; // frames do começo da cena (a voz é medida no tempo absoluto)
}> = ({ size = 420, style, modo = "fala", olhar = 0, entradaFrame = 0, localFrame, absOffset = 0 }) => {
  const frame = useCurrentFrame();
  const lf = localFrame ?? frame;
  const t = (frame + absOffset) / FPS;
  const f = modo === "fala" ? fala(t) : 0;

  // claquete: 0° = aberta como na arte; + fecha (bate), - abre mais
  let tampa = 0;
  if (modo === "fala") {
    const d = desdePalavra(t);
    tampa = d < 0.07 ? -10 * (d / 0.07) : d < 0.13 ? -10 + 24 * ((d - 0.07) / 0.06) : d < 0.3 ? 14 * (1 - (d - 0.13) / 0.17) : 0;
  } else if (modo === "trabalha") {
    const c = (lf % 16) / 16;
    tampa = c < 0.5 ? -12 * Math.sin(c * Math.PI) : 15 * Math.sin((c - 0.5) * 2 * Math.PI) * (c < 0.75 ? 1 : 0.4);
  } else {
    tampa = -16 + 6 * Math.sin(lf / 3);
  }

  // corpo: respira, dá um pulinho em cada palavra e entra com um quique
  const resp = Math.sin(lf / 14) * 0.012;
  const pulo = modo === "feliz" ? Math.abs(Math.sin(lf / 6)) * 0.08 : modo === "trabalha" ? Math.abs(Math.sin(lf / 5.1)) * 0.03 : f * 0.025;
  const e = Math.max(0, Math.min(1, (lf - entradaFrame) / 9));
  const entra = e >= 1 ? 1 : 1 - Math.pow(1 - e, 3) * Math.cos(e * 9);
  const escalaY = 1 + resp - f * 0.03;
  const escalaX = 1 - resp + f * 0.02;

  // piscar a cada ~3,3 s
  const ciclo = (lf + 37) % 100;
  const pisca = ciclo < 4 ? 0.12 : 1;
  const olhosY = modo === "trabalha" ? 1.5 : 0;

  return (
    <div style={{ position: "absolute", width: size, height: size, ...style, opacity: e > 0 ? 1 : 0 }}>
      <div
        style={{
          position: "absolute", inset: 0,
          transformOrigin: "50% 92%",
          transform: `translateY(${-pulo * size}px) scale(${escalaX * entra}, ${escalaY * entra})`,
          // contorno branco de adesivo + sombra de colagem
          filter: "drop-shadow(0 0 0 #fff) drop-shadow(5px 0 0 #fff) drop-shadow(-5px 0 0 #fff) drop-shadow(0 5px 0 #fff) drop-shadow(0 -5px 0 #fff) drop-shadow(10px 16px 14px rgba(0,0,0,.45))",
        }}
      >
        <Img src={staticFile("corpo.png")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        {/* boca: tapa a boca da arte e desenha uma que abre com a voz */}
        <div style={{ position: "absolute", left: `${BOCA.x}%`, top: `${BOCA.y}%`, width: `${BOCA.w}%`, height: `${BOCA.h}%`, background: "#1a1b31", borderRadius: "40%" }} />
        <div
          style={{
            position: "absolute", left: `${BOCA.x + 1.4}%`, top: `${BOCA.y + 0.6}%`, width: `${BOCA.w - 2.8}%`,
            height: `${(BOCA.h - 1.2) * (modo === "feliz" ? 1 : 0.38 + f * 0.75)}%`,
            background: "#fff", borderRadius: "18% 18% 50% 50% / 20% 20% 80% 80%", boxShadow: "inset 0 -3px 0 #e45a6a",
          }}
        />
        {OLHOS.map((o, i) => (
          <div
            key={i}
            style={{
              position: "absolute", left: `${o.x - OLHO_L / 2 + olhar * 1.4}%`, top: `${o.y - OLHO_A / 2 + olhosY}%`,
              width: `${OLHO_L}%`, height: `${OLHO_A}%`, background: "#fff", borderRadius: modo === "feliz" ? "50% 50% 40% 40% / 30% 30% 70% 70%" : "50%",
              transform: `scaleY(${modo === "feliz" ? 0.55 : pisca})`, boxShadow: "0 0 0 1px #0d0d1a",
            }}
          />
        ))}
        <Img
          src={staticFile("tampa.png")}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transformOrigin: "13.2% 44.3%", transform: `rotate(${tampa}deg)` }}
        />
      </div>
    </div>
  );
};
