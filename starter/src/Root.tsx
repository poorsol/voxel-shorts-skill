import React from "react";
import { Composition } from "remotion";
import { DemoShort } from "./scenes/DemoShort";
import demoCues from "./data/demo_cues.json";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="DemoShort"
        component={DemoShort}
        durationInFrames={demoCues.frames}
        fps={demoCues.fps}
        width={1080}
        height={1920}
      />
    </>
  );
};
