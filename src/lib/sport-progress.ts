import { addDays, addMonths, addWeeks, differenceInCalendarDays, format, getISODay, parseISO, startOfMonth, startOfWeek } from "date-fns";

/**
 * The Progress tab of the three sports: a total with one bar per week, the best week against the weakest,
 * landmarks and what rises or stalls. A sport only says what it counts: kilos lifted, repetitions, kilometres.
 */

/** In weeks; the year is shown month by month. */
export type SportPeriod = 4 | 13 | 52;
export const SPORT_PERIODS: SportPeriod[] = [4, 13, 52];

export type SportSession = {
  date: string;
  name: string;
  /** What the sport counts: kilos lifted, repetitions, kilometres. */
  value: number;
  seconds: number;
  sets: number;
  /** Seconds held, for calisthenics. */
  hold: number;
  /** Sets per muscle or family. */
  groups: Record<string, number>;
};

export type Totals = { value: number; sessions: number; seconds: number; sets: number; hold: number; records: number };
export type Bar = Totals & { from: string; to: string; current: boolean };

const key = (date: Date) => format(date, "yyyy-MM-dd");
const monday = (date: string) => startOfWeek(parseISO(date), { weekStartsOn: 1 });
const shiftDays = (date: string, days: number) => key(addDays(parseISO(date), days));

function totals(sessions: SportSession[], records: string[], from: string, to: string): Totals {
  const total: Totals = { value: 0, sessions: 0, seconds: 0, sets: 0, hold: 0, records: records.filter((date) => date >= from && date <= to).length };
  for (const session of sessions) {
    if (session.date < from || session.date > to) continue;
    total.value += session.value;
    total.sessions += 1;
    total.seconds += session.seconds;
    total.sets += session.sets;
    total.hold += session.hold;
  }
  return total;
}

const firstDate = (dates: string[]) => dates.reduce<string | null>((min, date) => (min === null || date < min ? date : min), null);

/** The highest and the lowest finished bars with something counted; the latest one wins a tie. */
function extremes(bars: Bar[]) {
  const counted = bars.filter((bar) => !bar.current && bar.value > 0);
  if (counted.length < 2) return null;
  const best = counted.reduce((a, b) => (b.value >= a.value ? b : a));
  const worst = counted.reduce((a, b) => (b.value <= a.value ? b : a));
  return best.value > worst.value ? { best, worst } : null;
}

export function periodReport(sessions: SportSession[], records: string[], period: SportPeriod, today: string) {
  const past = sessions.filter((session) => session.date <= today);
  const bar = (start: Date, end: Date): Bar => {
    const [from, to] = [key(start), key(end)];
    return { ...totals(past, records, from, to), from, to, current: from <= today && today <= to };
  };
  const thisWeek = monday(today);
  const weeks = Array.from({ length: period }, (_, i) => { const start = addWeeks(thisWeek, i + 1 - period); return bar(start, addDays(start, 6)); });
  const thisMonth = startOfMonth(parseISO(today));
  const bars = period < 52 ? weeks : Array.from({ length: 12 }, (_, i) => { const start = addMonths(thisMonth, i - 11); return bar(start, addDays(addMonths(start, 1), -1)); });

  const from = bars[0].from;
  const total = totals(past, records, from, today);
  // The period before stops at the same point: a week in progress is not held against a whole one.
  const back = (date: string) => (period < 52 ? shiftDays(date, -7 * period) : key(addMonths(parseISO(date), -12)));
  const first = firstDate(past.map((session) => session.date));
  // Someone who started in the middle of that period has nothing fair to be compared with.
  const covered = first !== null && first < shiftDays(back(from), 7);
  const before = covered ? totals(past, records, back(from), back(today)) : null;

  const started = weeks.filter((week) => first !== null && week.to >= first);
  const finished = started.filter((week) => !week.current);
  const current = weeks[weeks.length - 1];
  const duel = extremes(weeks);
  return {
    bars,
    total,
    before: before?.sessions ? before : null,
    /** In percent, null when there is nothing to compare with. */
    change: before?.value ? Math.round((total.value / before.value - 1) * 100) : null,
    /** Per finished week since the first session. */
    average: finished.length ? finished.reduce((sum, week) => sum + week.value, 0) / finished.length : null,
    peaks: extremes(bars),
    duel,
    emptyWeeks: finished.filter((week) => week.sessions === 0).length,
    rank: current.value > 0 && started.length > 1 ? { place: 1 + started.filter((week) => week.value > current.value).length, of: started.length } : null,
  };
}

export type PeriodReport = ReturnType<typeof periodReport>;

/** What set the best week apart: muscles or families the weakest week never worked, the most trained first. */
export function missingGroups(sessions: SportSession[], best: Bar, worst: Bar) {
  const setsOf = (bar: Bar) => {
    const counts = new Map<string, number>();
    for (const session of sessions) if (session.date >= bar.from && session.date <= bar.to) for (const [group, sets] of Object.entries(session.groups)) counts.set(group, (counts.get(group) ?? 0) + sets);
    return counts;
  };
  const weak = setsOf(worst);
  // A weakest week logged without its sets says nothing about muscles.
  if (!weak.size) return [];
  return [...setsOf(best)].filter(([group]) => !weak.has(group)).sort((a, b) => b[1] - a[1]).map(([group]) => group);
}

/** The longest row of weeks with at least `goal` sessions. The current week counts once it is there, and never breaks it. */
export function longestStreak(dates: string[], goal: number, today: string) {
  const counts = new Map<string, number>();
  for (const date of dates) if (date <= today) counts.set(key(monday(date)), (counts.get(key(monday(date))) ?? 0) + 1);
  const first = firstDate([...counts.keys()]);
  if (!first) return null;
  const thisWeek = key(monday(today));
  let best: { weeks: number; to: string; current: boolean } | null = null;
  let run = 0;
  for (let week = first; week <= thisWeek; week = shiftDays(week, 7)) {
    const reached = (counts.get(week) ?? 0) >= Math.max(1, goal);
    if (!reached && week === thisWeek) break;
    run = reached ? run + 1 : 0;
    if (run && run >= (best?.weeks ?? 0)) best = { weeks: run, to: shiftDays(week, 6), current: week >= shiftDays(thisWeek, -7) };
  }
  return best;
}

/** The most days in a row without a session, the days since the last one included. */
export function longestPause(dates: string[], today: string) {
  const days = [...new Set(dates.filter((date) => date <= today))].sort();
  let best: { days: number; from: string; current: boolean } | null = null;
  days.forEach((date, i) => {
    const next = days[i + 1] ?? today;
    const pause = differenceInCalendarDays(parseISO(next), parseISO(date)) - 1;
    if (pause > 0 && pause >= (best?.days ?? 0)) best = { days: pause, from: shiftDays(date, 1), current: i === days.length - 1 };
  });
  return best as { days: number; from: string; current: boolean } | null;
}

/** The weekday (1 = Monday) with the most sessions. */
export function favouriteWeekday(dates: string[]) {
  if (!dates.length) return null;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const date of dates) counts[getISODay(parseISO(date)) - 1] += 1;
  const count = Math.max(...counts);
  return { day: counts.indexOf(count) + 1, count, total: dates.length };
}

export function bestMonth(sessions: SportSession[]) {
  const months = new Map<string, { month: string; value: number; sessions: number }>();
  for (const session of sessions) {
    const month = session.date.slice(0, 7);
    const row = months.get(month) ?? { month, value: 0, sessions: 0 };
    months.set(month, { month, value: row.value + session.value, sessions: row.sessions + 1 });
  }
  return [...months.values()].reduce<{ month: string; value: number; sessions: number } | null>((best, row) => (!best || row.value > best.value ? row : best), null);
}

export type TrendUnit = "kg" | "reps" | "s";
/** One session of an exercise. `score` counts progress that the value does not show: more repetitions at the same load. */
export type TrendPoint = { date: string; value: number; score?: number };
export type Exercise = { key: string; name: string; unit: TrendUnit; points: TrendPoint[]; record: { value: number; reps?: number; date: string }; est1RM?: number };

/** Without doing better for this many sessions and this many days, an exercise is said to stall. */
const STALLED_SESSIONS = 4;
const STALLED_DAYS = 21;

/** Where an exercise stands over the period; null when it was not trained in it. Points are oldest first. */
export function exerciseTrend(points: TrendPoint[], from: string) {
  const shown = points.filter((point) => point.date >= from);
  if (!shown.length) return null;
  let value = 0, score = 0, better = 0;
  points.forEach((point, i) => {
    if (point.value > value || (point.score ?? 0) > score) better = i;
    value = Math.max(value, point.value);
    score = Math.max(score, point.score ?? 0);
  });
  const best = Math.max(...shown.map((point) => point.value));
  const since = points.length - 1 - better;
  const stalled = since >= STALLED_SESSIONS && differenceInCalendarDays(parseISO(points[points.length - 1].date), parseISO(points[better].date)) >= STALLED_DAYS;
  return { points: shown, first: shown[0].value, best, gain: Math.round((best - shown[0].value) * 100) / 100, stalled: stalled ? since : 0 };
}

/** By how much the record beat the best before it; null for a first result. */
export function recordGain(points: TrendPoint[], record: { value: number }) {
  const reached = points.findIndex((point) => point.value >= record.value);
  const before = Math.max(0, ...points.slice(0, Math.max(0, reached)).map((point) => point.value));
  return before > 0 ? Math.round((record.value - before) * 100) / 100 : null;
}

const ROUND_DISTANCES = [5, 10, 15, 21.1, 30, 42.2];

/** The next round number to aim for; null past the last distance. */
export function nextRound(value: number, unit: TrendUnit | "km") {
  if (unit === "km") return ROUND_DISTANCES.find((distance) => distance > value) ?? null;
  const step = unit === "kg" ? (value < 20 ? 5 : value < 100 ? 10 : 20) : unit === "reps" ? 5 : value < 60 ? 15 : 30;
  return (Math.floor(value / step) + 1) * step;
}

/** Among the exercises trained since `from`, the one closest to its next round number. */
export function closestTarget(exercises: Exercise[], from: string) {
  return exercises
    .filter((exercise) => exercise.points.length > 1 && exercise.points[exercise.points.length - 1].date >= from)
    .map((exercise) => ({ exercise, target: nextRound(exercise.record.value, exercise.unit)! }))
    .sort((a, b) => b.exercise.record.value / b.target - a.exercise.record.value / a.target || b.exercise.points.length - a.exercise.points.length)[0] ?? null;
}
