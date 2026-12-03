"use client";

import { useEffect, useRef, useState } from "react";
import { HOLO_MOODS } from "@/lib/holo-face";
import { START_COLOR } from "@/lib/mood-particles/geometry";
import type { MoodParticles } from "@/lib/mood-particles/scene";
import { HoloFace } from "./holo-face";

export const particleColor = (score: number) => (score ? HOLO_MOODS[score]?.color ?? START_COLOR : START_COLOR);

/**
 * The mood face made of glowing particles over an aurora sky (three.js, loaded only here).
 * Choosing a mood scatters the features and rebuilds them into the new expression. Without
 * WebGL the line-drawn holographic face is shown instead.
 */
export function ParticleMood({ score, label, compact = false }: { score: number; label: string; compact?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MoodParticles | null>(null);
  const scoreRef = useRef(score);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    scoreRef.current = score;
    sceneRef.current?.setMood(score, particleColor(score));
  }, [score]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("@/lib/mood-particles/scene").then(({ createMoodParticles }) => {
      if (cancelled) return;
      try {
        sceneRef.current = createMoodParticles(canvas, { score: scoreRef.current, color: particleColor(scoreRef.current), compact, reducedMotion });
        canvas.dataset.moodParticles = "ready";
      } catch {
        setFailed(true);
      }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; sceneRef.current?.dispose(); sceneRef.current = null; };
  }, [compact]);

  if (failed) return <HoloFace score={score} compact={compact} label={label} />;
  return <canvas ref={canvasRef} role="img" aria-label={label} className={compact ? "block h-full w-full" : "block aspect-[4/5] max-h-[520px] w-full cursor-grab touch-pan-y active:cursor-grabbing"} data-mood-particles="loading" />;
}
