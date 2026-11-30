import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Grain, Vignette } from "./Grain";

const EASE_OUT = (t: number) => 1 - Math.pow(1 - t, 3);

// Troca de cena em chicote: a cena nova entra deslocada e borrada, chega no lugar em ~0.16s (5 frames @30fps).
export const SceneFrame: React.FC<{
  background: string;
  children: React.ReactNode;
  grainOpacity?: number;
  vignette?: boolean;
}> = ({ background, children, grainOpacity = 0.16, vignette = true }) => {
  const frame = useCurrentFrame();
  const t = Math.max(0, Math.min(1, frame / 5));
  const eased = EASE_OUT(t);
  const offset = interpolate(eased, [0, 1], [320, 0]);
  const blur = interpolate(eased, [0, 1], [16, 0]);

  return (
    <AbsoluteFill style={{ background, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `translateX(${offset}px)`,
          filter: `blur(${blur}px)`,
        }}
      >
        {children}
      </AbsoluteFill>
      <Grain opacity={grainOpacity} />
      {vignette && <Vignette />}
    </AbsoluteFill>
  );
};
