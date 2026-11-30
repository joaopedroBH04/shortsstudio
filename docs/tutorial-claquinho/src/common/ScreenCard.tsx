import React from "react";
import { Img, interpolate, staticFile } from "remotion";

// Print real do site como "documento" da colagem: cartão de foto com borda branca, girado, com sombra,
// e a câmera aproximando devagar do pedaço da tela que importa (foco). Opcional: anel vermelho desenhado à mão.
export type Rect = { x: number; y: number; w: number; h: number }; // em % da imagem

const BACK_OUT = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 2.2 * Math.pow(t - 1, 2);

export const ScreenCard: React.FC<{
  src: string;
  imgW: number;
  imgH: number;
  foco: Rect;
  largura?: number;
  rot?: number;
  localFrame: number;
  duracao: number;
  anel?: Rect | null;
  anelFrame?: number;
  style?: React.CSSProperties;
  zoomDe?: number; // quanto mais aberto começa (1.25 = 25% a mais de tela)
}> = ({ src, imgW, imgH, foco, largura = 900, rot = -2, localFrame, duracao, anel, anelFrame = 12, style, zoomDe = 1.22 }) => {
  const fw = (foco.w / 100) * imgW, fh = (foco.h / 100) * imgH;
  const cx = ((foco.x + foco.w / 2) / 100) * imgW, cy = ((foco.y + foco.h / 2) / 100) * imgH;
  const altura = Math.min(1150, largura * (fh / fw));
  const k = interpolate(localFrame, [0, duracao], [zoomDe, 1], { extrapolateRight: "clamp" });
  const regW = fw * k, regH = regW * (altura / largura);
  const s = largura / regW;
  const left = Math.max(0, Math.min(imgW - regW, cx - regW / 2));
  const top = Math.max(0, Math.min(imgH - regH, cy - regH / 2));

  const e = Math.max(0, Math.min(1, localFrame / 7));
  const escala = localFrame < 0 ? 0 : interpolate(BACK_OUT(e), [0, 1], [1.18, 1]);
  const giro = rot + (1 - e) * 6;

  let anelEl = null;
  if (anel) {
    const ax = ((anel.x / 100) * imgW - left) * s, ay = ((anel.y / 100) * imgH - top) * s;
    const aw = (anel.w / 100) * imgW * s, ah = (anel.h / 100) * imgH * s;
    const p = Math.max(0, Math.min(1, (localFrame - anelFrame) / 10));
    const rx = aw / 2 + 26, ry = ah / 2 + 22, ccx = ax + aw / 2, ccy = ay + ah / 2;
    // elipse "à mão": passa um pouco do começo, levemente torta
    const d = `M ${ccx - rx * 0.2} ${ccy - ry * 1.02} C ${ccx + rx * 0.9} ${ccy - ry * 1.1}, ${ccx + rx * 1.08} ${ccy + ry * 0.9}, ${ccx} ${ccy + ry * 1.02} C ${ccx - rx * 1.12} ${ccy + ry * 1.0}, ${ccx - rx * 1.05} ${ccy - ry * 1.05}, ${ccx + rx * 0.25} ${ccy - ry * 0.96}`;
    anelEl = (
      <svg style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }} width={largura} height={altura}>
        <path d={d} fill="none" stroke="#e5262c" strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      </svg>
    );
  }

  return (
    <div
      style={{
        position: "absolute", width: largura, height: altura, padding: 0,
        transform: `rotate(${giro}deg) scale(${escala})`, opacity: localFrame < 0 ? 0 : 1,
        boxShadow: "0 0 0 14px #fbfaf6, 18px 26px 40px rgba(0,0,0,.45)", borderRadius: 4, background: "#0a0b0c",
        ...style,
      }}
    >
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: 4 }}>
        <Img src={staticFile(src)} style={{ position: "absolute", width: imgW * s, height: imgH * s, left: -left * s, top: -top * s, maxWidth: "none" }} />
      </div>
      {anelEl}
    </div>
  );
};

/** Palavra-chave amarela gigante com sublinhado vermelho que se desenha. */
export const BigWord: React.FC<{ text: string; localFrame: number; startFrame?: number; size?: number; style?: React.CSSProperties; font: string; cor?: string }> = ({
  text, localFrame, startFrame = 0, size = 150, style, font, cor = "#ffd400",
}) => {
  const t = Math.max(0, Math.min(1, (localFrame - startFrame) / 6));
  const u = Math.max(0, Math.min(1, (localFrame - startFrame - 5) / 8));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", ...style, opacity: localFrame >= startFrame ? 1 : 0 }}>
      <div style={{ display: "inline-block", position: "relative", transform: `scale(${interpolate(BACK_OUT(t), [0, 1], [0.5, 1])})` }}>
        <span style={{ fontFamily: font, fontSize: size, color: cor, lineHeight: 1, letterSpacing: "0.01em", WebkitTextStroke: "4px #121212", textShadow: "8px 10px 0 rgba(0,0,0,.28)", whiteSpace: "nowrap" }}>{text}</span>
        <div style={{ position: "absolute", left: "2%", bottom: -22, height: 16, width: `${96 * u}%`, background: "#e5262c", borderRadius: 4, transform: "rotate(-1deg)" }} />
      </div>
    </div>
  );
};
