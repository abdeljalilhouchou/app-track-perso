/**
 * The logbook of a goal: a page for the start, one per camp reached and one for the summit, each with
 * its day. The day comes from what the goal is linked to (habit, runs, skill), else from the day it was
 * noted. Pure; the pages are read in src/lib/goals-log-data.ts.
 */
import { addDays } from "@/lib/habits-v2";
import { camps, daysBetween, isStepped, paceAt, progress, type Camp, type Goal } from "@/lib/goals";
import { weatherThen, type Weather } from "@/lib/goals-sky";

export const MAX_NOTE = 200;
/** A page as it is stored. `photo`: its place in the bucket. */
export type LogRow = { camp: string; on: string; note: string; photo: string | null };
export type LogPage = { key: string; camp: Camp | null; share: number; on: string; note: string; photo: string | null; weather: Weather };
/** The day each camp was reached, by camp, when the app can tell. */
export type CampDates = Record<string, string>;

const NEAR = 1e-4;
export const isTop = (page: Pick<LogPage, "key">) => page.key === "top";

/** The day each value was first reached, `values` in order; `on` says how high each day went. */
export function firstDays(values: number[], days: { date: string; value: number }[]): CampDates {
  const found: CampDates = {}, sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  for (const value of values) { const day = sorted.find((item) => item.value >= value - NEAR); if (day) found[String(value)] = day.date; }
  return found;
}

export function logbook(goal: Goal, rows: LogRow[], dates: CampDates, today: string): LogPage[] {
  const byKey = new Map(rows.map((row) => [row.camp, row])), share = progress(goal), from = goal.startShare;
  const dated = (camp: Camp) => dates[camp.key] ?? byKey.get(camp.key)?.on;
  let reached = camps(goal).filter((camp) => camp.done && camp.share > from + NEAR);
  // Steps may be ticked in any order: the path follows the days they were.
  if (goal.kind === "steps") reached = [...reached].sort((a, b) => (dated(a) ?? "9999").localeCompare(dated(b) ?? "9999")).map((camp, i) => ({ ...camp, share: (i + 1) / goal.steps.length }));
  // Changing the number to reach moves the camps: a page already written keeps its place.
  if (!isStepped(goal)) for (const row of rows) {
    const value = Number(row.camp), at = (value - goal.from) / (goal.to - goal.from);
    if ((row.note || row.photo) && Number.isFinite(value) && at > from + NEAR && at < Math.min(share + NEAR, 1 - NEAR) && !reached.some((camp) => camp.key === row.camp)) reached.push({ key: row.camp, value, text: null, share: at, done: true });
  }
  reached.sort((a, b) => a.share - b.share);

  const end = goal.reachedOn ?? today, whole = Math.max(0, daysBetween(goal.startedOn, end));
  const pageOf = (key: string, camp: Camp | null, at: number, on: string, i: number): LogPage => ({
    key, camp, share: at, on, note: byKey.get(key)?.note ?? "", photo: byKey.get(key)?.photo ?? null,
    weather: weatherThen(on, key === "start" || key === "top" ? key : i, paceAt(goal, at, on).key),
  });
  const pages = [pageOf("start", null, from, goal.startedOn, 0)];
  reached.forEach((camp, i) => {
    const top = share >= 1 && i === reached.length - 1, key = top ? "top" : camp.key;
    // A souvenir older than the logbook: its camps are spread over the climb.
    const guess = goal.status === "reached" ? (top ? end : addDays(goal.startedOn, Math.round((whole * (camp.share - from)) / (1 - from)))) : today;
    const on = dates[camp.key] ?? byKey.get(key)?.on ?? guess, last = pages[pages.length - 1].on;
    pages.push(pageOf(key, camp, top ? 1 : camp.share, on < last ? last : on > end ? end : on, i));
  });
  return pages;
}

/** What to store so that the days are kept: the pages without theirs yet, and the empty ones of camps no longer reached. */
export function logChanges(goal: Goal, rows: LogRow[], pages: LogPage[]): { save: { camp: string; on: string }[]; drop: string[] } {
  if (goal.status === "reached" || goal.broken) return { save: [], drop: [] };
  const byKey = new Map(rows.map((row) => [row.camp, row])), keys = new Set(pages.map((page) => page.key));
  return {
    save: pages.filter((page) => page.key !== "start" && byKey.get(page.key)?.on !== page.on).map((page) => ({ camp: page.key, on: page.on })),
    drop: rows.filter((row) => !keys.has(row.camp) && !row.note && !row.photo).map((row) => row.camp),
  };
}

/** The sentence of a page as it is kept: on one line, short. Null when it is not a text. */
export function readNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim().replace(/\s+/g, " ");
  return clean.length <= MAX_NOTE ? clean : null;
}
/** Whether a photo is where this goal's photos go: the person's folder, then the goal's. */
export const isPhotoOf = (path: unknown, userId: string, goalId: string): path is string => typeof path === "string" && path.startsWith(`${userId}/${goalId}/`) && /^[\w-]{1,60}\.jpg$/.test(path.slice(userId.length + goalId.length + 2));
