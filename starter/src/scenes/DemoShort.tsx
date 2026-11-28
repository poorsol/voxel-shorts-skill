import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { BlockType, getMaterialBank } from "../lib/textures";
import { CharacterPose, VoxelCharacter } from "../lib/VoxelCharacter";
import { ExplosionFX } from "../lib/ParticleFX";
import { Captions } from "../lib/Captions";
import cues from "../data/demo_cues.json";

interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  type: BlockType;
  tntAt?: number;
  removeAt?: number;
}

function buildWorldBlocks(): VoxelBlock[] {
  const ev = cues.events;
  const blocks: VoxelBlock[] = [];

  for (let x = -4; x <= 4; x++) {
    for (let z = -3; z <= 3; z++) {
      const isStepTile = x >= 0 && x <= 1 && z >= 0 && z <= 1;
      blocks.push({
        x,
        y: -1,
        z,
        type: "grass",
        tntAt: isStepTile ? ev.step_foot : undefined,
        removeAt: isStepTile ? ev.step_boom : undefined,
      });
      if (isStepTile) {
        blocks.push({ x, y: -2, z, type: "scorched" });
      }
    }
  }

  for (let y = 0; y <= 3; y++) {
    blocks.push({
      x: 3,
      y,
      z: -1,
      type: "oak_log",
      tntAt: ev.tree_chop + y * 5,
      removeAt: ev.tree_boom,
    });
  }
  for (let lx = 2; lx <= 4; lx++) {
    for (let lz = -2; lz <= 0; lz++) {
      for (let ly = 3; ly <= 4; ly++) {
        if (lx === 3 && lz === -1 && ly === 3) continue;
        blocks.push({
          x: lx,
          y: ly,
          z: lz,
          type: "oak_leaves",
          tntAt: ev.tree_chop + 18,
          removeAt: ev.tree_boom,
        });
      }
    }
  }

  for (let i = 0; i < 4; i++) {
    const ix = -2 + i * 2;
    const iz = -6 - i * 2;
    blocks.push({
      x: ix,
      y: 0,
      z: iz,
      type: "stone",
      tntAt: ev.climax_start + i * 16,
      removeAt: ev.climax_start + 26 + i * 16,
    });
  }

  for (let x = -3; x <= 3; x++) {
    for (let z = -15; z <= -11; z++) {
      blocks.push({ x, y: -1, z, type: "water" });
    }
  }

  return blocks;
}

const WorldStage: React.FC<{ frame: number }> = ({ frame }) => {
  const { camera } = useThree();
  const bank = useMemo(() => getMaterialBank(), []);
  const blocks = useMemo(() => buildWorldBlocks(), []);
  const ev = cues.events;

  let heroPos: [number, number, number] = [-1.5, -0.5, 0.5];
  let heroRot = Math.PI * 0.35;
  let pose: CharacterPose = "idle";
  let camPos: [number, number, number] = [0.2, 2.2, 6.2];
  let camLook: [number, number, number] = [0, 0.9, 0];

  if (frame < cues.beats.B03.start_frame) {
    const u = frame / Math.max(1, cues.beats.B03.start_frame);
    heroPos = [-1.2 + u * 0.8, -0.5, 0.5];
    pose = frame < cues.beats.B02.start_frame ? "idle" : "walk";
    camPos = [0.4 - u * 0.9, 2.1, 6.4 - u * 1.1];
    camLook = [heroPos[0] + 0.5, 0.8, 0.2];
  } else if (frame < cues.beats.B04.start_frame) {
    const u = (frame - cues.beats.B03.start_frame) / 96;
    heroPos = [0.4, -0.5, 0.5];
    heroRot = Math.PI * 0.1;
    pose = frame < ev.step_boom ? "shock" : "jump";
    camPos = [-1.6 + u * 1.4, 2.3, 5.2];
    camLook = [0.5, 0.6, 0.4];
  } else if (frame < cues.beats.B05.start_frame) {
    heroPos = [1.8, -0.5, -0.8];
    heroRot = Math.PI * 0.5;
    pose = frame < ev.tree_boom ? "chop" : "shock";
    camPos = [-0.8, 2.5, 3.6];
    camLook = [2.6, 1.5, -1.0];
  } else if (frame < ev.calm_start) {
    const u = Math.min(1, (frame - cues.beats.B05.start_frame) / Math.max(1, ev.calm_start - cues.beats.B05.start_frame));
    heroPos = [-1.5 + u * 3.5, 0.5 + Math.sin(u * Math.PI * 4) * 0.35, -5.5 - u * 6.5];
    heroRot = Math.PI;
    pose = "sprint";
    camPos = [heroPos[0] + 2.8, 3.4, heroPos[2] + 5.2];
    camLook = [heroPos[0], 0.9, heroPos[2] - 1.2];
  } else {
    heroPos = [0, -0.25, -13];
    heroRot = 0;
    pose = "float";
    camPos = [0, 2.2, -8.5];
    camLook = [0, 0.4, -13];
  }

  let shake = 0;
  for (const boomFrame of [ev.step_boom, ev.tree_boom, ev.climax_start + 26]) {
    const df = frame - boomFrame;
    if (df >= 0 && df < 14) {
      shake = Math.max(shake, (1 - df / 14) * 0.35);
    }
  }
  const sx = shake > 0 ? Math.sin(frame * 41.3) * shake : 0;
  const sy = shake > 0 ? Math.cos(frame * 37.7) * shake : 0;

  camera.position.set(camPos[0] + sx, camPos[1] + sy, camPos[2]);
  camera.lookAt(camLook[0], camLook[1], camLook[2]);

  const isCalm = frame >= ev.calm_start;

  return (
    <>
      <color attach="background" args={[isCalm ? "#1c3252" : "#7ec3ff"]} />
      <fog attach="fog" args={[isCalm ? "#1c3252" : "#9bd4ff", 16, 46]} />
      <ambientLight intensity={isCalm ? 0.65 : 0.72} />
      <directionalLight position={[10, 18, 12]} intensity={isCalm ? 0.9 : 1.5} castShadow />

      {blocks.map((b, idx) => {
        if (b.removeAt !== undefined && frame >= b.removeAt) return null;
        const isTnt = b.tntAt !== undefined && frame >= b.tntAt;
        const flash = isTnt && Math.floor((frame - (b.tntAt ?? 0)) / 3) % 2 === 0;
        const mat = isTnt
          ? flash
            ? bank.tntWhiteFlash
            : bank.tntHotGlow
          : bank.blocks[b.type];

        return (
          <mesh
            key={idx}
            position={[b.x, b.y, b.z]}
            material={mat}
            castShadow={b.type !== "water"}
            receiveShadow
          >
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
        );
      })}

      <VoxelCharacter position={heroPos} rotationY={heroRot} frame={frame} pose={pose} />

      <ExplosionFX center={[0.5, 0, 0.5]} frame={frame} startFrame={ev.step_boom} scale={1.1} seed={1} />
      <ExplosionFX center={[3, 2, -1]} frame={frame} startFrame={ev.tree_boom} scale={1.35} seed={2} />
      <ExplosionFX center={[0, 0.5, -8]} frame={frame} startFrame={ev.climax_start + 26} scale={1.15} seed={3} />
    </>
  );
};

export const DemoShort: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const ev = cues.events;
  const hookEnd = cues.beats.B01.end_frame;
  const showHook = frame < hookEnd;

  let flashOpacity = 0;
  for (const bf of [ev.step_boom, ev.tree_boom, ev.climax_start + 26]) {
    const df = frame - bf;
    if (df >= 0 && df <= 7) {
      flashOpacity = Math.max(flashOpacity, (1 - df / 7) * 0.45);
    }
  }

  return (
    <AbsoluteFill style={{ backgroundColor: "#141824" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows
        camera={{ fov: 50, near: 0.1, far: 120, position: [0, 2, 6] }}
        gl={{ antialias: true }}
      >
        <WorldStage frame={frame} />
      </ThreeCanvas>

      <AbsoluteFill
        style={{
          pointerEvents: "none",
          background:
            "radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.44) 100%)",
        }}
      />

      {flashOpacity > 0.01 && (
        <AbsoluteFill
          style={{ pointerEvents: "none", backgroundColor: "#fff1d0", opacity: flashOpacity }}
        />
      )}

      {showHook && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            justifyContent: "flex-start",
            alignItems: "center",
            paddingTop: "14%",
            paddingLeft: "6%",
            paddingRight: "10%",
          }}
        >
          <div
            style={{
              textAlign: "center",
              fontFamily: '"Arial Black", "Impact", sans-serif',
              lineHeight: 1.04,
              letterSpacing: "2px",
              textTransform: "uppercase",
              filter: "drop-shadow(0px 10px 0px #000000)",
            }}
          >
            <div
              style={{
                fontSize: 88,
                fontWeight: 900,
                color: "#FFFFFF",
                WebkitTextStroke: "8px #000000",
                paintOrder: "stroke fill",
              }}
            >
              {cues.hook[0]}
            </div>
            <div
              style={{
                fontSize: 96,
                fontWeight: 900,
                color: "#FFD21F",
                WebkitTextStroke: "8px #000000",
                paintOrder: "stroke fill",
                marginTop: 6,
              }}
            >
              {cues.hook[1]}
            </div>
          </div>
        </AbsoluteFill>
      )}

      <Captions words={cues.words} />

      {cues.hasAudio && <Audio src={staticFile("audio/mix.wav")} />}
    </AbsoluteFill>
  );
};
