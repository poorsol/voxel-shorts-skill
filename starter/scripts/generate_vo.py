#!/usr/bin/env python3
"""Generate beat-locked Edge-TTS voiceover, word timestamps, and SRT captions."""

import argparse
import asyncio
import json
import pathlib
import re
import subprocess
import edge_tts

STARTER_ROOT = pathlib.Path(__file__).resolve().parent.parent


def format_srt_time(seconds: float) -> str:
    ms = int(round(max(0.0, seconds) * 1000))
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    secs, ms = divmod(ms, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def probe_duration(path: pathlib.Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    )
    return float(out.strip())


async def synth_beat(
    audio_dir: pathlib.Path,
    idx: int,
    beat_id: str,
    text: str,
    voice: str,
    rate: str,
    pitch: str,
):
    mp3_path = audio_dir / f"seg_{idx:02d}_{beat_id}.mp3"
    wav_path = audio_dir / f"seg_{idx:02d}_{beat_id}.wav"

    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    events = []
    with open(mp3_path, "wb") as fh:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                fh.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 10_000_000.0
                dur = chunk["duration"] / 10_000_000.0
                events.append({"w": chunk["text"], "s": start, "e": start + dur})

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(mp3_path),
            "-af",
            (
                "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-45dB,"
                "areverse,"
                "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,"
                "areverse"
            ),
            "-ar",
            "48000",
            "-ac",
            "1",
            str(wav_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return wav_path, probe_duration(wav_path), events


def reattach_punctuation(events: list[dict], raw_text: str) -> None:
    tokens = raw_text.split()
    if len(events) == len(tokens):
        for ev, tok in zip(events, tokens):
            ev["w"] = tok
        return

    ti = 0
    for ev in events:
        clean_ev = re.sub(r"[^\w]", "", ev["w"]).lower()
        while ti < len(tokens):
            clean_tok = re.sub(r"[^\w]", "", tokens[ti]).lower()
            if clean_tok == clean_ev or (clean_ev and clean_ev in clean_tok):
                ev["w"] = tokens[ti]
                ti += 1
                break
            ti += 1


def build_srt(words: list[dict], max_words: int = 3) -> str:
    groups = []
    chunk = []
    for w in words:
        prev = chunk[-1] if chunk else None
        gap = (w["s"] - prev["e"]) if prev else 0.0
        ends_sentence = bool(prev and re.search(r"[.!?]$", prev["w"]))
        if len(chunk) >= max_words or gap > 0.35 or ends_sentence:
            if chunk:
                groups.append(chunk)
            chunk = [w]
        else:
            chunk.append(w)
    if chunk:
        groups.append(chunk)

    lines = []
    for idx, grp in enumerate(groups, start=1):
        start = format_srt_time(grp[0]["s"])
        end = format_srt_time(grp[-1]["e"])
        text = " ".join(item["w"] for item in grp)
        lines.append(f"{idx}\n{start} --> {end}\n{text}\n")
    return "\n".join(lines)


async def run(script_path: pathlib.Path, out_dir: pathlib.Path) -> None:
    spec = json.loads(script_path.read_text(encoding="utf-8"))
    voice = spec.get("voice", "en-US-AndrewNeural")
    rate = spec.get("rate", "+14%")
    pitch = spec.get("pitch", "-1Hz")
    fps = int(spec.get("fps", 30))

    out_dir.mkdir(parents=True, exist_ok=True)
    all_words = []
    beats_out = []
    ffmpeg_inputs = []
    filter_parts = []
    cursor = 0.0

    for idx, beat in enumerate(spec["beats"]):
        beat_id = beat["id"]
        text = beat["text"]
        gap = float(beat.get("gap", 0.3))

        wav_path, dur, events = await synth_beat(out_dir, idx, beat_id, text, voice, rate, pitch)
        reattach_punctuation(events, text)

        ffmpeg_inputs.extend(["-i", str(wav_path)])
        filter_parts.append(f"[{idx}:a]apad=pad_dur={gap}[a{idx}]")

        beat_start = cursor
        for ev in events:
            all_words.append(
                {
                    "w": ev["w"],
                    "s": round(cursor + ev["s"], 3),
                    "e": round(cursor + ev["e"], 3),
                    "beat": beat_id,
                }
            )
        cursor += dur + gap
        beats_out.append(
            {
                "id": beat_id,
                "text": text,
                "start": round(beat_start, 3),
                "speech_end": round(beat_start + dur, 3),
                "end": round(cursor, 3),
                "start_frame": round(beat_start * fps),
                "end_frame": round(cursor * fps),
            }
        )

    concat_in = "".join(f"[a{i}]" for i in range(len(spec["beats"])))
    fc = ";".join(filter_parts) + f";{concat_in}concat=n={len(spec['beats'])}:v=0:a=1[out]"
    vo_wav = out_dir / "vo.wav"
    subprocess.run(
        ["ffmpeg", "-y", *ffmpeg_inputs, "-filter_complex", fc, "-map", "[out]", "-ar", "48000", "-ac", "1", str(vo_wav)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    total_dur = probe_duration(vo_wav)
    words_clean = [{"w": x["w"], "s": x["s"], "e": x["e"]} for x in all_words]

    (out_dir / "words.json").write_text(
        json.dumps(words_clean, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (out_dir / "captions.srt").write_text(build_srt(words_clean), encoding="utf-8")
    (out_dir / "beats.json").write_text(
        json.dumps(
            {
                "title": spec.get("title", "Untitled"),
                "hook": spec.get("hook", ["", ""]),
                "duration": round(total_dur, 3),
                "fps": fps,
                "frames": round(total_dur * fps),
                "beats": beats_out,
                "words": all_words,
                "sfx_keywords": spec.get("sfx_keywords", {}),
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    print(f"VO ready: {vo_wav} ({total_dur:.2f}s, {round(total_dur * fps)} frames, {len(all_words)} words)")
    for b in beats_out:
        print(f"  {b['id']} {b['start']:5.2f}-{b['end']:5.2f}s (f {b['start_frame']:4d}-{b['end_frame']:4d}): {b['text']}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate beat-locked voiceover and word timestamps.")
    parser.add_argument("--script", type=pathlib.Path, default=STARTER_ROOT / "script.example.json")
    parser.add_argument("--out-dir", type=pathlib.Path, default=STARTER_ROOT / "audio")
    args = parser.parse_args()
    asyncio.run(run(args.script, args.out_dir))


if __name__ == "__main__":
    main()
