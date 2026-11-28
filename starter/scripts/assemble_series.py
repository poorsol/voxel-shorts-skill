#!/usr/bin/env python3
"""Concatenate rendered chapter MP4s losslessly, merge SRTs, and build a QA contact sheet."""

import argparse
import math
import pathlib
import re
import subprocess


def format_srt_time(seconds: float) -> str:
    ms = int(round(max(0.0, seconds) * 1000))
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    secs, ms = divmod(ms, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def parse_srt_time(ts: str) -> float:
    h, m, rest = ts.split(":")
    s, ms = rest.split(",")
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def probe_duration(mp4: pathlib.Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(mp4),
        ],
        text=True,
    )
    return float(out.strip())


def shift_srt_blocks(srt_text: str, offset: float, start_idx: int) -> tuple[list[str], int]:
    blocks = [b.strip() for b in re.split(r"\n\s*\n", srt_text.strip()) if b.strip()]
    shifted = []
    idx = start_idx
    for block in blocks:
        lines = block.splitlines()
        if len(lines) < 3 or "-->" not in lines[1]:
            continue
        start_s, end_s = [part.strip() for part in lines[1].split("-->")]
        new_start = format_srt_time(parse_srt_time(start_s) + offset)
        new_end = format_srt_time(parse_srt_time(end_s) + offset)
        body = "\n".join(lines[2:])
        shifted.append(f"{idx}\n{new_start} --> {new_end}\n{body}\n")
        idx += 1
    return shifted, idx


def main() -> None:
    parser = argparse.ArgumentParser(description="Assemble chapter MP4s into one full movie.")
    parser.add_argument("--inputs", nargs="+", type=pathlib.Path, required=True, help="Ordered list of chapter MP4s.")
    parser.add_argument("--out", type=pathlib.Path, required=True, help="Output merged MP4 path.")
    parser.add_argument("--qa-sheet", type=pathlib.Path, default=None, help="Optional QA contact sheet PNG path.")
    args = parser.parse_args()

    out_dir = args.out.parent
    out_dir.mkdir(parents=True, exist_ok=True)

    concat_lines = []
    merged_srt = []
    srt_idx = 1
    offset = 0.0
    chapters = []

    for mp4 in args.inputs:
        if not mp4.exists():
            raise FileNotFoundError(f"Missing chapter MP4: {mp4}")
        dur = probe_duration(mp4)
        chapters.append((mp4.stem, offset, dur))
        concat_lines.append(f"file '{mp4.resolve().as_posix()}'")

        srt_path = mp4.with_suffix(".srt")
        if srt_path.exists():
            blocks, srt_idx = shift_srt_blocks(srt_path.read_text(encoding="utf-8"), offset, srt_idx)
            merged_srt.extend(blocks)
        offset += dur

    concat_file = out_dir / "_concat_list.txt"
    concat_file.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_file),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            str(args.out),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    concat_file.unlink(missing_ok=True)

    if merged_srt:
        out_srt = args.out.with_suffix(".srt")
        out_srt.write_text("\n".join(merged_srt), encoding="utf-8")
        print(f"Merged SRT: {out_srt} ({srt_idx - 1} cues)")

    final_dur = probe_duration(args.out)
    print(f"Assembled MP4: {args.out} ({final_dur:.2f}s / {final_dur / 60:.2f} min)")
    print("Chapter timestamps:")
    for name, start_s, dur in chapters:
        mm, ss = divmod(int(start_s), 60)
        print(f"  {mm:02d}:{ss:02d} {name} ({dur:.1f}s)")

    if args.qa_sheet:
        cols = min(4, len(chapters))
        rows = math.ceil(len(chapters) / cols)
        sample_pngs = []
        for idx, (_, start_s, dur) in enumerate(chapters):
            p = out_dir / f"_qa_{idx:02d}.png"
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-ss",
                    f"{start_s + dur * 0.5:.2f}",
                    "-i",
                    str(args.out),
                    "-frames:v",
                    "1",
                    "-vf",
                    "scale=270:-1",
                    str(p),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            sample_pngs.append(p)

        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(out_dir / "_qa_%02d.png"),
                "-vf",
                f"tile={cols}x{rows}",
                str(args.qa_sheet),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        for p in sample_pngs:
            p.unlink(missing_ok=True)
        print(f"QA sheet: {args.qa_sheet}")


if __name__ == "__main__":
    main()
