# voxel-shorts-skill

Agent skill and Remotion + Three.js starter project for rendering vertical `1080x1920` 3D voxel shorts and multi-episode series from code. No game client, screen recorder, or external 3D asset packs required.

The pipeline locks voiceover timing first, derives frame cues from word timestamps, mixes procedural sound effects and background music with voice ducking, and renders deterministic WebGL frames through Remotion.

## Requirements

- Node.js 20+
- Python 3.10+
- `ffmpeg` and `ffprobe` on `PATH`
- Google Chrome or Chromium (optional; set `CHROME_PATH` if installed in a non-standard location, otherwise Remotion downloads its headless shell)

## Install the skill

Copy `skill/voxel-shorts/` into your coding agent's skills directory:

```bash
# Antigravity
cp -r skill/voxel-shorts ~/.gemini/antigravity/skills/

# Claude Code
cp -r skill/voxel-shorts ~/.claude/skills/

# Cursor (project-local)
cp -r skill/voxel-shorts .cursor/skills/
```

Once installed, ask your agent to create a voxel short or multi-chapter series and point it to `starter/`.

## Quick start (starter project)

```bash
cd starter
npm install
pip install -r requirements.txt
```

1. Generate voiceover, word timestamps, and `captions.srt` from the sample script:

```bash
python scripts/generate_vo.py --script script.example.json
```

2. Mix procedural BGM + SFX and export `src/data/demo_cues.json` + `public/audio/mix.wav`:

```bash
python scripts/build_audio.py
```

3. Render half-resolution keyframe stills to inspect framing and captions before doing a full encode:

```bash
npm run stills
```

4. Render the final `1080x1920` MP4 (add `--web` to also emit a `<45 MiB` `faststart` copy for web uploaders with strict size caps):

```bash
npm run render
# or both master + web copy:
npm run render:web
```

To preview interactively in the browser:

```bash
npm run studio
```

## Multi-episode assembly

If you render a series as separate chapters (`ch01.mp4`, `ch02.mp4`, ... with matching `.srt` files), stitch them losslessly into a single compilation and generate a QA contact sheet:

```bash
python scripts/assemble_series.py \
  --inputs out/ch01.mp4 out/ch02.mp4 out/ch03.mp4 \
  --out out/full_movie.mp4 \
  --qa-sheet out/qa_sheet.png
```

## Repository layout

```text
skill/
  voxel-shorts/
    SKILL.md                 # Agent workflow and rules
    references/
      pipeline.md            # JSON schemas, audio mix notes, FFmpeg presets
      framing.md             # 9:16 camera framing and UI safe zones
starter/
  script.example.json        # Sample beat-by-beat script
  scripts/
    generate_vo.py           # Edge-TTS voiceover + WordBoundary timing + SRT
    build_audio.py           # Procedural SFX/BGM mixer + Remotion cues.json
    render_stills.mjs        # Fast keyframe check renderer
    render_video.mjs         # Full H.264 render + optional <45 MiB web copy
    assemble_series.py       # Lossless concat + shifted SRT + QA contact sheet
  src/
    lib/
      textures.ts            # Procedural 16x16 nearest-neighbor block textures
      VoxelCharacter.tsx     # Rigged voxel biped with poses and face expressions
      ParticleFX.tsx         # Deterministic explosion, debris, and smoke puffs
      Captions.tsx           # Word-synced 9:16 safe-zone caption overlay
    scenes/
      DemoShort.tsx          # Working example scene driven by demo_cues.json
```

## License

MIT. See [LICENSE](LICENSE).
