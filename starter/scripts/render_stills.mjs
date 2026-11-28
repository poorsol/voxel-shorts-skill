#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function detectBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function argValue(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const compId = argValue("--comp", "DemoShort");
const scale = Number(argValue("--scale", "0.5"));
const outDir = path.resolve(ROOT, argValue("--out", "out/stills"));
fs.mkdirSync(outDir, { recursive: true });

const browserExecutable = detectBrowser();
const bundleLocation = await bundle({
  entryPoint: path.join(ROOT, "src", "index.ts"),
});

const comp = await selectComposition({
  serveUrl: bundleLocation,
  id: compId,
  ...(browserExecutable ? { browserExecutable } : {}),
  chromiumOptions: { gl: "angle" },
});

const customFrames = argValue("--frames", "");
const frames = customFrames
  ? customFrames.split(",").map((v) => Number(v.trim())).filter((n) => Number.isFinite(n))
  : [0, 0.25, 0.45, 0.65, 0.8, 0.94].map((p) =>
      Math.min(comp.durationInFrames - 1, Math.round(comp.durationInFrames * p))
    );

for (let i = 0; i < frames.length; i++) {
  const f = frames[i];
  const outPath = path.join(outDir, `${String(i + 1).padStart(2, "0")}_f${f}.png`);
  await renderStill({
    composition: comp,
    serveUrl: bundleLocation,
    output: outPath,
    frame: f,
    scale,
    ...(browserExecutable ? { browserExecutable } : {}),
    chromiumOptions: { gl: "angle" },
  });
  console.log("Rendered still:", outPath);
}
