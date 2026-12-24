/** What the Progress tab draws on top of the figures of habits-v2: marks over time, one day's habits, advice, next badge. */
import { addDays, countedFrom, currentStreak, dayState, isFlexible, tally, weekdayRates, type DayState, type HabitBadge, type HabitLite, type LogLite } from "@/lib/habits-v2";

type Index = Map<string, Map<string, LogLite>>;
export type ProgressPeriod = 7 | 30 | 365;
export type ProgressMark = { from: string; to: string; done: number; expected: number };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const monthStart = (date: string, back: number) => {
  const d = new Date(`${date.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - back);
  return d.toISOString().slice(0, 10);
};

/** Days in the period, today included. The year is the current month and the eleven before, so that it reads month by month. */
export function periodLength(period: ProgressPeriod, today: string) {
  return period === 365 ? daysBetween(monthStart(today, 11), today) + 1 : period;
}

/** The days of the period, or its months over the year. */
export function periodSteps(period: ProgressPeriod, today: string): { from: string; to: string }[] {
  if (period === 365) return Array.from({ length: 12 }, (_, i) => ({ from: monthStart(today, 11 - i), to: i === 11 ? today : addDays(monthStart(today, 10 - i), -1) }));
  return Array.from({ length: period }, (_, i) => { const date = addDays(today, i + 1 - period); return { from: date, to: date }; });
}

/** Habits done and due in each step, since the fresh start. Today, what is still open counts as due, as in the month. */
export function progressMarks(habits: HabitLite[], index: Index, today: string, period: ProgressPeriod): ProgressMark[] {
  return periodSteps(period, today).map(({ from, to }) => {
    let done = 0, expected = 0;
    for (const habit of habits) {
      const logs = index.get(habit.id);
      if (period === 365) {
        const month = tally(habit, logs, countedFrom(habit, from), to, today);
        done += month.done; expected += month.expected;
      } else if (countedFrom(habit, from) === from) {
        const state = dayState(habit, logs?.get(from), from, today);
        if (state === "off" || state === "joker") continue;
        expected += 1;
        if (state === "done") done += 1;
      }
    }
    return { from, to, done, expected };
  });
}

/** One habit's strip: its state on each day, or its rate for each month over the year (null: nothing due). */
export function habitStrip(habit: HabitLite, logs: Map<string, LogLite> | undefined, today: string, period: ProgressPeriod): { state: DayState | "month"; share: number | null }[] {
  return periodSteps(period, today).map(({ from, to }) => {
    if (period === 365) {
      const { done, expected } = tally(habit, logs, countedFrom(habit, from), to, today);
      return { state: "month" as const, share: expected ? done / expected : null };
    }
    return { state: countedFrom(habit, from) === from ? dayState(habit, logs?.get(from), from, today) : "off" as const, share: null };
  });
}

/** What was due on a day, done first. A day of the history: a fresh start doesn't hide it. */
export function habitsOfDay<T extends HabitLite>(habits: T[], index: Index, date: string, today: string) {
  const rank: Record<DayState, number> = { done: 0, joker: 1, partial: 2, pending: 3, missed: 4, slip: 4, off: 5 };
  return habits.map((habit) => ({ habit, state: dayState(habit, index.get(habit.id)?.get(date), date, today) }))
    .filter((row) => row.state !== "off" && date <= today)
    .sort((a, b) => rank[a.state] - rank[b.state]);
}

/** The first day that counts in the period: a habit created last week is not averaged over a year. */
export function daysCounted(habits: HabitLite[], today: string, days: number) {
  const from = addDays(today, 1 - days);
  const first = habits.reduce((min, habit) => {
    const start = countedFrom(habit, habit.created_at.slice(0, 10));
    return start < min ? start : min;
  }, today);
  return daysBetween(first > from ? first : from, today) + 1;
}

/** The weekday a habit is missed most, over 90 days; null while two weeks are not there, or without a clear one. */
export function weakestWeekday(habit: HabitLite, index: Index, today: string) {
  if (isFlexible(habit) || daysBetween(countedFrom(habit, habit.created_at.slice(0, 10)), today) < 14) return null;
  const rows = weekdayRates([habit], index, today).filter((row): row is { day: number; rate: number } => row.rate !== null);
  if (rows.length < 2) return null;
  const low = Math.min(...rows.map((row) => row.rate));
  const weakest = rows.filter((row) => row.rate === low);
  return weakest.length === 1 ? weakest[0].day : null;
}

const STREAK_GOAL: Record<string, number> = { streak7: 7, streak30: 30, streak100: 100 };

/**
 * The badge to aim for. A streak badge is won by the streak running now, not by an old record, so what is left
 * counts from there. `left` is null for the badges about a perfect week or month: nothing to count down.
 */
export function nextBadge(badges: HabitBadge[], habits: HabitLite[], index: Index, today: string) {
  const running = habits.filter((habit) => !isFlexible(habit))
    .map((habit) => ({ name: habit.name, value: currentStreak({ ...habit, counts_from: null }, index.get(habit.id), today) }))
    .sort((a, b) => b.value - a.value)[0] ?? { name: "", value: 0 };
  const options = badges.filter((badge) => !badge.earned).map((badge) => {
    const goal = STREAK_GOAL[badge.id];
    if (goal) return { id: badge.id, unit: "days" as const, left: Math.max(1, goal - running.value), progress: Math.min(1, running.value / goal), streak: running.value > 1 ? running : null };
    if (badge.id === "checks100") return { id: badge.id, unit: "checks" as const, left: Math.max(1, Math.round(100 - badge.progress * 100)), progress: badge.progress, streak: null };
    return { id: badge.id, unit: null, left: null, progress: 0, streak: null };
  });
  return options.reduce<(typeof options)[number] | null>((best, option) => (!best || (option.left !== null && (best.left === null || option.progress > best.progress)) ? option : best), null);
}
