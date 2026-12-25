/**
 * One habit's page: streak against its record, badges, the last 30 days, a month and the weekdays.
 * Pure helpers on top of habits-v2, tested in scripts/habit-detail.test.mjs.
 */
import { addDays, countedFrom, currentStreak, dayState, isFlexible, isoWeekday, tally, weekOutcome, weekStart, type DayState, type HabitLite, type LogLite } from "@/lib/habits-v2";

type Logs = Map<string, LogLite> | undefined;
const isKept = (state: DayState) => state === "done" || state === "joker";
const createdOn = (habit: HabitLite) => habit.created_at.slice(0, 10);

/** Badges of the Progress tab, in days in a row. */
export const BADGE_DAYS = [7, 30, 100] as const;

/**
 * Every run since the habit exists, in days, or in weeks at the target for "3 times a week". The
 * last one is the run still going, 0 when it is broken. A fresh start does not cut runs.
 */
export function runs(habit: HabitLite, logs: Logs, today: string): number[] {
  const list: number[] = [];
  let run = 0;
  const end = () => { if (run) list.push(run); run = 0; };
  if (isFlexible(habit)) {
    const whole = { ...habit, counts_from: null };
    const current = weekStart(today);
    for (let start = weekStart(createdOn(habit)); start <= current; start = addDays(start, 7)) {
      const outcome = weekOutcome(whole, logs, start, today);
      if (outcome === "reached") run += 1;
      // This week can still reach its target.
      else if (outcome === "missed" && start < current) end();
    }
  } else {
    for (let date = createdOn(habit); date <= today; date = addDays(date, 1)) {
      const state = dayState(habit, logs?.get(date), date, today);
      if (state === "off" || state === "pending") continue;
      if (isKept(state)) run += 1;
      else end();
    }
  }
  return [...list, run];
}

/** What to say about the streak: the text itself is in the language files. */
export type StreakNews =
  | { key: "first" | "restart" | "longest" | "keepLongest" }
  | { key: "newRecord" | "beatToday"; record: number }
  | { key: "behind"; record: number; left: number };

export function habitSummary(habit: HabitLite, logs: Logs, today: string) {
  const all = runs(habit, logs, today);
  const state = dayState(habit, logs?.get(today), today, today);
  // currentStreak looks at yesterday while today is open; a slip today is not open, it ends the run.
  const streak = state === "slip" ? 0 : currentStreak(habit, logs, today);
  const best = Math.max(...all);
  // The record to beat: the longest run before this one. After a fresh start, this run is only its counted part.
  const before = streak === all.at(-1) ? Math.max(0, ...all.slice(0, -1)) : best;
  const open = state === "pending";
  const news: StreakNews = !streak ? { key: best ? "restart" : "first" }
    : streak < before || (streak === before && !open) ? { key: "behind", record: before, left: before - streak + 1 }
    : streak === before ? { key: "beatToday", record: before }
    : open ? { key: "keepLongest" }
    : streak === before + 1 && before > 0 ? { key: "newRecord", record: before }
    : { key: "longest" };

  let total = 0;
  for (let date = createdOn(habit); date <= today; date = addDays(date, 1)) if (dayState(habit, logs?.get(date), date, today) === "done") total += 1;
  const { done, expected } = tally(habit, logs, countedFrom(habit, createdOn(habit)), today, today);
  return { streak, best, news, total, done, expected, rate: expected ? Math.round((done / expected) * 100) : null };
}

/** Where the streak stands between 0, 7, 30 and 100 days (each step takes a third of the bar). */
export function badgeTrack(streak: number, best: number) {
  const step = BADGE_DAYS.findIndex((days) => days > streak);
  const from = step > 0 ? BADGE_DAYS[step - 1] : 0;
  const next = BADGE_DAYS.find((days) => days > best) ?? null;
  return { progress: step < 0 ? 1 : (step + (streak - from) / (BADGE_DAYS[step] - from)) / BADGE_DAYS.length, next, left: next === null ? 0 : next - streak };
}

/** The last days, oldest first; null for a day before the habit existed. */
export function lastDays(habit: HabitLite, logs: Logs, today: string, count = 30): { date: string; state: DayState | null }[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(today, i + 1 - count);
    return { date, state: date < createdOn(habit) ? null : dayState(habit, logs?.get(date), date, today) };
  });
}

/** A month of one habit. Kept days next to each other in a row of the calendar are joined. */
export function habitMonth(habit: HabitLite, logs: Logs, today: string, month: string) {
  const first = `${month}-01`;
  const dates: string[] = [];
  for (let date = first; date.slice(0, 7) === month; date = addDays(date, 1)) dates.push(date);
  const stateOf = (date: string) => (date > today || date < createdOn(habit) ? null : dayState(habit, logs?.get(date), date, today));
  const keptOn = (date: string) => { const state = stateOf(date); return state !== null && isKept(state); };
  const { done, expected } = tally(habit, logs, first > createdOn(habit) ? first : createdOn(habit), dates.at(-1)!, today);
  return {
    offset: isoWeekday(first) - 1, done, expected,
    days: dates.map((date) => ({
      date, state: stateOf(date),
      joinsBefore: keptOn(date) && date !== first && isoWeekday(date) !== 1 && keptOn(addDays(date, -1)),
      joinsAfter: keptOn(date) && date !== dates.at(-1) && isoWeekday(date) !== 7 && keptOn(addDays(date, 1)),
    })),
  };
}

/** Whether a day can be opened to be checked, unchecked or covered. A day before the habit existed makes it start there. */
export function canOpenDay(habit: HabitLite, logs: Logs, date: string, today: string) {
  if (date > today) return false;
  if ((habit.kind ?? "check") === "avoid") return date >= createdOn(habit);
  return !!logs?.get(date) || habit.scheduled_days.includes(isoWeekday(date));
}

/**
 * The weekdays over the last 90 days: a success rate, or how many times for "3 times a week", where
 * no day is ever missed. Null before a week of data. `strong` and `weak` are empty when all are equal.
 */
export function weekdayProfile(habit: HabitLite, logs: Logs, today: string, days = 90) {
  const flexible = isFlexible(habit);
  const rows = Array.from({ length: 7 }, (_, i) => ({ day: i + 1, done: 0, expected: 0 }));
  for (let date = countedFrom(habit, addDays(today, 1 - days)); date <= today; date = addDays(date, 1)) {
    const state = dayState(habit, logs?.get(date), date, today);
    if (state === "off" || state === "joker" || state === "pending") continue;
    const row = rows[isoWeekday(date) - 1];
    row.expected += 1;
    if (state === "done") row.done += 1;
  }
  const total = rows.reduce((sum, row) => sum + row.expected, 0);
  if (total < 7) return null;
  const most = Math.max(...rows.map((row) => row.done));
  const list = rows.map((row) => {
    const value = flexible ? row.done : row.expected ? Math.round((row.done / row.expected) * 100) : null;
    return { day: row.day, value, share: value === null ? 0 : flexible ? (most ? value / most : 0) : value / 100 };
  });
  const values = list.flatMap((row) => (row.value === null ? [] : [row.value]));
  const [high, low] = [Math.max(...values), Math.min(...values)];
  const daysAt = (value: number) => (high === low ? [] : list.filter((row) => row.value === value).map((row) => row.day));
  return { unit: flexible ? ("times" as const) : ("rate" as const), rows: list, high, low, strong: daysAt(high), weak: daysAt(low) };
}
