import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export interface TimedWord {
  w: string;
  s: number;
  e: number;
}

interface CaptionsProps {
  words: TimedWord[];
  wordsPerGroup?: number;
  highlightColor?: string;
}

interface WordGroup {
  start: number;
  end: number;
  words: TimedWord[];
}

export const Captions: React.FC<CaptionsProps> = ({
  words,
  wordsPerGroup = 3,
  highlightColor = "#FFD21F",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const now = frame / fps;

  const groups = useMemo(() => {
    const out: WordGroup[] = [];
    let current: TimedWord[] = [];

    for (const word of words) {
      const prev = current[current.length - 1];
      const gap = prev ? word.s - prev.e : 0;
      const endsSentence = prev ? /[.!?]$/.test(prev.w) : false;

      if (current.length >= wordsPerGroup || gap > 0.35 || endsSentence) {
        if (current.length > 0) {
          out.push({
            start: current[0].s,
            end: current[current.length - 1].e,
            words: current,
          });
        }
        current = [word];
      } else {
        current.push(word);
      }
    }

    if (current.length > 0) {
      out.push({
        start: current[0].s,
        end: current[current.length - 1].e,
        words: current,
      });
    }
    return out;
  }, [words, wordsPerGroup]);

  const active = groups.find((g) => now >= g.start - 0.04 && now <= g.end + 0.14);
  if (!active) return null;

  const pop = Math.min(1, Math.max(0, (now - active.start + 0.04) / 0.08));
  const scale = 0.92 + 0.08 * pop;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: "24%",
        paddingLeft: "8%",
        paddingRight: "14%",
      }}
    >
      <div
        style={{
          transform: `scale(${scale})`,
          textAlign: "center",
          fontFamily: '"Arial Black", "Impact", sans-serif',
          fontSize: 64,
          fontWeight: 900,
          lineHeight: 1.1,
          letterSpacing: "1px",
          textTransform: "uppercase",
          filter: "drop-shadow(0px 7px 0px #000000)",
        }}
      >
        {active.words.map((item, idx) => {
          const isCurrent = now >= item.s - 0.02 && now <= item.e + 0.06;
          return (
            <span
              key={`${item.s}-${idx}`}
              style={{
                color: isCurrent ? highlightColor : "#FFFFFF",
                WebkitTextStroke: "6px #000000",
                paintOrder: "stroke fill",
                marginRight: idx < active.words.length - 1 ? 14 : 0,
                display: "inline-block",
              }}
            >
              {item.w}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
