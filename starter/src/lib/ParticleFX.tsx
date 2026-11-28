import React, { useMemo } from "react";
import * as THREE from "three";

interface ExplosionFXProps {
  center: [number, number, number];
  frame: number;
  startFrame: number;
  fps?: number;
  scale?: number;
  debrisColor?: string;
  secondaryColor?: string;
  seed?: number;
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export const ExplosionFX: React.FC<ExplosionFXProps> = ({
  center,
  frame,
  startFrame,
  fps = 30,
  scale = 1.0,
  debrisColor = "#8a5f3b",
  secondaryColor = "#cc3424",
  seed = 1,
}) => {
  const df = frame - startFrame;

  const particles = useMemo(() => {
    const debris = Array.from({ length: 28 }, (_, i) => {
      const angle = hash(seed * 97 + i * 3.1) * Math.PI * 2;
      const speed = (3.0 + hash(seed * 53 + i * 7.7) * 6.5) * scale;
      const vy = (4.5 + hash(seed * 29 + i * 5.3) * 7.5) * scale;
      const sz = (0.18 + hash(seed * 19 + i * 11.1) * 0.28) * Math.min(scale, 1.35);
      const rot = [
        (hash(i * 13 + seed) - 0.5) * 14,
        (hash(i * 17 + seed) - 0.5) * 14,
        (hash(i * 23 + seed) - 0.5) * 14,
      ];
      const useSec = hash(seed * 41 + i) > 0.62;
      return { vx: Math.cos(angle) * speed, vy, vz: Math.sin(angle) * speed, sz, rot, useSec };
    });

    const smoke = Array.from({ length: 18 }, (_, i) => {
      const angle = hash(seed * 131 + i * 4.3) * Math.PI * 2;
      const rad = (0.5 + hash(seed * 67 + i * 2.9) * 2.4) * scale;
      const vy = (1.6 + hash(seed * 71 + i * 6.1) * 3.6) * scale;
      const sz = (0.45 + hash(seed * 83 + i * 3.7) * 0.85) * scale;
      const warm = hash(seed * 101 + i) < 0.35;
      return {
        dx: Math.cos(angle) * rad,
        dy: hash(i * 9 + seed) * 1.1,
        dz: Math.sin(angle) * rad,
        vy,
        sz,
        warm,
      };
    });

    return { debris, smoke };
  }, [seed, scale]);

  if (df < 0 || df > Math.round(fps * 2.15)) return null;
  const t = df / fps;

  const coreFade = Math.max(0, 1 - t / 0.38);
  const coreRadius = (0.6 + t * 8.5) * scale;
  const ringFade = Math.max(0, 1 - t / 0.45);
  const ringRadius = (0.5 + t * 14.0) * scale;
  const lightIntensity = Math.max(0, 1 - t / 0.5) * 42 * scale;

  return (
    <group position={center}>
      {lightIntensity > 0.1 && (
        <pointLight color="#ff7a22" intensity={lightIntensity} distance={22 * scale} decay={1.6} />
      )}

      {coreFade > 0.01 && (
        <mesh scale={[coreRadius, coreRadius, coreRadius]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshBasicMaterial
            color={t < 0.1 ? "#ffffff" : "#ff8822"}
            transparent
            opacity={coreFade * 0.92}
          />
        </mesh>
      )}

      {ringFade > 0.01 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
          <ringGeometry args={[ringRadius * 0.72, ringRadius, 24]} />
          <meshBasicMaterial
            color="#ffe3a8"
            transparent
            opacity={ringFade * 0.7}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {particles.debris.map((d, idx) => {
        const px = d.vx * t;
        const py = Math.max(-2.5, d.vy * t - 0.5 * 16.0 * t * t);
        const pz = d.vz * t;
        const fade = Math.max(0, 1 - Math.max(0, t - 1.1) / 0.9);
        if (fade <= 0.02) return null;
        return (
          <mesh
            key={`d-${idx}`}
            position={[px, py, pz]}
            rotation={[d.rot[0] * t, d.rot[1] * t, d.rot[2] * t]}
            scale={[d.sz * fade, d.sz * fade, d.sz * fade]}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={d.useSec ? secondaryColor : debrisColor}
              roughness={0.85}
            />
          </mesh>
        );
      })}

      {particles.smoke.map((s, idx) => {
        const expand = 0.5 + t * 1.45;
        const opacity = Math.max(0, 1 - t / 1.85) * 0.78;
        if (opacity <= 0.02) return null;
        const py = s.dy + s.vy * t;
        const drift = 1 + t * 0.65;
        return (
          <mesh
            key={`s-${idx}`}
            position={[s.dx * drift, py, s.dz * drift]}
            rotation={[t * 0.7 + idx, t * 0.9, 0]}
            scale={[s.sz * expand, s.sz * expand, s.sz * expand]}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={s.warm && t < 0.45 ? "#ff7024" : "#3a383c"}
              emissive={s.warm && t < 0.45 ? "#ff4800" : "#000000"}
              emissiveIntensity={s.warm && t < 0.45 ? 0.9 : 0}
              transparent
              opacity={opacity}
              roughness={1}
            />
          </mesh>
        );
      })}
    </group>
  );
};
