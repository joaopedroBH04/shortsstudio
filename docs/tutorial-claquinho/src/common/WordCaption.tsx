import React from "react";
import { interpolate } from "remotion";
import { Palavra, sToF } from "./timing";
import { FONT_CAPTION } from "./fonts";

const EASE = (t: number) => 1 - Math.pow(1 - t, 3);

export const WordCaption: React.FC<{
  palavras: Palavra[];
  absFrame: number;
  dark?: boolean;
  style?: React.CSSProperties;
  fontFamily?: string;
}> = ({ palavras, absFrame, dark = false, style, fontFamily = FONT_CAPTION }) => {
  const color = dark ? "#121212" : "#f7f5f0";

  return (
    <div
      style={{
        position: "absolute",
        top: 150,
        left: 72,
        right: 72,
        fontFamily,
        fontWeight: 800,
        fontSize: 70,
        lineHeight: 1.08,
        display: "flex",
        flexWrap: "wrap",
        rowGap: "6px",
        columnGap: "0.32em",
        ...style,
      }}
    >
      {palavras.map((p, i) => {
        const startF = sToF(p.s);
        const started = absFrame >= startF;
        const progress = started
          ? EASE(Math.max(0, Math.min(1, (absFrame - startF) / 6)))
          : 0;
        const blur = started ? interpolate(progress, [0, 1], [10, 0]) : 6;
        const translateY = started ? interpolate(progress, [0, 1], [14, 0]) : 0;
        const opacity = started ? interpolate(progress, [0, 1], [0, 1]) : 0.26;

        return (
          <span
            key={i}
            style={{
              position: "relative",
              display: "inline-block",
              color,
              opacity,
              filter: `blur(${blur}px)`,
              transform: `translateY(${translateY}px)`,
              textShadow: started
                ? `-2px 0 rgba(229,38,44,0.55), 2px 0 rgba(90,220,255,0.55)`
                : "none",
            }}
          >
            {p.w}
          </span>
        );
      })}
    </div>
  );
};
