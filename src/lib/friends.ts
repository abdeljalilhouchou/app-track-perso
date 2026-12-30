/**
 * Friends: what can be shared, and what a friend is shown of it. Pure, so the pages, the actions
 * and the tests agree. A friend never sees a row of the app, only the summary built here.
 */
import { addDays, currentStreak, dayState, indexLogs, isFlexible, isoWeekday, weekStart, type HabitLite, type LogLite } from "@/lib/habits-v2";

export const SPORTS = ["running", "strength", "calisthenics", "general"] as const;
export type Sport = (typeof SPORTS)[number];
/** What someone shows to a friend: a sport, one habit or one goal. Nothing else has a word here. */
export type Share = Sport | `habit:${string}` | `goal:${string}`;
export const MAX_SHARES = 60;
export const MAX_FRIENDS = 30;
export const MAX_INVITES = 5;
/** How many colours tell friends apart (--fr-1 to --fr-5). */
const COLORS = 5;
export const colorOf = (index: number) => `var(--fr-${(index % COLORS) + 1})`;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_ONLY = new RegExp(`^${UUID}$`), LINKED = new RegExp(`^(habit|goal):${UUID}$`);
export const isId = (value: unknown): value is string => typeof value === "string" && UUID_ONLY.test(value);
export const isSport = (value: unknown): value is Sport => (SPORTS as readonly unknown[]).includes(value);
export const isShare = (value: unknown): value is Share => isSport(value) || (typeof value === "string" && LINKED.test(value));
export const readShares = (raw: unknown): Share[] => (Array.isArray(raw) ? [...new Set(raw.filter(isShare))].slice(0, MAX_SHARES) : []);
/** The ids of the habits, or of the goals, in a list of shares. */
export const idsOf = (shares: readonly Share[], kind: "habit" | "goal") => shares.flatMap((share) => (share.startsWith(`${kind}:`) ? [share.slice(kind.length + 1)] : []));

export const INVITE_COOKIE = "friend_invite";
export const isToken = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
export const invitePath = (token: string) => `/amis/invitation/${token}`;
/** The token in what someone pasted: the whole link, a message with the link in it, or the token alone. */
export function readToken(text: string): string | null {
  const value = text.trim().toLowerCase();
  return value.match(/\/amis\/invitation\/([0-9a-f]{32})(?![0-9a-f])/)?.[1] ?? (isToken(value) ? value : null);
}

const sportOf = (discipline: string | null): Sport => (isSport(discipline) ? discipline : "general");

export type WorkoutLite = { id: string; workout_date: string; duration_minutes: number; discipline: string | null; created_at: string };
export type GoalLite = { id: string; name: string; share: number };
export type PersonRows = { workouts: WorkoutLite[]; km: ReadonlyMap<string, number>; habits: HabitLite[]; logs: (LogLite & { created_at?: string })[]; goals: GoalLite[] };

/** One thing shared, as the friend reads it. */
export type Line = { share: Share } & (
  | { kind: "run"; n: number; km: number }
  | { kind: "sport"; sport: Exclude<Sport, "running">; n: number }
  | { kind: "habit"; name: string; streak: number; weekly: boolean }
  | { kind: "goal"; name: string; percent: number });
/** Something done today. */
export type Moment = { at: string } & (
  | { kind: "run"; km: number; minutes: number }
  | { kind: "sport"; sport: Sport; minutes: number }
  | { kind: "habit"; name: string }
  | { kind: "cheer" });
export type Week = {
  /** Minutes of each day, Monday first; null when no sport is shared. */
  minutes: number[] | null;
  /** Compared with last week up to the same day; null when there was nothing then. */
  change: number | null;
  activeDays: number;
  lines: Line[];
  moments: Moment[];
};

const round = (value: number) => Math.round(value * 10) / 10;

/** The week of a person, made only of what is in `shares`: anything else in the rows is left out. */
export function weekOf(rows: PersonRows, shares: readonly Share[], today: string): Week {
  const monday = weekStart(today), before = addDays(monday, -7), sameDay = addDays(today, -7), shared = new Set<string>(shares);
  const all = rows.workouts.filter((workout) => shared.has(sportOf(workout.discipline)));
  const week = all.filter((workout) => workout.workout_date >= monday && workout.workout_date <= today);
  const total = (list: WorkoutLite[]) => list.reduce((sum, workout) => sum + workout.duration_minutes, 0);
  const last = total(all.filter((workout) => workout.workout_date >= before && workout.workout_date <= sameDay));
  const minutes = Array.from({ length: 7 }, (_, i) => total(week.filter((workout) => workout.workout_date === addDays(monday, i))));
  const active = new Set(week.map((workout) => workout.workout_date)), index = indexLogs(rows.logs), lines: Line[] = [], moments: Moment[] = [];

  for (const share of shares) {
    if (isSport(share)) {
      const mine = week.filter((workout) => sportOf(workout.discipline) === share);
      if (share === "running") lines.push({ share, kind: "run", n: mine.length, km: round(mine.reduce((sum, run) => sum + (rows.km.get(run.id) ?? 0), 0)) });
      else lines.push({ share, kind: "sport", sport: share, n: mine.length });
      continue;
    }
    const id = share.slice(share.indexOf(":") + 1);
    if (share.startsWith("goal:")) {
      const goal = rows.goals.find((item) => item.id === id);
      if (goal) lines.push({ share, kind: "goal", name: goal.name, percent: Math.floor(Math.min(1, Math.max(0, goal.share)) * 100) });
      continue;
    }
    const habit = rows.habits.find((item) => item.id === id);
    if (!habit) continue;
    const logs = index.get(id);
    lines.push({ share, kind: "habit", name: habit.name, streak: currentStreak(habit, logs, today), weekly: isFlexible(habit) });
    // A habit to avoid has nothing to tick: its days say nothing about being active.
    if ((habit.kind ?? "check") === "avoid") continue;
    for (let date = monday; date <= today; date = addDays(date, 1)) if (dayState(habit, logs?.get(date), date, today) === "done") active.add(date);
    const now = logs?.get(today) as (LogLite & { created_at?: string }) | undefined;
    if (now?.created_at && dayState(habit, now, today, today) === "done") moments.push({ at: now.created_at, kind: "habit", name: habit.name });
  }
  for (const workout of week.filter((item) => item.workout_date === today)) {
    const km = rows.km.get(workout.id);
    moments.push(sportOf(workout.discipline) === "running" && km
      ? { at: workout.created_at, kind: "run", km: round(km), minutes: workout.duration_minutes }
      : { at: workout.created_at, kind: "sport", sport: sportOf(workout.discipline), minutes: workout.duration_minutes });
  }
  const sports = shares.some(isSport);
  return { minutes: sports ? minutes : null, change: sports && last > 0 ? total(week) - last : null, activeDays: active.size, lines, moments };
}

export type ChallengeKind = "run" | "workouts";
export const CHALLENGE_DAYS = [30, 60, 90] as const;
export const CHALLENGE_MAX: Record<ChallengeKind, number> = { run: 2000, workouts: 500 };
export type ChallengeWeek = { monday: string; mine: number; theirs: number };
export type Challenge = {
  id: string; friendId: string; kind: ChallengeKind; target: number; startedOn: string; dueOn: string;
  status: "proposed" | "active"; byMe: boolean; mine: number; theirs: number; weeks: ChallengeWeek[];
};
/** Weeks drawn at most, the last ones. */
const CHALLENGE_WEEKS = 8;

/** What each one brought, in all and week after week. */
export function challengeSums(mine: { date: string; value: number }[], theirs: { date: string; value: number }[], startedOn: string, dueOn: string, today: string) {
  const end = today < dueOn ? today : dueOn;
  const sum = (list: { date: string; value: number }[], from: string, to: string) => round(list.reduce((all, item) => (item.date >= from && item.date <= to ? all + item.value : all), 0));
  const weeks: ChallengeWeek[] = [];
  for (let monday = weekStart(startedOn); monday <= end; monday = addDays(monday, 7)) {
    const from = monday < startedOn ? startedOn : monday, sunday = addDays(monday, 6), to = sunday > end ? end : sunday;
    weeks.push({ monday, mine: sum(mine, from, to), theirs: sum(theirs, from, to) });
  }
  return { mine: sum(mine, startedOn, end), theirs: sum(theirs, startedOn, end), weeks: weeks.slice(-CHALLENGE_WEEKS) };
}

/** A challenge asked for, checked: null when something is wrong with it. */
export function readChallenge(raw: { kind?: unknown; target?: unknown; days?: unknown }): { kind: ChallengeKind; target: number; days: number } | null {
  const { kind, target, days } = raw ?? {};
  if (kind !== "run" && kind !== "workouts") return null;
  if (typeof target !== "number" || !Number.isInteger(target) || target < 1 || target > CHALLENGE_MAX[kind]) return null;
  return (CHALLENGE_DAYS as readonly unknown[]).includes(days) ? { kind, target, days: days as number } : null;
}

/** Two letters for a round without a photo. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words.slice(0, 2).map((word) => [...word][0]) : [...(words[0] ?? "")].slice(0, 2);
  return letters.join("").toLocaleUpperCase();
}
export const todayIndex = (today: string) => isoWeekday(today) - 1;
