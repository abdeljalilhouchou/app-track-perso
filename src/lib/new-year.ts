/**
 * The New Year message (1 to 15 January): when it shows, last year in two figures, and the day a
 * "fresh start" counts from. Pure helpers, tested in scripts/new-year.test.mjs.
 */
import { addDays, indexLogs, logCountsAsDone, longestStreak, type HabitLite, type LogLite } from "@/lib/habits-v2";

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
