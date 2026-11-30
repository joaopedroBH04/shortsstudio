import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, interpolate } from "remotion";
import { COLORS } from "./common/palette";
import { FONT_BIG, FONT_TAG } from "./common/fonts";
import { SceneFrame } from "./common/SceneFrame";
import { BlueHalftoneBG, CreamPaperBG } from "./common/Halftone";
import { WordCaption } from "./common/WordCaption";
import { Tag } from "./common/Tag";
import { Claquinho } from "./common/Claquinho";
import { ScreenCard, BigWord, Rect } from "./common/ScreenCard";
import { faixaDaFrase, palavrasDaFrase, FRASES } from "./common/timing";

// Tutorial do ShortsStudio narrado pelo Claquinho, no visual de colagem editorial do vídeo do chuveiro elétrico:
// estúdio escuro / azul royal com retícula / creme de papel, frase palavra por palavra, etiqueta vermelha,
// palavra-chave amarela sublinhada e prints reais do site como "documentos" girados com sombra.

type Fundo = "studio" | "blue" | "cream";
type Tela = { src: string; w: number; h: number; foco: Rect; anel?: Rect; rot?: number; top?: number; largura?: number; zoomDe?: number };
type Cena = { n: number; fundo: Fundo; tag?: string; tela?: Tela; big?: { text: string; top: number; size?: number; at?: number }; claq: { x: number; y: number; size: number; modo?: "fala" | "trabalha" | "feliz"; olhar?: number }; extra?: "risco" | "cafe" | "onda" | "logo" };

const T = (nome: string) => `telas/${nome}.png`;
const P = { w: 2560, h: 1800 };

const CENAS: Cena[] = [
  { n: 1, fundo: "studio", tag: "CLAQUINHO", claq: { x: 190, y: 760, size: 700 }, extra: "logo" },
  { n: 2, fundo: "blue", tag: "PASSO 1 · CRIAR", tela: { src: T("criar"), ...P, foco: { x: 20.5, y: 19, w: 43.8, h: 31 }, anel: { x: 32, y: 24.5, w: 24.5, h: 6.8 }, rot: -2.5, top: 640, largura: 1000 }, claq: { x: 640, y: 1430, size: 400, olhar: -0.6 } },
  { n: 3, fundo: "cream", tag: "PASSO 2", tela: { src: T("criar"), ...P, foco: { x: 21.9, y: 47.5, w: 47.7, h: 25 }, anel: { x: 54, y: 56, w: 15.5, h: 5 }, rot: 2, top: 660, largura: 1000 }, claq: { x: 40, y: 1420, size: 410, olhar: 0.6 } },
  { n: 4, fundo: "blue", tag: "PASSO 3 · ROTEIRO", tela: { src: T("roteiro"), ...P, foco: { x: 20, y: 17, w: 40, h: 46 }, anel: { x: 22, y: 27.5, w: 12.5, h: 4.5 }, rot: -1.5, top: 520, largura: 960 }, claq: { x: 660, y: 1470, size: 380, olhar: -0.7 } },
  { n: 5, fundo: "cream", tela: { src: T("roteiro"), ...P, foco: { x: 20, y: 32, w: 44, h: 22 }, rot: 2.5, top: 640, zoomDe: 1.1 }, big: { text: "DO SEU JEITO", top: 1240, size: 120, at: 0.55 }, claq: { x: 40, y: 1470, size: 380, olhar: 0.5 }, extra: "risco" },
  { n: 6, fundo: "studio", tag: "PASSO 4 · VOZ", tela: { src: T("voz"), ...P, foco: { x: 20, y: 18, w: 42, h: 38 }, anel: { x: 22, y: 46.5, w: 40, h: 6 }, rot: -2, top: 600, largura: 1000 }, claq: { x: 640, y: 1450, size: 400, olhar: -0.5 }, extra: "onda" },
  { n: 7, fundo: "blue", tag: "PASSO 5 · CENAS", tela: { src: T("cenas"), ...P, foco: { x: 21, y: 12, w: 44, h: 36 }, anel: { x: 32, y: 25.3, w: 33, h: 5 }, rot: 1.8, top: 600, largura: 1000 }, claq: { x: 40, y: 1450, size: 400, olhar: 0.6 } },
  { n: 8, fundo: "cream", tela: { src: T("cenas"), ...P, foco: { x: 20, y: 30, w: 48, h: 24 }, anel: { x: 22, y: 39.3, w: 45, h: 6 }, rot: -2, top: 600, largura: 1000 }, big: { text: "TEMPO E TOKENS", top: 1200, size: 86, at: 0.35 }, claq: { x: 640, y: 1450, size: 400, olhar: -0.5 } },
  { n: 9, fundo: "blue", big: { text: "CÓDIGO", top: 640, size: 200, at: 0.15 }, claq: { x: 250, y: 1000, size: 580, modo: "trabalha" }, extra: "cafe" },
  { n: 10, fundo: "cream", tag: "VERSÕES", tela: { src: T("versoes"), ...P, foco: { x: 20, y: 17, w: 77, h: 83 }, anel: { x: 58.5, y: 96, w: 28, h: 3.6 }, rot: 1.5, top: 520, largura: 920 }, claq: { x: 30, y: 1500, size: 360, olhar: 0.6 } },
  { n: 11, fundo: "blue", tag: "ANTES × DEPOIS", tela: { src: T("comparar"), ...P, foco: { x: 46, y: 15, w: 52, h: 85 }, rot: -1.5, top: 470, largura: 800 }, claq: { x: 690, y: 1500, size: 360, olhar: -0.6 } },
  { n: 12, fundo: "studio", tag: "MP4", tela: { src: T("editor"), w: 3400, h: 1800, foco: { x: 64, y: 0, w: 36, h: 34 }, anel: { x: 91.6, y: 1, w: 7.8, h: 4.6 }, rot: -2, top: 640, largura: 1000 }, claq: { x: 340, y: 1250, size: 420 } },
  { n: 13, fundo: "studio", big: { text: "BORA CRIAR!", top: 560, size: 122, at: 0.4 }, claq: { x: 165, y: 820, size: 750, modo: "feliz" }, extra: "logo" },
];

const fundoCor = (f: Fundo) => (f === "studio" ? COLORS.studio : f === "blue" ? COLORS.blue : COLORS.cream);

const Onda: React.FC<{ frame: number }> = ({ frame }) => (
  <div style={{ position: "absolute", left: 120, right: 120, top: 1300, height: 130, display: "flex", alignItems: "center", gap: 10 }}>
    {Array.from({ length: 34 }, (_, i) => {
      const v = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.9 + frame / 3.2) * Math.sin(i * 0.37 + frame / 7));
      return <div key={i} style={{ flex: 1, height: `${v * 100}%`, background: i % 7 === 3 ? COLORS.red : "#f7f5f0", borderRadius: 6, opacity: 0.9 }} />;
    })}
  </div>
);

const Cafe: React.FC<{ frame: number }> = ({ frame }) => (
  <div style={{ position: "absolute", left: 700, top: 1290, width: 220, height: 220 }}>
    {[0, 1, 2].map((i) => (
      <div key={i} style={{ position: "absolute", left: 58 + i * 38, top: -90 - ((frame * 2 + i * 22) % 60), width: 18, height: 70, borderRadius: 20, border: "6px solid rgba(255,255,255,.75)", borderLeftColor: "transparent", borderBottomColor: "transparent", opacity: 1 - ((frame * 2 + i * 22) % 60) / 60 }} />
    ))}
    <div style={{ position: "absolute", left: 30, top: 20, width: 150, height: 160, background: "#fbfaf6", borderRadius: "10px 10px 46px 46px", boxShadow: "10px 14px 0 rgba(0,0,0,.25)" }}>
      <div style={{ position: "absolute", left: 18, top: 54, right: 18, fontFamily: FONT_TAG, fontWeight: 900, fontSize: 30, color: COLORS.red, textAlign: "center", letterSpacing: "0.06em" }}>CAFÉ</div>
    </div>
    <div style={{ position: "absolute", left: 168, top: 58, width: 60, height: 74, border: "16px solid #fbfaf6", borderLeft: "none", borderRadius: "0 40px 40px 0" }} />
  </div>
);

const Progresso: React.FC<{ frame: number; dur: number }> = ({ frame, dur }) => {
  const p = interpolate(frame, [6, dur - 6], [0.06, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 120, right: 120, top: 920, transform: "rotate(-2deg)" }}>
      <div style={{ background: "#fbfaf6", padding: "22px 26px", boxShadow: "14px 18px 0 rgba(0,0,0,.25)" }}>
        <div style={{ fontFamily: FONT_TAG, fontWeight: 900, fontSize: 34, color: COLORS.blue, letterSpacing: "0.05em" }}>ANIMANDO AS CENAS · {Math.round(p * 100)}%</div>
        <div style={{ marginTop: 14, height: 26, background: "#d8d0bf", borderRadius: 13, overflow: "hidden" }}>
          <div style={{ width: `${p * 100}%`, height: "100%", background: COLORS.red }} />
        </div>
      </div>
    </div>
  );
};

const Logo: React.FC<{ frame: number; top: number }> = ({ frame, top }) => {
  const o = interpolate(frame, [10, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", opacity: o }}>
      <span style={{ fontFamily: FONT_BIG, fontSize: 92, color: "#f7f5f0", letterSpacing: "-0.01em" }}>Shorts</span>
      <span style={{ fontFamily: FONT_BIG, fontSize: 92, color: COLORS.yellow }}>Studio</span>
    </div>
  );
};

const CenaView: React.FC<{ c: Cena; dur: number }> = ({ c, dur }) => {
  const frame = useCurrentFrame();
  const escuro = c.fundo === "cream";
  const palavras = palavrasDaFrase(c.n);
  return (
    <SceneFrame background={fundoCor(c.fundo)} grainOpacity={c.fundo === "studio" ? 0.22 : 0.14}>
      {c.fundo === "blue" && <BlueHalftoneBG />}
      {c.fundo === "cream" && <CreamPaperBG />}
      {c.fundo === "studio" && <div style={{ position: "absolute", left: -200, right: -200, top: 600, height: 1200, background: "radial-gradient(circle at 50% 55%, rgba(229,38,44,.42), transparent 55%)" }} />}

      <WordCaption palavras={palavras} absFrame={frame + Math.round((FRASES.find((f) => f.n === c.n)!.inicio) * 30)} dark={escuro} style={{ top: 140, fontSize: c.n === 1 || c.n === 13 ? 78 : 66 }} />

      {c.tela && (
        <ScreenCard src={c.tela.src} imgW={c.tela.w} imgH={c.tela.h} foco={c.tela.foco} anel={c.tela.anel} rot={c.tela.rot}
          largura={c.tela.largura || 900} localFrame={frame - 3} duracao={dur} zoomDe={c.tela.zoomDe}
          style={{ left: (1080 - (c.tela.largura || 900)) / 2, top: c.tela.top || 640 }} anelFrame={Math.round(dur * 0.32)} />
      )}
      {c.extra === "risco" && (
        <svg style={{ position: "absolute", left: 0, top: 0 }} width={1080} height={1920}>
          <path d="M 150 905 C 330 890, 620 912, 930 896" stroke="#e5262c" strokeWidth={14} strokeLinecap="round" fill="none" pathLength={1} strokeDasharray={1}
            strokeDashoffset={1 - Math.max(0, Math.min(1, (frame - dur * 0.2) / 8))} />
        </svg>
      )}
      {c.extra === "onda" && <Onda frame={frame} />}
      {c.extra === "cafe" && <><Progresso frame={frame} dur={dur} /><Cafe frame={frame} /></>}
      {c.big && <BigWord text={c.big.text} localFrame={frame} startFrame={Math.round(dur * (c.big.at ?? 0.3))} size={c.big.size} font={FONT_BIG} style={{ top: c.big.top }} />}
      {c.extra === "logo" && <Logo frame={frame} top={c.n === 1 ? 560 : 1660} />}
      {c.tag && <Tag text={c.tag} startFrame={4} localFrame={frame} style={{ left: 72, top: c.tela ? (c.tela.top || 640) - 92 : 470 }} rotate={-2} />}

      <Claquinho size={c.claq.size} modo={c.claq.modo || "fala"} olhar={c.claq.olhar || 0} entradaFrame={c.n === 1 ? 2 : 0} localFrame={frame} absOffset={Math.round(FRASES.find((f) => f.n === c.n)!.inicio * 30)}
        style={{ left: c.claq.x, top: c.claq.y }} />
    </SceneFrame>
  );
};

export const Video: React.FC = () => (
  <AbsoluteFill style={{ background: COLORS.studio }}>
    <Audio src={staticFile("narracao.wav")} />
    {CENAS.map((c) => {
      const f = faixaDaFrase(c.n);
      return (
        <Sequence key={c.n} from={f.from} durationInFrames={f.durationInFrames} premountFor={30}>
          <CenaView c={c} dur={f.durationInFrames} />
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
