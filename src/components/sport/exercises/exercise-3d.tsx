"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { motionFor } from "@/lib/exercises/motion/library";
import type { ExerciseScene, ViewName } from "@/lib/exercises/motion/scene";

const VIEWS: ViewName[] = ["face", "trois", "profil", "dos", "dessus"];

/**
 * The exercise done by a 3D figure, in a loop, with the working muscles lit up: turn it with a
 * finger, pick a view, pause, slow down. three.js loads only when this is shown.
 */
export function Exercise3D({ exerciseKey, name }: { exerciseKey: string; name: string }) {
  const { t } = useLanguage();
  const f = (key: string, vars?: Record<string, string | number>) => t(`sport.library.figure3d.${key}`, vars);
  const motion = motionFor(exerciseKey);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ExerciseScene | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [view, setView] = useState<ViewName>("trois");
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [spin, setSpin] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !motion) return;
    let cancelled = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("@/lib/exercises/motion/scene").then(({ createExerciseScene }) => {
      if (cancelled) return;
      try {
        sceneRef.current = createExerciseScene(canvas, motion, { reducedMotion, onUserTurn: () => setSpin(false) });
        setState("ready");
        if (reducedMotion) setPlaying(false);
      } catch {
        setState("failed");
      }
    }).catch(() => { if (!cancelled) setState("failed"); });
    return () => { cancelled = true; sceneRef.current?.dispose(); sceneRef.current = null; };
  }, [motion]);

  if (!motion) return null;
  const muscles = motion.muscles.map((id) => f(id));
  const pick = (next: ViewName) => { setView(next); setSpin(false); sceneRef.current?.setSpin(false); sceneRef.current?.setView(next); };
  const button = "min-h-11 rounded-[14px] border border-border bg-surface px-3.5 text-[13.5px] font-bold transition hover:bg-surface-muted aria-pressed:border-accent aria-pressed:text-accent";

  return (
    <section className="space-y-3" data-exercise-3d={exerciseKey}>
      <div className="exercise-3d-stage">
        <canvas ref={canvasRef} role="img" aria-label={f("label", { name, muscles: muscles.join(", ") })} className="block h-full w-full cursor-grab touch-none active:cursor-grabbing" />
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
          <span className="flex flex-wrap gap-1.5">{muscles.map((label) => <span key={label} className="rounded-full bg-[rgba(251,146,60,.2)] px-2.5 py-1 text-xs font-bold text-[#fdba74]">{label}</span>)}</span>
          {state === "ready" && <span className="rounded-full bg-black/40 px-2.5 py-1 text-xs text-white/75">{f("hint")}</span>}
        </div>
        {state !== "ready" && <p className="absolute inset-0 m-0 grid place-items-center p-6 text-center text-sm text-white/75" role="status" data-exercise-3d-state={state}>{state === "loading" ? f("loading") : f("unavailable")}</p>}
        {state === "ready" && <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
          <div role="group" aria-label={f("views")} className="flex gap-1 rounded-2xl border border-white/10 bg-[rgba(12,12,20,.78)] p-1 backdrop-blur">
            {VIEWS.map((name) => <button key={name} type="button" aria-pressed={view === name} onClick={() => pick(name)} className="min-h-10 min-w-[48px] rounded-xl px-2.5 text-[13px] font-bold text-white/70 aria-pressed:bg-[#818cf8] aria-pressed:text-[#0f0f1c]" data-exercise-3d-view={name}>{f(name)}</button>)}
          </div>
        </div>}
      </div>
      {state === "ready" && <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={playing} onClick={() => { const next = !playing; setPlaying(next); sceneRef.current?.setPlaying(next); }} className={button} data-exercise-3d-play>{playing ? f("pause") : f("play")}</button>
        <button type="button" aria-pressed={slow} onClick={() => { const next = !slow; setSlow(next); sceneRef.current?.setSpeed(next ? .4 : 1); }} className={button}>{f("slow")}</button>
        <button type="button" aria-pressed={spin} onClick={() => { const next = !spin; setSpin(next); sceneRef.current?.setSpin(next); }} className={button}>{f("spin")}</button>
      </div>}
    </section>
  );
}
