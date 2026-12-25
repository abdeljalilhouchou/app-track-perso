"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Icon } from "@/components/ui/icon";
import { demonstrationFor, demonstrationPicture, duration, mainMuscles, rhythmAt, type Demonstration, type MuscleId } from "@/lib/exercises/motion/catalog";
import type { ExerciseScene, ViewName } from "@/lib/exercises/motion/scene";

const VIEWS: ViewName[] = ["trois", "face", "profil", "dos", "dessus"];
const SLOW = .35, STEPS = 1000;
/** Muscles from this effort on lead the movement; the others help. */
const LEADS = .85;

/**
 * The exercise done in a loop by the anatomical body, its muscles tightening as they work: turn it
 * with a finger, pick a view, move through the repetition, slow down, isolate a muscle. The 3D is
 * loaded only here; its picture stands in before, and on devices without 3D.
 */
export function Exercise3D({ exerciseKey, name }: { exerciseKey: string; name: string }) {
  const demo = demonstrationFor(exerciseKey);
  return demo ? <Player key={exerciseKey} exerciseKey={exerciseKey} name={name} demo={demo} /> : null;
}

type Options = { slow: boolean; spin: boolean; near: boolean; path: boolean; names: boolean };
const phaseAt = ({ rhythm }: Demonstration, time: number) => rhythm.phases.findLastIndex(([, , from]) => time >= from);

function Player({ exerciseKey, name, demo }: { exerciseKey: string; name: string; demo: Demonstration }) {
  const { t } = useLanguage();
  const f = (key: string, vars?: Record<string, string | number>) => t(`sport.library.figure3d.${key}`, vars);
  const muscles = useMemo(() => mainMuscles(demo), [demo]), length = duration(demo.rhythm);
  const canvasRef = useRef<HTMLCanvasElement>(null), sliderRef = useRef<HTMLInputElement>(null), barRef = useRef<HTMLSpanElement>(null), namesRef = useRef<SVGSVGElement>(null);
  const sceneRef = useRef<ExerciseScene | null>(null);
  // What the loop reads at each image, out of React's way.
  const clock = useRef({ time: 0, phase: 0, playing: true, speed: 1, names: true, focus: null as MuscleId | null });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [view, setView] = useState<ViewName>("trois");
  const [focus, setFocus] = useState<MuscleId | null>(null);
  const [hasPath, setHasPath] = useState(true);
  const [options, setOptions] = useState<Options>({ slow: false, spin: false, near: false, path: false, names: true });

  function showTime() {
    const now = clock.current, [place, effort] = rhythmAt(demo.rhythm, now.time), slider = sliderRef.current;
    sceneRef.current?.draw(place, effort);
    if (slider) { slider.value = String(Math.round((now.time / length) * STEPS)); slider.style.setProperty("--done", `${(now.time / length) * 100}%`); }
    const next = phaseAt(demo, now.time);
    if (next !== now.phase) { now.phase = next; setPhase(next); }
  }
  const play = (on: boolean) => { clock.current.playing = on; setPlaying(on); };

  // The scene lives as long as its canvas: a new attempt gets a new canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false, scene: ExerciseScene | null = null;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fail = () => { if (!cancelled) setState("failed"); };
    (async () => {
      const { createExerciseScene, loadBody } = await import("@/lib/exercises/motion/scene");
      const body = await loadBody((share) => barRef.current?.style.setProperty("--done", `${share * 100}%`));
      if (cancelled) return;
      scene = createExerciseScene(canvas, body, {
        reduced, onLost: fail, onTurn: () => setOptions((o) => (o.spin ? { ...o, spin: false } : o)),
        onFrame(seconds) { const now = clock.current; if (now.playing) { now.time = (now.time + seconds * now.speed) % length; showTime(); } },
        onDraw() { if (namesRef.current && scene) placeNames(namesRef.current, scene, clock.current.names, clock.current.focus); },
      });
      sceneRef.current = scene;
      if (reduced) { play(false); clock.current.time = demo.rhythm.phases[1]?.[2] ?? 0; } // the far end of the movement, still
      scene.show(exerciseKey); showTime(); setHasPath(scene.hasPath()); setState("ready");
    })().catch(fail);
    return () => { cancelled = true; scene?.dispose(); if (sceneRef.current === scene) sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showTime only reads refs and the exercise, fixed for this player
  }, [attempt, demo, exerciseKey, length]);

  function retry() {
    Object.assign(clock.current, { names: true, focus: null, speed: 1 });
    setState("loading"); setFocus(null); setView("trois"); setOptions({ slow: false, spin: false, near: false, path: false, names: true }); play(true); setAttempt((n) => n + 1);
  }
  function pick(next: ViewName) { setView(next); setOptions((o) => ({ ...o, spin: false })); sceneRef.current?.spin(false); sceneRef.current?.look(next); }
  function toggle(option: keyof Options) {
    const on = !options[option], scene = sceneRef.current;
    setOptions({ ...options, [option]: on });
    if (option === "slow") clock.current.speed = on ? SLOW : 1;
    if (option === "spin") scene?.spin(on);
    if (option === "near") scene?.near(on);
    if (option === "path") scene?.path(on);
    if (option === "names") { clock.current.names = on; scene?.focus(focus); }
  }
  function isolate(id: MuscleId) { const next = focus === id ? null : id; setFocus(next); clock.current.focus = next; sceneRef.current?.focus(next); }
  function seek(value: number) { play(false); clock.current.time = Math.min(length - .001, (value / STEPS) * length); showTime(); }

  const [cue, breath] = demo.rhythm.phases[phase], ready = state === "ready", controls = state !== "failed"; // in place from the start, so the page does not move
  const label = f("label", { name, muscles: muscles.map(([id]) => f(id)).join(", ") });
  const shown = (["slow", "spin", "near", "path", "names"] as const).filter((option) => option !== "path" || hasPath);

  return (
    <section className="exercise-3d" data-exercise-3d={exerciseKey} aria-label={f("title")}>
      <div className="exercise-3d-stage" data-ready={ready || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- small picture made for this place */}
        <img src={demonstrationPicture(exerciseKey)} alt={label} width={640} height={480} className="exercise-3d-poster" />
        <canvas key={attempt} ref={canvasRef} role="img" aria-hidden={!ready} aria-label={label} />
        {ready && <>
          <svg ref={namesRef} className="exercise-3d-names" aria-hidden="true">{muscles.map(([id]) => <g key={id} data-muscle={id}><circle r="3" /><line /><text>{f(id)}</text></g>)}</svg>
          <p className="exercise-3d-cue" aria-hidden="true"><strong>{f(`cues.${cue}`)}</strong><span>{f(`breaths.${breath}`)}</span></p>
          <div className="exercise-3d-views"><div role="group" aria-label={f("views")}>{VIEWS.map((id) => <button key={id} type="button" aria-pressed={view === id} onClick={() => pick(id)} data-exercise-3d-view={id}>{f(id)}</button>)}</div></div>
        </>}
        {!ready && <div className="exercise-3d-wait" role="status" data-exercise-3d-state={state}>
          <span>{f(state === "loading" ? "loading" : "unavailable")}</span>
          {state === "loading" ? <span ref={barRef} className="exercise-3d-progress" /> : <button type="button" onClick={retry}>{f("retry")}</button>}
        </div>}
      </div>
      {controls && <>
        <div className="exercise-3d-player">
          <button type="button" className="exercise-3d-play" disabled={!ready} aria-label={f(playing ? "pause" : "play")} onClick={() => play(!playing)} data-exercise-3d-play={playing ? "playing" : "paused"}><Icon name={playing ? "pause-fill" : "play-fill"} size={24} /></button>
          <div className="exercise-3d-time">
            <input ref={sliderRef} type="range" disabled={!ready} min={0} max={STEPS} defaultValue={0} aria-label={f("moment")} aria-valuetext={f(`cues.${cue}`)} onChange={(event) => seek(Number(event.target.value))} data-exercise-3d-time />
            <div aria-hidden="true">{demo.rhythm.phases.map(([id, , from], i) => <span key={i} data-on={i === phase || undefined} style={{ flexGrow: (demo.rhythm.phases[i + 1]?.[2] ?? length) - from }}>{f(`cues.${id}`)}</span>)}</div>
          </div>
        </div>
        <div className="exercise-3d-options" role="group" aria-label={f("options")}>{shown.map((option) => <button key={option} type="button" disabled={!ready} aria-pressed={options[option]} onClick={() => toggle(option)} data-exercise-3d-option={option}>{f(option)}</button>)}</div>
      </>}
      <div className="exercise-3d-muscles">
        <h3>{f("working")}</h3>
        <ul>{muscles.map(([id, work]) => <li key={id} data-lead={work >= LEADS || undefined}>
          {controls ? <button type="button" disabled={!ready} aria-pressed={focus === id} onClick={() => isolate(id)} data-exercise-3d-muscle={id}><b>{f(id)}</b><span>{f(work >= LEADS ? "lead" : "help")}</span></button> : <p><b>{f(id)}</b><span>{f(work >= LEADS ? "lead" : "help")}</span></p>}
        </li>)}</ul>
        {controls && <p>{f("isolate")} {f("hint")}</p>}
      </div>
      <p className="exercise-3d-credit">{f("credit")} <a href="https://github.com/Z-Anatomy/Models-of-human-anatomy" target="_blank" rel="noopener noreferrer">Z-Anatomy</a>, BodyParts3D, <a href="https://github.com/slfresh/fitmitwith-anatomy-atlas" target="_blank" rel="noopener noreferrer">Fit Mit With</a>. {f("adapted")} <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="license noopener noreferrer">CC BY-SA 4.0</a></p>
    </section>
  );
}

/** Each name beside its muscle, on the outside of the body, never one over the other. */
function placeNames(svg: SVGSVGElement, scene: ExerciseScene, on: boolean, focus: MuscleId | null) {
  const width = svg.clientWidth, sides: Record<string, { group: SVGGElement; x: number; y: number }[]> = { "-1": [], "1": [] };
  for (const group of svg.children as unknown as Iterable<SVGGElement>) {
    const id = group.dataset.muscle as MuscleId, place = on && (!focus || focus === id) ? scene.anchor(id) : null;
    group.style.display = place ? "" : "none";
    if (place) sides[place.side].push({ group, x: place.x, y: place.y });
  }
  for (const side of [-1, 1] as const) {
    let free = 92; // under the cue
    for (const { group, x, y } of sides[side].sort((a, b) => a.y - b.y)) {
      const [dot, line, text] = group.children as unknown as [SVGCircleElement, SVGLineElement, SVGTextElement];
      text.dataset.width ??= String(text.getComputedTextLength());
      const room = Number(text.dataset.width) + 14, away = Math.max(48, width * .13), ty = Math.max(free, y - 34), tx = side < 0 ? Math.max(room, x - away) : Math.min(width - room, x + away);
      free = ty + 24;
      const put = (node: SVGElement, values: Record<string, number>) => { for (const [key, value] of Object.entries(values)) node.setAttribute(key, value.toFixed(1)); };
      put(dot, { cx: x, cy: y }); put(line, { x1: x, y1: y, x2: tx - side * 6, y2: ty - 4 }); put(text, { x: tx, y: ty }); text.setAttribute("text-anchor", side < 0 ? "end" : "start");
    }
  }
}
