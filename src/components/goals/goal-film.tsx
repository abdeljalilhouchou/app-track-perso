"use client";

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { saveFile } from "@/lib/budget-export";
import { daysBetween, isStepped, progress, type Goal } from "@/lib/goals";
import { chapterSeconds, chapterSeen, filmOf, shotAt, walkAt, type Shot } from "@/lib/goals-film";
import { isTop } from "@/lib/goals-log";
import type { LogbookPage } from "@/lib/goals-log-data";
import { weatherNow } from "@/lib/goals-sky";
import type { ReliefWorld } from "@/lib/relief/scene";
import { DayDrawing } from "./day-drawing";
import { pageName } from "./goal-logbook";
import { drawPoster } from "./goal-poster";
import { useGoalText } from "./goal-text";

/** Time to read each scene when the film is a series of still pictures (less motion asked for). */
const STILL_MS = 3200;

/**
 * The film of a climb, full screen: the camera follows the climber from camp to camp, with the days, the
 * sentences and the photos of the logbook. Without 3D the same story is told over a drawing.
 */
export function GoalFilm({ goal, pages, world, today, onClose }: { goal: Goal; pages: LogbookPage[]; world: ReliefWorld | null; today: string; onClose: () => void }) {
  const f = useGoalText(), { g } = f, done = progress(goal) >= 1, end = pages.at(-1)!;
  // The film does not change while it plays, even when the page behind is refreshed.
  const [film] = useState(() => { const scenes = filmOf(pages, { share: progress(goal), on: today, weather: weatherNow([goal], today, 12) }); return { scenes, lengths: chapterSeconds(scenes) }; });
  const [at, setAt] = useState(0), [run, setRun] = useState(0), [held, setHeld] = useState(false);
  const [poster, setPoster] = useState<{ url: string; blob: Blob } | null>(null), [failed, setFailed] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null), reelRef = useRef<HTMLCanvasElement>(null), barsRef = useRef<HTMLDivElement>(null), dayRef = useRef<HTMLElement>(null), sumRef = useRef<HTMLElement>(null);
  const clock = useRef({ at: 0, t: 0, cut: true });
  const scene = film.scenes[at], { caption } = scene;

  /** A figure on the way: rounded, so that it can be read while it moves. */
  const amount = (share: number, exact: boolean) => {
    if (isStepped(goal)) return g("percent", { n: f.number(share * 100, 0) });
    const span = goal.to - goal.from, value = goal.from + span * share, step = exact ? .01 : goal.kind === "run" || span < 5 ? .1 : span >= 1000 ? 10 : 1;
    return f.amount(goal, Math.round(value / step) * step);
  };
  /** Moves the film on by `dt` seconds and gives the picture to draw. */
  const step = useEffectEvent((dt: number, still: boolean): Shot => {
    const now = clock.current, { scenes, lengths } = film;
    if (!held && !still) now.t += dt;
    while (now.t >= scenes[now.at].seconds && now.at < scenes.length - 1) { now.t -= scenes[now.at].seconds; now.at++; }
    const playing = scenes[now.at], u = still ? 1 : Math.min(1, now.t / playing.seconds);
    if (now.at !== at) setAt(now.at);
    else if (playing.caption.kind === "walk" && dayRef.current && sumRef.current) {
      const { from, to } = playing.caption, place = walkAt(from, to, u);
      dayRef.current.textContent = f.day(place.on, today); sumRef.current.textContent = amount(place.share, u >= 1);
    }
    chapterSeen(scenes, lengths, now.at, now.t).forEach((seen, i) => { (barsRef.current?.children[i] as HTMLElement | undefined)?.style.setProperty("--w", `${seen * 100}%`); });
    const shot = { ...shotAt(playing, u), cut: now.cut || still };
    now.cut = false;
    return shot;
  });

  useEffect(() => {
    clock.current = { at: 0, t: 0, cut: true };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches, canvas = reelRef.current;
    let frame = 0, last = performance.now(), leave = () => {};
    if (world && canvas) { leave = world.attach("summit", canvas, () => {}); world.direct((dt) => step(dt, still)); }
    else { const loop = (now: number) => { step(Math.min(.5, (now - last) / 1000), still); last = now; frame = requestAnimationFrame(loop); }; frame = requestAnimationFrame(loop); }
    const timer = still ? setInterval(() => { const now = clock.current; now.t = film.scenes[now.at].seconds; world?.still(true); }, STILL_MS) : undefined;
    return () => { clearInterval(timer); cancelAnimationFrame(frame); if (world) { world.direct(null); leave(); } };
  }, [world, run, film]);

  // The page behind does not scroll, and gets the focus back (on a phone, the button touched never had it).
  useEffect(() => {
    const active = document.activeElement, before = active === document.body ? document.querySelector("[data-goal-watch]") : active, overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; boxRef.current?.querySelector<HTMLElement>("[data-film-close]")?.focus();
    return () => { document.body.style.overflow = overflow; if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => () => { if (poster) URL.revokeObjectURL(poster.url); }, [poster]);

  /** Focuses a button that stays, before the one just used goes away. */
  const focusOn = (name: string) => boxRef.current?.querySelector<HTMLElement>(`[${name}]`)?.focus();
  const putAway = () => { focusOn("data-film-share"); setPoster(null); };
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.stopPropagation(); if (poster) putAway(); else onClose(); }
    if (event.key !== "Tab") return;
    const all = [...(boxRef.current?.querySelectorAll<HTMLElement>(poster ? "[data-film-poster] button" : "button") ?? [])], first = all[0], last = all.at(-1);
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) { event.preventDefault(); (event.shiftKey ? last : first)?.focus(); }
  };
  const again = () => { focusOn("data-film-hold"); setAt(0); setHeld(false); setRun(run + 1); };
  const dates = g("film.dates", { from: f.day(goal.startedOn, ""), to: f.day(end.on, "") }), early = daysBetween(end.on, goal.dueOn);
  const makePoster = async () => {
    setFailed(false);
    try {
      const blob = await drawPoster(world, end.weather, { name: goal.name, days: f.climbed(goal, end.on), dates, rtl: document.documentElement.dir === "rtl" });
      setPoster({ blob, url: URL.createObjectURL(blob) });
    } catch { setFailed(true); }
  };

  const photoOf = caption.kind === "page" ? (caption.page as LogbookPage).url : null;
  return createPortal(<div ref={boxRef} className="go-film" role="dialog" aria-modal="true" aria-label={g("film.label")} onKeyDown={keys} data-goal-film={caption.kind}>
    {!world && <DayDrawing weather={scene.to.weather} className="go-film-drawing" />}
    <canvas ref={reelRef} aria-hidden onClick={() => setHeld(!held)} />
    <div className="go-film-bar">
      <div ref={barsRef} className="go-film-seen" aria-hidden>{film.lengths.map((seconds, i) => <i key={i} style={{ flexGrow: seconds }} />)}</div>
      <div>
        <button type="button" onClick={() => setHeld(!held)} aria-label={g(held ? "film.play" : "film.pause")} data-film-hold><Icon name={held ? "play" : "pause"} size={22} /></button>
        <button type="button" onClick={onClose} aria-label={g("film.close")} data-film-close><Icon name="x" size={22} /></button>
      </div>
    </div>
    <div key={`${run}-${at}`} className="go-film-cap" aria-live={caption.kind === "walk" ? "off" : "polite"}>
      {caption.kind === "title" && <><small>{f.day(goal.startedOn, "")}</small><b><bdi>{goal.name}</bdi></b>{goal.why && <p><bdi>{goal.why}</bdi></p>}</>}
      {caption.kind === "walk" && <><small ref={dayRef} className="is-walk" /><b ref={sumRef} className="is-walk" /></>}
      {caption.kind === "page" && <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoOf && <img src={photoOf} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
        <small>{f.day(caption.page.on, "")}</small><b><bdi>{isTop(caption.page) ? g("film.top") : pageName(f, goal, caption.page as LogbookPage)}</bdi></b>{caption.page.note && <p><bdi>{caption.page.note}</bdi></p>}
      </>}
      {caption.kind === "end" && <>
        {done ? <><small>{dates}</small><b>{f.climbed(goal, end.on)}</b>{early > 0 && <p>{f.count("film.early", early)}</p>}</>
          : <><small>{f.day(today, "")}</small><b>{g("film.next")}</b><p>{g("film.left", { share: f.number(100 - Math.floor(progress(goal) * 100), 0) })}</p></>}
        <div className="go-film-go">
          {done ? <button type="button" onClick={() => void makePoster()} data-film-share><Icon name="export" size={20} />{g("film.share")}</button> : <button type="button" onClick={onClose} data-film-go>{g("film.go")}</button>}
          <button type="button" onClick={again} data-film-again><Icon name="repeat" size={20} />{g("film.again")}</button>
        </div>
        {failed && <p role="alert">{g("film.posterError")}</p>}
      </>}
    </div>
    {poster && <div className="go-film-poster" data-film-poster>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={poster.url} alt={g("film.poster")} />
      <button type="button" autoFocus onClick={() => void saveFile(poster.blob, "track-perso-sommet.jpg")} data-film-save><Icon name="export" size={20} />{g("film.save")}</button>
      <button type="button" onClick={putAway}>{g("film.back")}</button>
    </div>}
  </div>, document.body);
}
