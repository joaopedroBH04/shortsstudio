import React from "react";

// Retícula por cima de um recorte (máscara = alfa da própria foto), per receita do PEDIDO.md.
export const HalftoneMask: React.FC<{ maskSrc: string; style?: React.CSSProperties }> = ({
  maskSrc,
  style,
}) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundImage:
        "radial-gradient(circle, rgba(0,0,0,.55) 38%, transparent 42%)",
      backgroundSize: "7px 7px",
      WebkitMaskImage: `url(${maskSrc})`,
      maskImage: `url(${maskSrc})`,
      WebkitMaskSize: "100% 100%",
      maskSize: "100% 100%",
      WebkitMaskRepeat: "no-repeat",
      maskRepeat: "no-repeat",
      mixBlendMode: "multiply",
      opacity: 0.5,
      ...style,
    }}
  />
);

// Retícula fina branca cobrindo 100% de um fundo azul chapado (analise.md).
export const BlueHalftoneBG: React.FC = () => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundImage:
        "radial-gradient(circle, rgba(255,255,255,.55) 32%, transparent 38%)",
      backgroundSize: "6px 6px",
      opacity: 0.35,
      pointerEvents: "none",
    }}
  />
);

// Textura muito sutil de papel/grade no fundo creme.
export const CreamPaperBG: React.FC = () => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundImage:
        "linear-gradient(rgba(0,0,0,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,.035) 1px, transparent 1px)",
      backgroundSize: "28px 28px",
      opacity: 0.6,
      pointerEvents: "none",
    }}
  />
);
