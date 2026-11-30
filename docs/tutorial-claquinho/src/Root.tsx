import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import { FPS, TOTAL_FRAMES, W, H } from "./common/timing";

export const RemotionRoot: React.FC = () => (
  <Composition id="TutorialClaquinho" component={Video} durationInFrames={TOTAL_FRAMES} fps={FPS} width={W} height={H} />
);
