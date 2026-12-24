/**
 * The New Year message (1 to 15 January): when it shows, last year in two figures, and the day a
 * "fresh start" counts from. Pure helpers, tested in scripts/new-year.test.mjs.
 */
import { addDays, currentStreak, freshStartFor, indexLogs, isFlexible, logCountsAsDone, longestStreak, withCountsFrom, type FreshStart, type HabitLite, type LogLite } from "@/lib/habits-v2";

const LAST_DAY = 15;

/** The year to celebrate today, or null outside the window or once this year's message was answered. */
export function newYearToShow(today: string, seen: number | null | undefined): number | null {
  const [year, month, day] = today.split("-").map(Number);
  if (month !== 1 || day > LAST_DAY) return null;
  return seen !== null && seen !== undefined && seen >= year ? null : year;
}

export const freshStartOf = (year: number | string) => `${year}-01-01`;

/** A stored date the app can count from; anything else means the whole history. */
export function parseFreshStart(raw: unknown): string | null {
  return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

/** Besides habits, what a fresh start applies to (the modules' own names). */
export const FRESH_START_MODULES = ["nutrition", "humeur"] as const;

/** The fresh start kept on a profile row; before migration 0042 it is the same for everything. */
export function readFreshStart(row: { fresh_start_on?: unknown; fresh_start_kept?: unknown } | null | undefined): FreshStart {
  const raw = row?.fresh_start_kept;
  const kept = raw && typeof raw === "object" && !Array.isArray(raw)
    ? Object.fromEntries(Object.entries(raw).map(([key, date]) => [key, parseFreshStart(date)]))
    : {};
  return { from: parseFreshStart(row?.fresh_start_on), kept };
}

/** The choices sent by the page, { key: carries on }; null when they are not that. */
export function parseCarryOn(raw: unknown): Record<string, boolean> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  if (!entries.length || entries.length > 500 || entries.some(([, value]) => typeof value !== "boolean")) return null;
  return Object.fromEntries(entries) as Record<string, boolean>;
}

/**
 * The fresh start after a choice habit by habit. `dateOf` gives the date of a key the person was asked
 * about; every other key keeps the one it had. The latest date is the common one, the rest are exceptions.
 */
export function planFreshStart(current: FreshStart, keys: string[], carryOn: Record<string, boolean>, dateOf: (carriesOn: boolean, current: string | null) => string | null): FreshStart {
  const dates = keys.map((key): [string, string | null] => {
    const before = freshStartFor(current, key);
    return [key, Object.hasOwn(carryOn, key) ? dateOf(carryOn[key], before) : before];
  });
  const from = dates.reduce<string | null>((latest, [, date]) => (date && (!latest || date > latest) ? date : latest), null);
  return { from, kept: Object.fromEntries(dates.filter(([, date]) => date !== from)) };
}

/** A line of the choice; a module has no name of its own. `streak` is only given in the New Year message. */
export type FreshStartItem = { key: string; icon: string; color?: string; name: string | null; since: string | null; streak?: number; weekly?: boolean };

/** What the person can choose about: active habits older than `start`, then meals and mood when they are on. */
export function freshStartItems({ habits, fresh, start, off, streaks }: {
  habits: (HabitLite & { icon: string; color?: string; archived: boolean; position: number })[];
  fresh: FreshStart;
  start: string;
  off: readonly string[];
  streaks?: { logs: LogLite[]; today: string };
}): FreshStartItem[] {
  const index = streaks ? indexLogs(streaks.logs) : null;
  const own = withCountsFrom(habits.filter((habit) => !habit.archived && habit.created_at.slice(0, 10) < start), fresh).sort((a, b) => a.position - b.position);
  return [
    ...own.map((habit): FreshStartItem => ({
      key: habit.id, icon: habit.icon, color: habit.color, name: habit.name,
      since: habit.counts_from && habit.counts_from > habit.created_at.slice(0, 10) ? habit.counts_from : null,
      ...(streaks ? { streak: currentStreak(habit, index!.get(habit.id), streaks.today), weekly: isFlexible(habit) } : {}),
    })),
    ...FRESH_START_MODULES.filter((module) => !off.includes(module)).map((module): FreshStartItem => ({ key: module, icon: module === "nutrition" ? "🍽️" : "🙂", name: null, since: freshStartFor(fresh, module) })),
  ];
}

/** Days in a window of `days` days ending today, the fresh start's day being the earliest one. */
export function windowSince(today: string, days: number, from: string | null | undefined) {
  if (!from || from > today) return days;
  const passed = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
  return Math.min(days, passed);
}

export type YearRecap = { year: number; checks: number; bestStreak: number; mealDays: number; moodAverage: number | null };

/** Last year in figures: habits, meals and mood; null for someone who had nothing yet that year. */
export function yearRecap({ habits, logs, meals, moods, year }: {
  habits: (HabitLite & { paused_at?: string | null })[];
  logs: LogLite[];
  meals: { entry_date: string }[];
  moods: { entry_date: string; mood_score: number }[];
  year: number;
}): YearRecap | null {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const then = habits.filter((habit) => habit.created_at.slice(0, 10) <= last);
  const inYear = <T extends { entry_date: string }>(rows: T[]) => rows.filter((row) => row.entry_date >= first && row.entry_date <= last);
  const mealDays = new Set(inYear(meals).map((meal) => meal.entry_date)).size;
  const scores = inYear(moods).map((mood) => mood.mood_score);
  if (!then.length && !mealDays && !scores.length) return null;
  const index = indexLogs(logs.filter((log) => log.log_date >= first && log.log_date <= last));
  let checks = 0;
  let bestStreak = 0;
  for (const habit of then) {
    const own = index.get(habit.id);
    for (const log of own?.values() ?? []) if (logCountsAsDone(habit, log)) checks += 1;
    // A habit paused during the year stops there: its later days were never due.
    const paused = habit.paused_at?.slice(0, 10);
    const end = paused && paused <= last ? addDays(paused, -1) : last;
    const start = habit.created_at.slice(0, 10) > first ? habit.created_at : first;
    bestStreak = Math.max(bestStreak, longestStreak({ ...habit, created_at: start }, own, end));
  }
  return { year, checks, bestStreak, mealDays, moodAverage: scores.length ? Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10 : null };
}
