/**
 * The film of a climb: its scenes from the pages of the logbook, and where the camera is at each moment.
 * Pure; played by src/components/goals/goal-film.tsx and drawn by src/lib/relief/scene.ts.
 */
import { isTop, type LogPage } from "@/lib/goals-log";
import type { Weather } from "@/lib/goals-sky";

/**
 * One picture of the climb. `share`: where the climber is; `close`: 1 beside them, 0 the whole summit;
 * `yaw` and `rise` turn and raise the camera; `zoom`: under 1 is nearer; `flag`: how far it is unfurled.
 */
export type Shot = { share: number; close: number; yaw: number; rise: number; zoom: number; flag: number; weather: Weather; /** No slide from the picture before. */ cut?: boolean };
type Place = { share: number; on: string };
export type Caption = { kind: "title" } | { kind: "walk"; from: Place; to: Place } | { kind: "page"; page: LogPage } | { kind: "end" };
export type FilmScene = { seconds: number; from: Shot; to: Shot; caption: Caption; chapter: number };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const soft = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** Beside the tent of a camp rather than on it. */
const BESIDE = .024;
/** A long climb goes faster from camp to camp, so that the film stays about a minute. */
const LONGEST = 48;

/** The picture of a page in the logbook. */
export function shotOf(page: LogPage): Shot {
  const { share, weather } = page;
  if (isTop(page)) return { share: 1, close: 1, yaw: -.1, rise: .1, zoom: 1.12, flag: 1, weather };
  if (page.key === "start") return { share, close: 0, yaw: -.35, rise: .2, zoom: 1, flag: 1, weather };
  return { share: Math.min(1, share + BESIDE), close: 1, yaw: share > .6 ? -.3 : .3, rise: .16, zoom: 1.12, flag: 1, weather };
}
/** The picture of the poster: the summit at the end of the day. */
export const posterShot = (weather: Weather): Shot => ({ share: 1, close: .32, yaw: -.12, rise: .1, zoom: 1, flag: 1, weather: { ...weather, hour: 18.5 } });

/** The whole film; `now`: where the person stands today, for a climb that is not over. */
export function filmOf(pages: LogPage[], now: Place & { weather: Weather }): FilmScene[] {
  const [start, ...rest] = pages, scenes: FilmScene[] = [], speed = Math.min(1, LONGEST / Math.max(1, rest.length * 7.4));
  let from: Shot = { share: start.share, close: 0, yaw: -.55, rise: .24, zoom: 1, flag: 0, weather: { ...start.weather, hour: 6.1 } };
  // The hours only go forward, through the nights.
  const add = (seconds: number, to: Partial<Shot>, caption: Caption, chapter: number) => {
    const weather = { ...(to.weather ?? from.weather) };
    while (weather.hour < from.weather.hour - .01) weather.hour += 24;
    const end = { ...from, ...to, weather }; scenes.push({ seconds, from, to: end, caption, chapter }); from = end;
  };
  add(4, { yaw: -.12, weather: start.weather }, { kind: "title" }, 0);
  rest.forEach((page, i) => {
    const top = isTop(page), side = i % 2 ? -.45 : .4, chapter = i + 1, walk: Caption = { kind: "walk", from: pages[i], to: page };
    if (top) {
      add(5, { share: 1, close: 1, yaw: side, rise: .1, zoom: 1, weather: page.weather }, walk, chapter);
      add(5.4, { yaw: -.55, zoom: .92, rise: .06, flag: 1 }, { kind: "page", page }, chapter);
      add(4, { close: 0, yaw: 0, weather: { ...page.weather, hour: 8.6 } }, { kind: "end" }, chapter);
    } else {
      add(3.8 * speed, { share: Math.min(1, page.share + BESIDE), close: 1, yaw: side, rise: .2, zoom: 1, weather: page.weather }, walk, chapter);
      add(page.note || page.photo ? 3.6 * Math.max(speed, .8) : 3 * speed, { yaw: side * .3, zoom: .82, rise: .13 }, { kind: "page", page }, chapter);
    }
  });
  if (!pages.some(isTop)) {
    const last = pages[pages.length - 1], chapter = pages.length;
    add(3.2, { share: Math.max(from.share, now.share), close: 1, yaw: .2, zoom: 1, rise: .2, flag: 1, weather: { ...now.weather, hour: 7.5, aurora: 0 } }, { kind: "walk", from: last, to: { share: now.share, on: now.on } }, chapter);
    add(4, { close: 0, yaw: 0 }, { kind: "end" }, chapter);
  }
  return scenes;
}

/** How far along a walk is, a little steadier than the camera. */
const walked = (u: number) => mix(u, soft(u), .35);

/** The picture of a scene, `u` from 0 at its beginning to 1 at its end. */
export function shotAt({ from, to, caption }: FilmScene, u: number): Shot {
  const t = soft(u), walk = caption.kind === "walk", w = soft(u * 1.15), a = from.weather, b = to.weather;
  return {
    share: mix(from.share, to.share, walk ? walked(u) : t), close: mix(from.close, to.close, soft(u * (walk ? 1.5 : 1))),
    yaw: mix(from.yaw, to.yaw, t), rise: mix(from.rise, to.rise, t), zoom: mix(from.zoom, to.zoom, t), flag: mix(from.flag, to.flag, soft((u - .05) * 3)),
    weather: { hour: mix(a.hour, b.hour, w) % 24, cover: mix(a.cover, b.cover, w), snow: mix(a.snow, b.snow, w), autumn: mix(a.autumn, b.autumn, w), aurora: mix(a.aurora, b.aurora, w) },
  };
}

/** What is written during a walk: the day and the share reached, both moving. */
export function walkAt(from: Place, to: Place, u: number): Place {
  const t = walked(Math.min(1, Math.max(0, u))), a = Date.parse(`${from.on}T12:00:00Z`), b = Date.parse(`${to.on}T12:00:00Z`);
  return { share: mix(from.share, to.share, t), on: new Date(mix(a, b, t)).toISOString().slice(0, 10) };
}

/** How long each chapter lasts, and how much of each is seen: the bars at the top of the film. */
export const chapterSeconds = (scenes: FilmScene[]): number[] => scenes.reduce<number[]>((all, scene) => { all[scene.chapter] = (all[scene.chapter] ?? 0) + scene.seconds; return all; }, []);
export function chapterSeen(scenes: FilmScene[], lengths: number[], at: number, t: number): number[] {
  const seen = lengths.map(() => 0);
  scenes.forEach((scene, i) => { if (i < at) seen[scene.chapter] += scene.seconds; else if (i === at) seen[scene.chapter] += Math.min(t, scene.seconds); });
  return seen.map((value, i) => Math.min(1, value / lengths[i]));
}
