"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { Goal } from "@/lib/goals";
import { progress } from "@/lib/goals";
import { weatherNow } from "@/lib/goals-sky";
import type { ReliefWorld, ViewKind } from "@/lib/relief/scene";
import { climbOf, COLOR_OF, useGoalText } from "./goal-text";
import { RangeDrawing, SummitDrawing } from "./mountain-drawing";
import { useHour } from "./use-hour";

const TURNED = "track-perso:goals-turned";
const noStore = () => () => {};
/** Whether the person already turned the mountains once: the hint is not shown again. */
const useTurned = () => useSyncExternalStore(noStore, () => { try { return localStorage.getItem(TURNED) === "1"; } catch { return true; } }, () => true);

/** A colour of the app as the browser computes it, for the 3D. */
function computed(color: string) {
  const probe = document.createElement("i"); probe.style.color = color; document.body.append(probe);
  const value = getComputedStyle(probe).color; probe.remove();
  return value;
}

type Label = { id: string; at: "top" | number; text: string };

/**
 * The mountains of the goals: the whole range with a mark on each summit, or one summit with its path
 * and its next camp, under the sky of the moment: the real hour, the pace and the season. Drawn at once as a picture; the 3D takes its place when it is ready, and on
 * devices without it the picture stays.
 */
export function Mountains({ view, goals, chosen, today, label, labels = [], onWorld, children }: {
  view: ViewKind; goals: Goal[]; chosen: string | null; today: string; label: string;
  /** Names placed on the picture: above the summit, or at a share of the path. */
  labels?: Label[];
  /** Hands the 3D to the page (logbook, film) when it is ready, null when the device took it back. */
  onWorld?: (world: ReliefWorld | null) => void; children: ReactNode;
}) {
  const f = useGoalText();
  const canvasRef = useRef<HTMLCanvasElement>(null), overRef = useRef<HTMLDivElement>(null), wordsRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<ReliefWorld | null>(null);
  const drag = useRef<{ x: number; moved: number; width: number } | null>(null);
  const [ready, setReady] = useState(false), [touched, setTouched] = useState(false);
  const turned = useTurned(), hour = useHour();

  const feed = useEffectEvent((world: ReliefWorld) => {
    const climbs = goals.map((goal) => climbOf(goal, today));
    world.show(climbs.map((climb) => ({ ...climb, color: computed(climb.color) })), chosen);
  });
  /** The sky over the goal on screen, or over the whole range. */
  const air = useEffectEvent((world: ReliefWorld, now: boolean) => world.weather(weatherNow(view === "summit" ? goals.filter((goal) => goal.id === chosen) : goals, today, hour ?? 12), now));
  const hand = useEffectEvent((world: ReliefWorld | null) => onWorld?.(world));
  /** Puts each name back over its place, after every picture. */
  const placeLabels = useEffectEvent((width: number, height: number) => {
    const world = worldRef.current, over = overRef.current;
    if (!world || !over) return;
    if (view === "range") {
      for (const pin of over.querySelectorAll<HTMLElement>("[data-pin]")) {
        const p = world.point("range", pin.dataset.pin!, "top", width, height);
        if (p) pin.style.transform = `translate(${Math.min(width - 28, Math.max(28, p.x)).toFixed(1)}px,${p.y.toFixed(1)}px)`;
      }
      return;
    }
    if (!chosen) return;
    const me = world.point("summit", chosen, "me", width, height), words = wordsRef.current?.offsetHeight ?? 0;
    for (const tag of over.querySelectorAll<HTMLElement>("[data-at]")) {
      const end = tag.dataset.at === "top", p = world.point("summit", chosen, end ? "top" : Number(tag.dataset.at), width, height);
      if (!p) continue;
      const room = tag.offsetWidth, x = Math.min(width - room - 10, Math.max(10, end ? p.x + 48 : p.x - room / 2));
      // A long title comes down over the summit: the date then waits just under the words.
      let y = end ? Math.max(p.y - 6, words + 6) : p.y - 44;
      // Never over the point that shows where the person is.
      if (!end && me && Math.abs(me.y - y - 13) < 26 && me.x > x - 14 && me.x < x + room + 14) y = p.y + 18;
      tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false, stop = () => {}, giveBack = () => {};
    const motion = matchMedia("(prefers-reduced-motion: reduce)"), dark = matchMedia("(prefers-color-scheme: dark)");
    const lost = () => { worldRef.current = null; if (!gone) { setReady(false); hand(null); } };
    (async () => {
      const { borrowWorld, releaseWorld } = await import("@/lib/relief/scene");
      if (gone) return;
      const loading = borrowWorld(lost); giveBack = () => releaseWorld(lost);
      const world = await loading;
      if (gone) return;
      worldRef.current = world;
      // The colours of the goals follow the theme; the sky does not.
      const dress = () => feed(world), pace = () => world.still(motion.matches);
      pace(); dress(); air(world, true); hand(world);
      const detach = world.attach(view, canvas, (width, height) => { placeLabels(width, height); setReady(true); });
      const theme = new MutationObserver(dress); theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const seen = new IntersectionObserver(([entry]) => world.seen(view, entry.isIntersecting)); seen.observe(canvas);
      const size = new ResizeObserver(() => { if (motion.matches) world.still(true); }); size.observe(canvas);
      motion.addEventListener("change", pace); dark.addEventListener("change", dress);
      stop = () => { detach(); theme.disconnect(); seen.disconnect(); size.disconnect(); motion.removeEventListener("change", pace); dark.removeEventListener("change", dress); };
    })().catch(() => { worldRef.current = null; });
    return () => { gone = true; stop(); giveBack(); worldRef.current = null; };
  }, [view]);
  useEffect(() => { if (worldRef.current) { feed(worldRef.current); air(worldRef.current, false); } }, [goals, chosen, today, hour]);

  const down = (event: PointerEvent<HTMLDivElement>) => { drag.current = ready ? { x: event.clientX, moved: 0, width: event.currentTarget.clientWidth } : null; };
  const move = (event: PointerEvent) => {
    const from = drag.current;
    if (!from || !event.buttons) return;
    const by = event.clientX - from.x; from.x = event.clientX; from.moved += Math.abs(by);
    worldRef.current?.turn(view, (by / from.width) * 2.4);
    if (from.moved > 12 && !touched) { setTouched(true); try { localStorage.setItem(TURNED, "1"); } catch { /* the hint simply comes back */ } }
  };

  return <div className="go-stage" data-ready={ready || undefined} data-view={view} data-goals-stage onPointerDown={down} onPointerMove={move}
    // A finger that turned the mountains did not mean to open one.
    onClickCapture={(event) => { if ((drag.current?.moved ?? 0) > 12) { event.preventDefault(); event.stopPropagation(); } drag.current = null; }}>
    <canvas ref={canvasRef} className="go-canvas" aria-hidden />
    <div ref={wordsRef} className="go-words">{children}</div>
    {view === "range" ? <RangeDrawing goals={goals} chosen={chosen} label={label} /> : goals[0] && <SummitDrawing goal={goals.find((goal) => goal.id === chosen) ?? goals[0]} labels={labels} label={label} />}
    <div ref={overRef} className="go-over">
      {view === "range" && goals.map((goal) => <Link key={goal.id} href={`/objectifs/${goal.id}`} draggable={false} className="go-pin" data-pin={goal.id} tabIndex={-1} style={{ "--c": COLOR_OF[goal.color] } as CSSProperties} aria-label={f.g("picture", { name: goal.name, share: f.share(goal) })}>
        <span>{f.g("percent", { n: f.share(goal) })}</span><i>{progress(goal) >= 1 ? <Icon name="medal" /> : <Icon name={goal.icon} />}</i>
      </Link>)}
      {view === "summit" && labels.map((item) => <span key={item.id} className="go-tag" data-at={item.at}><bdi>{item.text}</bdi></span>)}
      {ready && !turned && !touched && <span className="go-hint">{f.g("turn")}</span>}
    </div>
  </div>;
}
