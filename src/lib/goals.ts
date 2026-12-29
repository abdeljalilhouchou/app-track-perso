/**
 * Goals: each one is a mountain, its steps are camps. Where a goal stands, its pace against the
 * calendar, what is left to do and the checks on what is sent. Pure, so the pages, the home line,
 * the weekly review and the tests agree. The linked figures are read in src/lib/goals-data.ts.
 */
import { addDays } from "@/lib/habits-v2";
import type { IconName } from "@/lib/icon-names";

export const MAX_GOALS = 5;
export const MAX_WEEK_CAMPS = 3;
export const MAX_STEPS = 12;
export const GOAL_KINDS = ["habit", "savings", "run", "skill", "count", "steps"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
export const GOAL_COLORS = ["amber", "green", "rose", "blue", "violet"] as const;
export type GoalColor = (typeof GOAL_COLORS)[number];
export const GOAL_ICONS = [
  "mountains", "graduation-cap", "book-open-text", "briefcase", "globe-hemisphere-west",
  "person-simple-run", "barbell", "flower-lotus", "heart", "hand-coins",
  "house-line", "car", "books", "guitar", "star",
] as const satisfies readonly IconName[];
export type GoalIcon = (typeof GOAL_ICONS)[number];
export type GoalStatus = "active" | "paused" | "reached";

export type GoalStep = { id: string; text: string; done: boolean };
export type Goal = {
  id: string; name: string; icon: GoalIcon; color: GoalColor; why: string; kind: GoalKind; status: GoalStatus; peak: number;
  startedOn: string; dueOn: string; reachedOn: string | null;
  /** The linked habit, savings goal or skill; `broken` once it was deleted. */
  sourceId: string | null; sourceName: string | null; broken: boolean;
  /** A linked habit ticked with one tap, and whether today is done. */
  tap: boolean; doneToday: boolean;
  from: number; to: number; value: number; startShare: number;
  unit: string; currency: string | null;
  steps: GoalStep[];
  weekOn: string | null; weekShare: number | null;
};
export type Camp = { key: string; value: number | null; text: string | null; share: number; done: boolean };

/** The mountains in the order they are given out: the middle of the range first. */
const PEAK_ORDER = [1, 2, 3, 0, 4];
export const freePeak = (taken: readonly number[]): number | null => PEAK_ORDER.find((peak) => !taken.includes(peak)) ?? null;
export const freeColor = (taken: readonly string[]): GoalColor => GOAL_COLORS.find((color) => !taken.includes(color)) ?? "amber";

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const round2 = (value: number) => Math.round(value * 100) / 100;
const NEAR = 1e-4;

/** Goals followed step by step rather than by a number. */
export const isStepped = (goal: Pick<Goal, "kind">) => goal.kind === "steps" || goal.kind === "skill";

/** The share of the path done, from 0 to 1. A goal kept as a souvenir is at its summit for good. */
export function progress(goal: Goal): number {
  if (goal.status === "reached") return 1;
  if (isStepped(goal)) return goal.steps.length ? goal.steps.filter((step) => step.done).length / goal.steps.length : 0;
  return goal.to > goal.from ? clamp((goal.value - goal.from) / (goal.to - goal.from)) : 0;
}

const ROUND = [.5, 1, 5, 10, 50, 100, 500, 1000, 5000, 10_000, 50_000];
/** Four camps on the way to a number, on round values; a short climb has one camp per unit. */
export function campValues(from: number, to: number, halves = false): number[] {
  const span = to - from;
  if (span <= 0) return [to];
  if (!halves && span < 4 && Number.isInteger(from) && Number.isInteger(to)) return Array.from({ length: span }, (_, i) => from + i + 1);
  const step = Math.max(halves || span < 4 ? .5 : 1, ...ROUND.filter((value) => value <= span / 100));
  const values = [.25, .5, .75].map((share) => Math.round((from + span * share) / step) * step).filter((value) => value > from && value < to);
  return [...new Set([...values, to])];
}

export function camps(goal: Goal): Camp[] {
  if (isStepped(goal)) {
    // The path only knows how many steps are done: the camps follow that order.
    const done = goal.steps.filter((step) => step.done).length, reached = goal.status === "reached";
    return [...goal.steps.filter((step) => step.done), ...goal.steps.filter((step) => !step.done)]
      .map((step, i) => ({ key: step.id, value: null, text: step.text, share: (i + 1) / goal.steps.length, done: reached || i < done }));
  }
  const share = progress(goal);
  return campValues(goal.from, goal.to, goal.kind === "run").map((value) => {
    const at = clamp((value - goal.from) / (goal.to - goal.from));
    return { key: String(value), value, text: null, share: at, done: share >= at - NEAR };
  });
}
export const nextCamp = (goal: Goal): Camp | null => camps(goal).find((camp) => !camp.done) ?? null;

export type Pace = { key: "reached" | "starting" | "ahead" | "late" | "onTime" | "overdue"; days: number };
/** Days before the pace is judged, and days of margin around the calendar. */
const SETTLE = 7, MARGIN = 10;

/** Where the goal stands against its calendar, in days: ahead above zero, late below. */
export const pace = (goal: Goal, today: string): Pace => paceAt(goal, progress(goal), today);
/** The same with a share of its own: how the goal stood the day it reached a camp. */
export function paceAt(goal: Goal, share: number, today: string): Pace {
  if (share >= 1) return { key: "reached", days: 0 };
  const left = daysBetween(today, goal.dueOn);
  if (left < 0) return { key: "overdue", days: left };
  const elapsed = daysBetween(goal.startedOn, today), length = Math.max(1, daysBetween(goal.startedOn, goal.dueOn));
  if (elapsed < SETTLE) return { key: "starting", days: 0 };
  const climbed = goal.startShare < 1 ? Math.max(0, share - goal.startShare) / (1 - goal.startShare) : 1;
  const days = Math.round(climbed * length - elapsed);
  return { key: days > MARGIN ? "ahead" : days < -MARGIN ? "late" : "onTime", days };
}
export const isLate = (pace: Pace) => pace.key === "late" || pace.key === "overdue";

export type Advice =
  | { key: "eta"; date: string }
  | { key: "overdue" }
  | { key: "steps" | "run" | "tooMany"; n: number; days: number }
  | { key: "perWeek" | "perMonth" | "everyDays"; n: number }
  | { key: "everyDay" };

/** What is left, said as a pace one can keep. */
export function effort(kind: GoalKind, left: number, days: number): Advice {
  if (days <= 0) return { key: "overdue" };
  if (kind === "steps" || kind === "skill") return { key: "steps", n: left, days };
  if (kind === "run") return { key: "run", n: round2(left), days };
  if (kind === "savings") return days >= 45 ? { key: "perMonth", n: Math.ceil(left / (days / 30.44)) } : { key: "perWeek", n: Math.ceil(left / Math.max(1, days / 7)) };
  if (kind === "habit" && left > days) return { key: "tooMany", n: left, days };
  const perWeek = left / Math.max(1, days / 7);
  if (kind === "habit" && perWeek > 6) return { key: "everyDay" };
  return perWeek > 1 ? { key: "perWeek", n: Math.ceil(perWeek) } : { key: "everyDays", n: Math.floor(days / left) };
}

export function advice(goal: Goal, today: string): Advice {
  const now = pace(goal, today), share = progress(goal), days = daysBetween(today, goal.dueOn);
  const left = isStepped(goal) ? goal.steps.filter((step) => !step.done).length : Math.max(0, goal.to - Math.max(goal.value, goal.from));
  const climbed = share - goal.startShare, elapsed = daysBetween(goal.startedOn, today);
  if ((now.key === "ahead" || now.key === "onTime") && climbed > 0 && !isStepped(goal)) return { key: "eta", date: addDays(today, Math.ceil(((1 - share) / climbed) * elapsed)) };
  return effort(goal.kind, left, days);
}

/** The goal the home page shows: one just reached, else the one furthest behind. */
export function mostPressing(goals: Goal[], today: string): Goal | null {
  const rank = (goal: Goal) => { const now = pace(goal, today); return now.key === "reached" ? -Infinity : now.key === "overdue" ? -1e6 + now.days : now.days; };
  return goals.filter((goal) => goal.status === "active" && !goal.broken).sort((a, b) => rank(a) - rank(b) || a.dueOn.localeCompare(b.dueOn))[0] ?? null;
}

/** The camp chosen for the week starting on `monday`, and whether it was reached. */
export function weekCamp(goal: Goal, monday: string): Camp | null {
  if (goal.weekOn !== monday || goal.weekShare === null) return null;
  const all = camps(goal), share = goal.weekShare;
  return all.find((camp) => camp.share >= share - NEAR) ?? all.at(-1) ?? null;
}

/** The dates proposed for a new goal: 3 months, 6 months, and an end of year far enough to climb. */
export function deadlines(today: string): { key: "three" | "six" | "year"; date: string; year: number }[] {
  const inMonths = (count: number) => {
    const [year, month, day] = today.split("-").map(Number), first = new Date(Date.UTC(year, month - 1 + count, 1)), last = new Date(Date.UTC(year, month + count, 0)).getUTCDate();
    return `${first.toISOString().slice(0, 8)}${String(Math.min(day, last)).padStart(2, "0")}`;
  };
  const year = Number(today.slice(0, 4)), end = daysBetween(today, `${year}-12-31`) >= 60 ? year : year + 1;
  return [{ key: "three", date: inMonths(3), year }, { key: "six", date: inMonths(6), year }, { key: "year", date: `${end}-12-31`, year: end }];
}

/* ---------- Input checks ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isGoalId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
export const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const text = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");

/** "8,5" or "1 200" as a number above zero with two decimals at most, else null. */
export function parseNumber(value: unknown): number | null {
  const clean = typeof value === "number" ? String(value) : typeof value === "string" ? value.replace(/[\s  ]/g, "").replace(",", ".") : "";
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null;
  const number = Number(clean);
  return number > 0 && number <= 1_000_000 ? number : null;
}

export function readSteps(raw: unknown): GoalStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((step, i) => {
    const words = text(step?.text).slice(0, 60);
    return words ? [{ id: typeof step.id === "string" && /^[\w-]{1,40}$/.test(step.id) ? step.id : `s${i}`, text: words, done: step.done === true }] : [];
  }).slice(0, MAX_STEPS);
}

export type GoalInput = { name: string; icon: GoalIcon; kind: GoalKind; why: string; due: string; sourceId: string | null; target: number | null; current: number; unit: string; steps: GoalStep[] };
export type GoalError = "name" | "steps" | "target" | "source" | "due" | "generic";
export const NEEDS_SOURCE: readonly GoalKind[] = ["habit", "savings", "skill"];

/** What the form sent, checked; `keepDue`: the date a goal already has, fine even once it is past. */
export function validateGoal(raw: Record<string, unknown>, today: string, keepDue?: string): { value: GoalInput } | { error: GoalError } {
  const name = text(raw.name), why = text(raw.why), unit = text(raw.unit), kind = raw.kind as GoalKind;
  if (!name || name.length > 60) return { error: "name" };
  if (!GOAL_KINDS.includes(kind) || !GOAL_ICONS.includes(raw.icon as GoalIcon) || why.length > 120 || unit.length > 16) return { error: "generic" };
  const sourced = NEEDS_SOURCE.includes(kind);
  if (sourced && !isGoalId(raw.sourceId)) return { error: "source" };
  const steps = kind === "steps" ? readSteps(raw.steps) : [];
  if (kind === "steps" && (!steps.length || new Set(steps.map((step) => step.id)).size !== steps.length)) return { error: "steps" };
  const counted = kind === "habit" || kind === "run" || kind === "count", target = counted ? parseNumber(raw.target) : null;
  if (counted && (target === null || (kind === "habit" && (!Number.isInteger(target) || target > 3650)) || (kind === "run" && target > 1000))) return { error: "target" };
  // A number kept by hand may start above zero (books already read this year).
  const none = raw.current === undefined || raw.current === null || raw.current === 0 || (typeof raw.current === "string" && /^[\s0.,]*$/.test(raw.current));
  const current = kind !== "count" || none ? 0 : parseNumber(raw.current);
  if (current === null) return { error: "target" };
  if (!isDate(raw.due) || (raw.due !== keepDue && (raw.due <= today || raw.due > addDays(today, 3660)))) return { error: "due" };
  return { value: { name, icon: raw.icon as GoalIcon, kind, why, due: raw.due, sourceId: sourced ? raw.sourceId as string : null, target, current, unit: kind === "count" ? unit : "", steps } };
}
