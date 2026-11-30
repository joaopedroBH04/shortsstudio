import React from "react";
import { interpolate } from "remotion";
import { FONT_TAG } from "./fonts";

const BACK_OUT = (t: number) => {
  const c = 2.2;
  return 1 + c * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export const Tag: React.FC<{
  text: string;
  startFrame: number;
  localFrame: number;
  variant?: "red" | "white";
  rotate?: number;
  style?: React.CSSProperties;
}> = ({ text, startFrame, localFrame, variant = "red", rotate = -1.5, style }) => {
  const t = Math.max(0, Math.min(1, (localFrame - startFrame) / 5));
  const entering = localFrame >= startFrame;
  const scale = entering ? interpolate(BACK_OUT(t), [0, 1], [0.6, 1]) : 0.6;
  const opacity = entering ? Math.min(1, t * 2) : 0;

  const bg = variant === "red" ? "#e5262c" : "#ffffff";
  const fg = variant === "red" ? "#ffffff" : "#1c33d8";
  const border = variant === "white" ? "3px solid #1c33d8" : "none";

  return (
    <div
      style={{
        position: "absolute",
        display: "inline-block",
        background: bg,
        color: fg,
        border,
        padding: "8px 18px",
        fontFamily: FONT_TAG,
        fontWeight: 900,
        letterSpacing: "0.06em",
        fontSize: 40,
        transform: `rotate(${rotate}deg) scale(${scale})`,
        opacity,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {text}
    </div>
  );
};
