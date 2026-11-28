import * as THREE from "three";

export type BlockType =
  | "grass"
  | "dirt"
  | "stone"
  | "oak_log"
  | "oak_leaves"
  | "oak_planks"
  | "chest"
  | "tnt"
  | "obsidian"
  | "portal"
  | "water"
  | "scorched";

type PixelWriter = (x: number, y: number, r: number, g: number, b: number, a?: number) => void;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function makePixelTexture(draw: (setPx: PixelWriter) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(16, 16);
  const data = img.data;

  const setPx: PixelWriter = (x, y, r, g, b, a = 255) => {
    const i = (y * 16 + x) * 4;
    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
    data[i + 3] = clampByte(a);
  };

  draw(setPx);
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildTextures() {
  const randInt = (rng: () => number, lo: number, hi: number) =>
    lo + Math.floor(rng() * (hi - lo + 1));

  const grassTop = makePixelTexture((px) => {
    const rng = mulberry32(101);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = randInt(rng, -20, 22);
        let r = 98 + n;
        let g = 172 + n;
        let b = 60 + n;
        const p = rng();
        if (p < 0.22) {
          r -= 16;
          g -= 14;
          b -= 10;
        } else if (p > 0.85) {
          r += 18;
          g += 22;
          b += 8;
        }
        px(x, y, r, g, b);
      }
    }
  });

  const dirtRGB: [number, number, number][][] = Array.from({ length: 16 }, () => []);
  const dirt = makePixelTexture((px) => {
    const rng = mulberry32(102);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = randInt(rng, -18, 18);
        let r = 138 + n;
        let g = 98 + n;
        let b = 68 + n;
        const p = rng();
        if (p < 0.08) {
          r = 108;
          g = 104;
          b = 99;
        } else if (p < 0.16) {
          r = 92;
          g = 62;
          b = 42;
        }
        dirtRGB[y][x] = [r, g, b];
        px(x, y, r, g, b);
      }
    }
  });

  const grassSide = makePixelTexture((px) => {
    const rng = mulberry32(103);
    const overhang = [4, 3, 5, 4, 3, 4, 6, 4, 3, 5, 4, 3, 5, 4, 3, 4];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (y < overhang[x]) {
          const n = randInt(rng, -15, 16);
          const edge = y === overhang[x] - 1 ? -18 : 0;
          px(x, y, 96 + n + edge, 170 + n + edge, 58 + n + edge);
        } else {
          const [r, g, b] = dirtRGB[y][x];
          px(x, y, r, g, b);
        }
      }
    }
  });

  const stone = makePixelTexture((px) => {
    const rng = mulberry32(104);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const n = randInt(rng, -15, 15);
        const crack = (y === 4 || y === 10 || y === 14) && x >= 3 && x <= 11 ? -22 : 0;
        px(x, y, 132 + n + crack, 134 + n + crack, 138 + n + crack);
      }
    }
  });

  const oakLogSide = makePixelTexture((px) => {
    const rng = mulberry32(105);
    const cols = [98, 118, 106, 80, 116, 108, 86, 120, 100, 82, 112, 122, 94, 78, 114, 102];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const c = cols[x] + randInt(rng, -10, 10);
        px(x, y, c, c * 0.78, c * 0.48);
      }
    }
  });

  const oakLogTop = makePixelTexture((px) => {
    const rng = mulberry32(106);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        const n = randInt(rng, -8, 8);
        if (d > 6.6) px(x, y, 92 + n, 70 + n, 44 + n);
        else if (Math.floor(d) % 2 === 0) px(x, y, 188 + n, 152 + n, 100 + n);
        else px(x, y, 156 + n, 120 + n, 74 + n);
      }
    }
  });

  const oakLeaves = makePixelTexture((px) => {
    const rng = mulberry32(107);
    const palette = [
      [52, 120, 34],
      [70, 148, 44],
      [88, 170, 54],
      [38, 92, 26],
      [108, 186, 62],
    ];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const [r, g, b] = palette[randInt(rng, 0, palette.length - 1)];
        px(x, y, r, g, b);
      }
    }
  });

  const oakPlanks = makePixelTexture((px) => {
    const rng = mulberry32(108);
    for (let y = 0; y < 16; y++) {
      const shift = randInt(rng, -8, 8);
      for (let x = 0; x < 16; x++) {
        if (y === 0 || y === 4 || y === 8 || y === 12) {
          px(x, y, 118, 88, 50);
        } else if (
          (y < 4 && x === 8) ||
          (y >= 4 && y < 8 && x === 3) ||
          (y >= 8 && y < 12 && x === 12) ||
          (y >= 12 && x === 6)
        ) {
          px(x, y, 126, 94, 54);
        } else {
          const n = randInt(rng, -8, 8);
          px(x, y, 178 + shift + n, 140 + shift + n, 86 + shift + n);
        }
      }
    }
  });

  const drawChestFace = (px: PixelWriter, withClasp: boolean, isTop: boolean) => {
    const rng = mulberry32(109);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (x === 0 || x === 15 || y === 0 || y === 15) px(x, y, 74, 48, 22);
        else if (x === 1 || x === 14 || y === 1 || y === 14) px(x, y, 118, 80, 36);
        else if (!isTop && y === 5) px(x, y, 52, 32, 14);
        else {
          const n = randInt(rng, -10, 10);
          px(x, y, 174 + n, 122 + n, 50 + n);
        }
      }
    }
    if (withClasp) {
      for (let y = 4; y <= 7; y++) {
        for (let x = 6; x <= 9; x++) px(x, y, 222, 214, 188);
      }
      for (let y = 5; y <= 6; y++) {
        for (let x = 7; x <= 8; x++) px(x, y, 250, 240, 198);
      }
      px(7, 7, 130, 120, 104);
      px(8, 7, 130, 120, 104);
    }
  };
  const chestFront = makePixelTexture((px) => drawChestFace(px, true, false));
  const chestSide = makePixelTexture((px) => drawChestFace(px, false, false));
  const chestTop = makePixelTexture((px) => drawChestFace(px, false, true));

  const tntSide = makePixelTexture((px) => {
    const rng = mulberry32(110);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (y >= 5 && y <= 10) {
          const c = 244 + randInt(rng, -6, 6);
          px(x, y, c, c - 4, c - 8);
        } else {
          let r = 212;
          let g = 42;
          let b = 28;
          if (x % 4 === 0) {
            r = 154;
            g = 24;
            b = 18;
          } else if (x % 4 === 2) {
            r = 236;
            g = 58;
            b = 38;
          }
          if (y === 4 || y === 11) {
            r *= 0.72;
            g *= 0.72;
            b *= 0.72;
          }
          const n = randInt(rng, -6, 6);
          px(x, y, r + n, g + n, b + n);
        }
      }
    }
    const labelPixels: [number, number][] = [
      [2, 6], [3, 6], [4, 6], [3, 7], [3, 8], [3, 9],
      [6, 6], [6, 7], [6, 8], [6, 9], [7, 7], [8, 8], [9, 6], [9, 7], [9, 8], [9, 9],
      [11, 6], [12, 6], [13, 6], [12, 7], [12, 8], [12, 9],
    ];
    for (const [lx, ly] of labelPixels) px(lx, ly, 18, 16, 20);
  });

  const tntTop = makePixelTexture((px) => {
    const rng = mulberry32(111);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (x === 0 || x === 15 || y === 0 || y === 15) px(x, y, 138, 24, 18);
        else if (x % 4 === 0 || y % 4 === 0) px(x, y, 162, 34, 24);
        else {
          const n = randInt(rng, -10, 10);
          px(x, y, 224 + n, 56 + n, 38 + n);
        }
        if (x >= 5 && x <= 10 && y >= 5 && y <= 10) px(x, y, 42, 38, 36);
        if (x >= 6 && x <= 9 && y >= 6 && y <= 9) px(x, y, 24, 22, 20);
        if (x >= 7 && x <= 8 && y >= 7 && y <= 8) px(x, y, 242, 205, 118);
      }
    }
  });

  const tntBottom = makePixelTexture((px) => {
    const rng = mulberry32(112);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (x % 4 === 0 || y % 4 === 0) px(x, y, 146, 28, 20);
        else {
          const n = randInt(rng, -10, 10);
          px(x, y, 214 + n, 48 + n, 34 + n);
        }
      }
    }
  });

  const obsidian = makePixelTexture((px) => {
    const rng = mulberry32(113);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const p = rng();
        if (p < 0.18) px(x, y, 86, 48, 132);
        else if (p < 0.4) px(x, y, 46, 28, 72);
        else {
          const n = randInt(rng, -6, 6);
          px(x, y, 26 + n, 18 + n, 42 + n);
        }
      }
    }
  });

  const portal = makePixelTexture((px) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const v = Math.sin((x - 7.5) * 0.55) + Math.cos((y - 7.5) * 0.55);
        if (v > 0.65) px(x, y, 246, 150, 255, 240);
        else if (v > -0.3) px(x, y, 184, 58, 248, 225);
        else px(x, y, 116, 24, 202, 210);
      }
    }
  });

  const water = makePixelTexture((px) => {
    const rng = mulberry32(114);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const wave = (x + y) % 5 === 0 ? 28 : 0;
        const n = randInt(rng, -8, 8);
        px(x, y, 42 + wave + n, 156 + wave + n, 240 + wave + n, 220);
      }
    }
  });

  const scorched = makePixelTexture((px) => {
    const rng = mulberry32(115);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rng() < 0.08) px(x, y, 245, 112, 32);
        else {
          const n = randInt(rng, -14, 14);
          px(x, y, 64 + n, 60 + n, 66 + n);
        }
      }
    }
  });

  return {
    grassTop,
    grassSide,
    dirt,
    stone,
    oakLogSide,
    oakLogTop,
    oakLeaves,
    oakPlanks,
    chestFront,
    chestSide,
    chestTop,
    tntSide,
    tntTop,
    tntBottom,
    obsidian,
    portal,
    water,
    scorched,
  };
}

export interface MaterialBank {
  blocks: Record<BlockType, THREE.Material | THREE.Material[]>;
  tntWhiteFlash: THREE.MeshStandardMaterial;
  tntHotGlow: THREE.MeshStandardMaterial[];
}

let cachedBank: MaterialBank | null = null;

export function getMaterialBank(): MaterialBank {
  if (cachedBank) return cachedBank;
  const t = buildTextures();

  const std = (map: THREE.Texture, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0.04, ...extra });

  const grassTop = std(t.grassTop);
  const grassSide = std(t.grassSide);
  const dirt = std(t.dirt);
  const stone = std(t.stone);
  const logSide = std(t.oakLogSide);
  const logTop = std(t.oakLogTop);
  const leaves = std(t.oakLeaves, { roughness: 0.92 });
  const planks = std(t.oakPlanks);
  const chestFront = std(t.chestFront);
  const chestSide = std(t.chestSide);
  const chestTop = std(t.chestTop);
  const tntSide = std(t.tntSide);
  const tntTop = std(t.tntTop);
  const tntBot = std(t.tntBottom);
  const obsidian = std(t.obsidian, { roughness: 0.5, metalness: 0.15 });

  const portal = new THREE.MeshBasicMaterial({
    map: t.portal,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });

  const water = std(t.water, {
    transparent: true,
    opacity: 0.84,
    roughness: 0.16,
    metalness: 0.1,
    emissive: new THREE.Color("#1668b8"),
    emissiveIntensity: 0.35,
  });

  const scorched = std(t.scorched, {
    emissive: new THREE.Color("#ff4400"),
    emissiveIntensity: 0.22,
  });

  const blocks: Record<BlockType, THREE.Material | THREE.Material[]> = {
    grass: [grassSide, grassSide, grassTop, dirt, grassSide, grassSide],
    dirt,
    stone,
    oak_log: [logSide, logSide, logTop, logTop, logSide, logSide],
    oak_leaves: leaves,
    oak_planks: planks,
    chest: [chestSide, chestSide, chestTop, chestSide, chestFront, chestSide],
    tnt: [tntSide, tntSide, tntTop, tntBot, tntSide, tntSide],
    obsidian,
    portal,
    water,
    scorched,
  };

  const tntWhiteFlash = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#ffffff"),
    emissive: new THREE.Color("#fff3d6"),
    emissiveIntensity: 1.6,
    roughness: 0.35,
  });

  const tntHotSide = std(t.tntSide, {
    emissive: new THREE.Color("#ff2200"),
    emissiveIntensity: 0.28,
  });
  const tntHotTop = std(t.tntTop, {
    emissive: new THREE.Color("#ff4400"),
    emissiveIntensity: 0.35,
  });

  cachedBank = {
    blocks,
    tntWhiteFlash,
    tntHotGlow: [tntHotSide, tntHotSide, tntHotTop, tntBot, tntHotSide, tntHotSide],
  };
  return cachedBank;
}
