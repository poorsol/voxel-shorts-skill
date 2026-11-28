#!/usr/bin/env python3
"""Mix voiceover with procedural BGM and word-synced SFX, then write Remotion cues."""

import argparse
import json
import pathlib
import wave
import numpy as np

STARTER_ROOT = pathlib.Path(__file__).resolve().parent.parent
SR = 48000


def read_wav_mono(path: pathlib.Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def write_wav_stereo(path: pathlib.Path, stereo: np.ndarray) -> None:
    clipped = np.clip(stereo, -0.98, 0.98)
    pcm = (clipped * 32767.0).astype(np.int16)
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def add_event(buf: np.ndarray, t_sec: float, sig: np.ndarray, gain: float = 1.0, pan: float = 0.0) -> None:
    i0 = max(0, int(t_sec * SR))
    i1 = min(len(buf), i0 + len(sig))
    if i1 <= i0:
        return
    seg = sig[: i1 - i0] * gain
    lg = np.sqrt(0.5 * (1.0 - pan))
    rg = np.sqrt(0.5 * (1.0 + pan))
    buf[i0:i1, 0] += seg * lg
    buf[i0:i1, 1] += seg * rg


def make_explosion(dur: float = 1.4, big: bool = False, seed: int = 1) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)

    f0 = 105.0 if big else 125.0
    freq = 26.0 + (f0 - 26.0) * np.exp(-t * 9.5)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) * np.exp(-t * (2.6 if big else 3.6))

    noise = rng.standard_normal(n).astype(np.float32)
    rumble = np.zeros_like(noise)
    alpha = 0.045 if big else 0.06
    acc = 0.0
    for i in range(n):
        acc += alpha * (noise[i] - acc)
        rumble[i] = acc
    rumble = (rumble / (np.max(np.abs(rumble)) + 1e-6)) * np.exp(-t * (2.2 if big else 3.0))

    crack = noise * np.exp(-t * 34.0) * 0.85
    debris = np.zeros(n, dtype=np.float32)
    for _ in range(14 if big else 8):
        dt = rng.uniform(0.08, dur * 0.72)
        di = int(dt * SR)
        dl = int(0.025 * SR)
        if di + dl < n:
            tt = np.linspace(0, 0.025, dl)
            debris[di : di + dl] += (
                np.sin(2 * np.pi * rng.uniform(350, 1200) * tt)
                * np.exp(-tt * 140)
                * rng.uniform(0.08, 0.22)
            )

    out = sub * 0.95 + rumble * 0.90 + crack * 0.75 + debris
    return np.tanh(out * (1.8 if big else 1.45)).astype(np.float32)


def make_fuse_hiss(dur: float = 0.7, seed: int = 7) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n).astype(np.float32)
    hiss = np.diff(np.diff(noise, prepend=0.0), prepend=0.0)
    hiss /= np.max(np.abs(hiss)) + 1e-6
    env = np.minimum(t / 0.06, 1.0) * (0.45 + 0.55 * (t / dur))
    pulse = (np.sin(2 * np.pi * (4.0 + 10.0 * t / dur) * t) > 0.75).astype(np.float32)
    beep = np.sin(2 * np.pi * (880 + 340 * t / dur) * t) * pulse * 0.14
    return (hiss * env * 0.42 + beep).astype(np.float32)


def make_step_click(seed: int = 11) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(0.11 * SR)
    t = np.linspace(0, 0.11, n, endpoint=False)
    thud = np.sin(2 * np.pi * (170 - 90 * t / 0.11) * t) * np.exp(-t * 48)
    grit = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 65) * 0.35
    return (thud * 0.7 + grit).astype(np.float32)


def make_wood_hit() -> np.ndarray:
    n = int(0.14 * SR)
    t = np.linspace(0, 0.14, n, endpoint=False)
    return ((np.sin(2 * np.pi * 240 * t) * 0.7 + np.sin(2 * np.pi * 510 * t) * 0.35) * np.exp(-t * 42)).astype(
        np.float32
    )


def make_riser(dur: float = 2.4) -> np.ndarray:
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    u = t / dur
    freq = 90.0 * (4.5**u)
    return (np.sin(2 * np.pi * np.cumsum(freq) / SR) * (u**1.8) * 0.45).astype(np.float32)


def build_music(total_dur: float, climax_start: float, calm_start: float) -> np.ndarray:
    n = int(total_dur * SR)
    t = np.linspace(0, total_dur, n, endpoint=False)
    stereo = np.zeros((n, 2), dtype=np.float32)

    climax_end = max(climax_start + 0.5, calm_start - 0.2)
    tension = np.where(
        t < climax_start,
        0.38 + 0.27 * (t / max(climax_start, 0.1)),
        np.where(
            t < climax_end,
            0.65 + 0.35 * ((t - climax_start) / max(climax_end - climax_start, 0.1)),
            np.clip(1.0 - (t - climax_end) / 0.8, 0.0, 1.0),
        ),
    ).astype(np.float32)

    calm = np.clip((t - (calm_start - 0.3)) / 1.2, 0.0, 1.0)
    fade_out = np.clip((total_dur - t) / 0.8, 0.0, 1.0)

    drone_l = (
        np.sin(2 * np.pi * 36.71 * t) * 0.35
        + np.sin(2 * np.pi * 73.42 * t + 0.2) * 0.28
        + np.sin(2 * np.pi * 110.0 * t + 0.6 * np.sin(2 * np.pi * 0.25 * t)) * 0.18
        + np.sin(2 * np.pi * 174.61 * t) * 0.10 * tension
    )
    drone_r = (
        np.sin(2 * np.pi * 36.71 * t + 0.15) * 0.35
        + np.sin(2 * np.pi * 73.70 * t) * 0.28
        + np.sin(2 * np.pi * 110.35 * t + 0.6 * np.cos(2 * np.pi * 0.25 * t)) * 0.18
        + np.sin(2 * np.pi * 174.9 * t) * 0.10 * tension
    )

    pulse_rate = np.where(t < climax_start, 2.0, np.where(t < climax_end, 4.0, 0.0))
    pulse_phase = np.cumsum(pulse_rate) / SR
    pulse_env = np.exp(-((pulse_phase % 1.0) * 8.5))
    notes = np.array([73.42, 73.42, 87.31, 73.42, 82.41, 73.42, 69.30, 73.42], dtype=np.float32)
    ost_phase = 2 * np.pi * np.cumsum(notes[(np.floor(pulse_phase).astype(np.int32)) % 8]) / SR
    ost = (np.sin(ost_phase) + 0.35 * np.sin(2 * ost_phase)) * pulse_env * tension * 0.36

    pad_l = (
        np.sin(2 * np.pi * 146.83 * t) * 0.24
        + np.sin(2 * np.pi * 220.0 * t) * 0.20
        + np.sin(2 * np.pi * 277.18 * t) * 0.14
        + np.sin(2 * np.pi * 329.63 * t) * 0.11
    ) * calm * 0.65
    pad_r = (
        np.sin(2 * np.pi * 147.1 * t) * 0.24
        + np.sin(2 * np.pi * 219.6 * t) * 0.20
        + np.sin(2 * np.pi * 277.5 * t) * 0.14
        + np.sin(2 * np.pi * 329.2 * t) * 0.11
    ) * calm * 0.65

    stereo[:, 0] = (drone_l * tension * 0.55 + ost + pad_l) * fade_out
    stereo[:, 1] = (drone_r * tension * 0.55 + ost * 0.96 + pad_r) * fade_out
    return stereo


def find_word_time(words: list[dict], keyword: str, after: float = 0.0) -> float:
    kw = keyword.lower()
    for w in words:
        if w["s"] >= after and kw in w["w"].lower():
            return float(w["s"])
    return after


def main() -> None:
    parser = argparse.ArgumentParser(description="Build stereo mix and frame-accurate Remotion cues.")
    parser.add_argument("--audio-dir", type=pathlib.Path, default=STARTER_ROOT / "audio")
    parser.add_argument("--public-audio", type=pathlib.Path, default=STARTER_ROOT / "public" / "audio" / "mix.wav")
    parser.add_argument("--cues-out", type=pathlib.Path, default=STARTER_ROOT / "src" / "data" / "demo_cues.json")
    args = parser.parse_args()

    meta = json.loads((args.audio_dir / "beats.json").read_text(encoding="utf-8"))
    vo = read_wav_mono(args.audio_dir / "vo.wav")
    fps = int(meta.get("fps", 30))
    total_dur = len(vo) / SR
    beats = {b["id"]: b for b in meta["beats"]}
    words = meta["words"]
    kw_map = meta.get("sfx_keywords", {})

    def resolve_cue(name: str, fallback: float) -> float:
        spec = kw_map.get(name)
        if not spec:
            return fallback
        beat_start = beats.get(spec["beat"], {}).get("start", fallback)
        return find_word_time(words, spec["keyword"], beat_start)

    t_tnt = resolve_cue("tnt_reveal", total_dur * 0.25)
    t_step = resolve_cue("step_foot", total_dur * 0.35)
    t_step_boom = resolve_cue("step_boom", t_step + 0.8)
    t_chop = resolve_cue("tree_chop", total_dur * 0.52)
    t_tree_boom = resolve_cue("tree_boom", t_chop + 0.9)
    t_climax = resolve_cue("climax_start", total_dur * 0.68)
    t_calm = resolve_cue("calm_start", total_dur * 0.85)

    music = build_music(total_dur, t_climax, t_calm)
    sfx = np.zeros((len(vo), 2), dtype=np.float32)

    add_event(sfx, 0.02, make_explosion(0.9, big=False, seed=1), gain=0.55)
    add_event(sfx, max(0.0, t_tnt - 0.15), make_fuse_hiss(0.6, seed=2), gain=0.42)
    add_event(sfx, t_step, make_step_click(11), gain=0.85, pan=-0.1)
    add_event(sfx, t_step + 0.12, make_fuse_hiss(max(0.4, t_step_boom - t_step - 0.1), seed=3), gain=0.52)
    add_event(sfx, t_step_boom, make_explosion(1.3, big=True, seed=4), gain=0.82)
    add_event(sfx, t_chop, make_wood_hit(), gain=0.82, pan=0.15)
    add_event(sfx, t_chop + 0.22, make_wood_hit(), gain=0.72, pan=0.15)
    add_event(sfx, t_chop + 0.4, make_fuse_hiss(max(0.45, t_tree_boom - t_chop - 0.35), seed=5), gain=0.52)
    add_event(sfx, t_tree_boom, make_explosion(1.45, big=True, seed=6), gain=0.86, pan=-0.1)
    add_event(sfx, t_climax, make_riser(2.2), gain=0.35)
    add_event(sfx, t_climax + 0.85, make_explosion(1.15, big=True, seed=7), gain=0.68, pan=0.25)

    vo_abs = np.abs(vo)
    win = int(0.18 * SR)
    vo_env = np.convolve(vo_abs, np.ones(win, dtype=np.float32) / win, mode="same")
    duck = np.where(vo_env > 0.015, 0.58, 1.0).astype(np.float32)
    smooth = int(0.12 * SR)
    duck = np.convolve(duck, np.ones(smooth, dtype=np.float32) / smooth, mode="same")

    vo_rms = np.sqrt(np.mean(vo**2)) + 1e-6
    vo_norm = np.tanh((vo * (0.22 / vo_rms)) * 1.1)

    mix = np.zeros((len(vo), 2), dtype=np.float32)
    mix[:, 0] = vo_norm * 0.92 + music[:, 0] * duck * 0.40 + sfx[:, 0] * 0.44
    mix[:, 1] = vo_norm * 0.92 + music[:, 1] * duck * 0.40 + sfx[:, 1] * 0.44
    mix = np.tanh(mix * 1.05)

    write_wav_stereo(args.audio_dir / "music.wav", music)
    write_wav_stereo(args.audio_dir / "sfx.wav", sfx)
    write_wav_stereo(args.audio_dir / "mix.wav", mix)
    write_wav_stereo(args.public_audio, mix)

    cues = {
        "title": meta.get("title", "Untitled"),
        "hook": meta.get("hook", ["", ""]),
        "duration": round(total_dur, 3),
        "fps": fps,
        "frames": int(round(total_dur * fps)),
        "hasAudio": True,
        "beats": beats,
        "events": {
            "hook_boom": 1,
            "tnt_reveal": int(round(t_tnt * fps)),
            "step_foot": int(round(t_step * fps)),
            "step_boom": int(round(t_step_boom * fps)),
            "tree_chop": int(round(t_chop * fps)),
            "tree_boom": int(round(t_tree_boom * fps)),
            "climax_start": int(round(t_climax * fps)),
            "calm_start": int(round(t_calm * fps)),
        },
        "words": [{"w": x["w"], "s": x["s"], "e": x["e"]} for x in words],
    }
    args.cues_out.parent.mkdir(parents=True, exist_ok=True)
    args.cues_out.write_text(json.dumps(cues, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Mix built: {args.public_audio} ({total_dur:.2f}s, {cues['frames']} frames)")
    print("Cues written:", args.cues_out)


if __name__ == "__main__":
    main()
