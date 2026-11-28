import React, { useMemo } from "react";
import * as THREE from "three";

export type CharacterPose =
  | "idle"
  | "walk"
  | "sprint"
  | "chop"
  | "reach"
  | "jump"
  | "shock"
  | "float";

export interface CharacterPalette {
  skin: string;
  skinShade: string;
  hair: string;
  shirt: string;
  belt: string;
  pants: string;
  boots: string;
  eyeColor: string;
}

export const DEFAULT_PALETTE: CharacterPalette = {
  skin: "#e0ad84",
  skinShade: "#cf986e",
  hair: "#3a2518",
  shirt: "#1fa8b8",
  belt: "#5c381c",
  pants: "#2c4470",
  boots: "#2b272a",
  eyeColor: "#255d8f",
};

interface VoxelCharacterProps {
  position: [number, number, number];
  rotationY?: number;
  frame: number;
  fps?: number;
  pose: CharacterPose;
  headYaw?: number;
  headPitch?: number;
  palette?: Partial<CharacterPalette>;
}

function makeFaceTexture(
  expression: "normal" | "shock" | "focus",
  pal: CharacterPalette
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = pal.skin;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = pal.skinShade;
  ctx.fillRect(0, 12, 16, 4);

  ctx.fillStyle = pal.hair;
  ctx.fillRect(0, 0, 16, 4);
  ctx.fillRect(0, 4, 2, 3);
  ctx.fillRect(14, 4, 2, 3);

  if (expression === "shock") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(2, 6, 4, 4);
    ctx.fillRect(10, 6, 4, 4);
    ctx.fillStyle = "#192538";
    ctx.fillRect(3, 7, 2, 2);
    ctx.fillRect(11, 7, 2, 2);
    ctx.fillStyle = pal.hair;
    ctx.fillRect(2, 5, 4, 1);
    ctx.fillRect(10, 5, 4, 1);
    ctx.fillStyle = "#4a1b1b";
    ctx.fillRect(6, 11, 4, 3);
  } else if (expression === "focus") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(2, 7, 4, 2);
    ctx.fillRect(10, 7, 4, 2);
    ctx.fillStyle = pal.eyeColor;
    ctx.fillRect(4, 7, 2, 2);
    ctx.fillRect(10, 7, 2, 2);
    ctx.fillStyle = pal.hair;
    ctx.fillRect(2, 6, 4, 1);
    ctx.fillRect(10, 6, 4, 1);
    ctx.fillStyle = "#7a4632";
    ctx.fillRect(5, 12, 6, 1);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(2, 7, 4, 2);
    ctx.fillRect(10, 7, 4, 2);
    ctx.fillStyle = pal.eyeColor;
    ctx.fillRect(4, 7, 2, 2);
    ctx.fillRect(10, 7, 2, 2);
    ctx.fillStyle = "#8a523c";
    ctx.fillRect(6, 12, 4, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const VoxelCharacter: React.FC<VoxelCharacterProps> = ({
  position,
  rotationY = 0,
  frame,
  fps = 30,
  pose,
  headYaw = 0,
  headPitch = 0,
  palette,
}) => {
  const pal = useMemo(() => ({ ...DEFAULT_PALETTE, ...palette }), [palette]);
  const t = frame / fps;

  const faces = useMemo(
    () => ({
      normal: makeFaceTexture("normal", pal),
      shock: makeFaceTexture("shock", pal),
      focus: makeFaceTexture("focus", pal),
    }),
    [pal]
  );

  const expr: "normal" | "shock" | "focus" =
    pose === "shock"
      ? "shock"
      : pose === "sprint" || pose === "jump" || pose === "chop"
        ? "focus"
        : "normal";

  const headMaterials = useMemo(() => {
    const hair = new THREE.MeshStandardMaterial({ color: pal.hair, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.85 });
    const face = new THREE.MeshStandardMaterial({ map: faces[expr], roughness: 0.85 });
    return [hair, hair, hair, skin, face, hair];
  }, [faces, expr, pal.hair, pal.skin]);

  let bodyY = Math.sin(t * 3.1) * 0.025;
  let bodyPitch = 0;
  let leftLeg = 0;
  let rightLeg = 0;
  let leftArmX = 0.06 * Math.sin(t * 2.6);
  let rightArmX = -0.06 * Math.sin(t * 2.6);
  let leftArmZ = 0.06;
  let rightArmZ = -0.06;

  if (pose === "walk") {
    const stride = Math.sin(t * 6.5);
    leftLeg = stride * 0.55;
    rightLeg = -stride * 0.55;
    leftArmX = -stride * 0.38;
    rightArmX = stride * 0.38;
    leftArmZ = 0.16;
    rightArmZ = -0.16;
    bodyPitch = 0.08;
  } else if (pose === "shock") {
    const tremor = Math.sin(t * 36) * 0.05;
    leftArmX = -2.25 + tremor;
    rightArmX = -2.25 - tremor;
    leftArmZ = -0.55;
    rightArmZ = 0.55;
    bodyY = 0.06 + Math.abs(Math.sin(t * 14)) * 0.06;
    bodyPitch = -0.1;
  } else if (pose === "chop") {
    const swing = Math.sin(t * 14);
    rightArmX = -1.4 + swing * 0.95;
    leftArmX = -0.45;
    bodyPitch = 0.14 + swing * 0.08;
  } else if (pose === "sprint") {
    const run = Math.sin(t * 15);
    leftLeg = run * 0.95;
    rightLeg = -run * 0.95;
    leftArmX = -run * 0.95;
    rightArmX = run * 0.95;
    bodyY = Math.abs(Math.cos(t * 15)) * 0.11;
    bodyPitch = 0.22;
  } else if (pose === "reach") {
    rightArmX = -1.35 + Math.sin(t * 5) * 0.12;
    leftArmX = -0.85;
    bodyPitch = 0.18;
  } else if (pose === "jump") {
    leftLeg = 0.62;
    rightLeg = -0.58;
    leftArmX = -1.9;
    rightArmX = -1.6;
    leftArmZ = 0.45;
    rightArmZ = -0.45;
    bodyPitch = 0.16;
  } else if (pose === "float") {
    bodyY = Math.sin(t * 2.2) * 0.09 - 0.35;
    leftArmZ = 0.65 + Math.sin(t * 2.0) * 0.15;
    rightArmZ = -0.65 - Math.sin(t * 2.0) * 0.15;
    leftLeg = Math.sin(t * 2.8) * 0.22;
    rightLeg = -Math.sin(t * 2.8) * 0.22;
  }

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, bodyY, 0]} rotation={[bodyPitch, 0, 0]}>
        <group position={[-0.13, 0.75, 0]} rotation={[leftLeg, 0, 0]}>
          <mesh position={[0, -0.375, 0]} castShadow>
            <boxGeometry args={[0.24, 0.75, 0.24]} />
            <meshStandardMaterial color={pal.pants} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.67, 0]} castShadow>
            <boxGeometry args={[0.25, 0.16, 0.26]} />
            <meshStandardMaterial color={pal.boots} roughness={0.92} />
          </mesh>
        </group>

        <group position={[0.13, 0.75, 0]} rotation={[rightLeg, 0, 0]}>
          <mesh position={[0, -0.375, 0]} castShadow>
            <boxGeometry args={[0.24, 0.75, 0.24]} />
            <meshStandardMaterial color={pal.pants} roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.67, 0]} castShadow>
            <boxGeometry args={[0.25, 0.16, 0.26]} />
            <meshStandardMaterial color={pal.boots} roughness={0.92} />
          </mesh>
        </group>

        <mesh position={[0, 1.125, 0]} castShadow>
          <boxGeometry args={[0.5, 0.75, 0.26]} />
          <meshStandardMaterial color={pal.shirt} roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.82, 0]} castShadow>
          <boxGeometry args={[0.52, 0.1, 0.28]} />
          <meshStandardMaterial color={pal.belt} roughness={0.85} />
        </mesh>

        <group position={[-0.37, 1.44, 0]} rotation={[leftArmX, 0, leftArmZ]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <boxGeometry args={[0.22, 0.34, 0.22]} />
            <meshStandardMaterial color={pal.shirt} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.46, 0]} castShadow>
            <boxGeometry args={[0.21, 0.36, 0.21]} />
            <meshStandardMaterial color={pal.skin} roughness={0.85} />
          </mesh>
        </group>

        <group position={[0.37, 1.44, 0]} rotation={[rightArmX, 0, rightArmZ]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <boxGeometry args={[0.22, 0.34, 0.22]} />
            <meshStandardMaterial color={pal.shirt} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.46, 0]} castShadow>
            <boxGeometry args={[0.21, 0.36, 0.21]} />
            <meshStandardMaterial color={pal.skin} roughness={0.85} />
          </mesh>
        </group>

        <group
          position={[0, 1.5, 0]}
          rotation={[
            headPitch + Math.sin(t * 2.1) * 0.03,
            headYaw + Math.sin(t * 1.4) * 0.04,
            0,
          ]}
        >
          <mesh position={[0, 0.25, 0]} material={headMaterials} castShadow>
            <boxGeometry args={[0.5, 0.5, 0.5]} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
