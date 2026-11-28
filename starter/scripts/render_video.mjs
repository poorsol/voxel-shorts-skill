#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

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
const crf = Number(argValue("--crf", "18"));
const concurrency = Number(argValue("--concurrency", "4"));
const makeWebCopy = process.argv.includes("--web");
const outPath = path.resolve(ROOT, argValue("--out", `out/${compId}.mp4`));
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const browserExecutable = detectBrowser();
console.log(`Bundling ${compId}...`);
const bundleLocation = await bundle({
  entryPoint: path.join(ROOT, "src", "index.ts"),
});

const comp = await selectComposition({
  serveUrl: bundleLocation,
  id: compId,
  ...(browserExecutable ? { browserExecutable } : {}),
  chromiumOptions: { gl: "angle" },
});

console.log(`Rendering ${comp.durationInFrames} frames (${comp.width}x${comp.height} @ ${comp.fps}fps)...`);
let lastPct = -1;
await renderMedia({
  composition: comp,
  serveUrl: bundleLocation,
  codec: "h264",
  crf,
  pixelFormat: "yuv420p",
  outputLocation: outPath,
  ...(browserExecutable ? { browserExecutable } : {}),
  chromiumOptions: { gl: "angle" },
  concurrency,
  onProgress: ({ progress }) => {
    const pct = Math.floor(progress * 10) * 10;
    if (pct !== lastPct) {
      lastPct = pct;
      console.log(`Progress: ${pct}%`);
    }
  },
});
console.log("Master MP4:", outPath);

if (makeWebCopy) {
  const webPath = outPath.replace(/\.mp4$/i, "_web.mp4");
  console.log("Encoding web-optimized copy (<45 MiB target)...");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      outPath,
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "23",
      "-maxrate",
      "3500k",
      "-bufsize",
      "7000k",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      webPath,
    ],
    { stdio: "inherit" }
  );
  const sizeMb = (fs.statSync(webPath).size / (1024 * 1024)).toFixed(2);
  console.log(`Web MP4: ${webPath} (${sizeMb} MiB)`);
}
