/**
 * What a habit's days mean, for every kind of habit:
 * - check: a log is a check-in;
 * - count: a log carries a value, done once it reaches the goal (a log without value counts as done);
 * - avoid: a log is a slip; every scheduled day without one is a success.
 * A joker log keeps a streak alive without counting as done. On a day off (holiday, vacation…) the
 * habit rests: nothing is due, but doing it anyway counts. Dates are yyyy-MM-dd strings.
 */

export type HabitKind = "check" | "count" | "avoid";
export type HabitLite = { id: string; name: string; kind?: HabitKind | null; goal_value?: number | null; scheduled_days: number[]; target_per_week?: number | null; created_at: string; joker_enabled?: boolean | null; counts_from?: string | null; days_off?: HabitDaysOff | null };
/** `holiday` is a key of the language files, `name` what the person called their vacation. */
export type DayOffRange = { from: string; to: string; holiday?: string; name?: string };
/** A habit's days off (see lib/days-off): the shared ranges, then its own single days; `on` is due in spite of a range. */
export type HabitDaysOff = { ranges: DayOffRange[]; off: string[]; on: string[] };
export type LogLite = { habit_id: string; log_date: string; value?: number | null; is_joker?: boolean | null };
export type DayState = "done" | "joker" | "partial" | "missed" | "pending" | "off" | "slip";

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function weekStart(date: string) {
  return addDays(date, 1 - isoWeekday(date));
}

/**
 * A "fresh start" (New Year message): streaks and percentages count from `from`, except for what is
 * in `kept` (a habit's id, "nutrition" or "humeur"), which has its own date, or null for the whole history.
 */
export type FreshStart = { from: string | null; kept: Record<string, string | null> };

/** The day a habit, the meals or the mood count from; null for the whole history. */
export function freshStartFor(fresh: FreshStart | null | undefined, key: string): string | null {
  if (!fresh) return null;
  return Object.hasOwn(fresh.kept, key) ? fresh.kept[key] : fresh.from;
}

/** Puts each habit's own date on it. What happened before stays: day states, calendars, records and badges ignore it. */
export function withCountsFrom<T extends HabitLite>(habits: T[], fresh: FreshStart | null | undefined): (T & { counts_from: string | null })[] {
  return habits.map((habit) => ({ ...habit, counts_from: freshStartFor(fresh, habit.id) }));
}

/** What to say above figures that mix habits: one date for all, or the names of those that started afresh. */
export function countedSince(habits: HabitLite[]): { date: string } | { names: string[] } | null {
  const afresh = habits.filter((habit) => habit.counts_from && habit.counts_from > habit.created_at.slice(0, 10));
  if (!afresh.length) return null;
  const date = afresh[0].counts_from!;
  // A habit created since then has nothing before that day either.
  const all = habits.every((habit) => habit.counts_from === date || habit.created_at.slice(0, 10) >= date);
  return all ? { date } : { names: afresh.map((habit) => habit.name) };
}

/** `date`, or the fresh start when it comes later. */
export function countedFrom(habit: HabitLite, date: string) {
  return habit.counts_from && habit.counts_from > date ? habit.counts_from : date;
}

const kindOf = (habit: HabitLite): HabitKind => habit.kind ?? "check";

/** "3 times a week": any days count, only the weekly total matters. */
export function isFlexible(habit: HabitLite) {
  return kindOf(habit) !== "avoid" && (habit.target_per_week ?? habit.scheduled_days.length) < habit.scheduled_days.length;
}

export function indexLogs(logs: LogLite[]) {
  const byHabit = new Map<string, Map<string, LogLite>>();
  for (const log of logs) {
    if (!byHabit.has(log.habit_id)) byHabit.set(log.habit_id, new Map());
    byHabit.get(log.habit_id)!.set(log.log_date, log);
  }
  return byHabit;
}

export function isScheduled(habit: HabitLite, date: string) {
  return habit.scheduled_days.includes(isoWeekday(date)) && date >= habit.created_at.slice(0, 10);
}

/** Whether a date is one of the habit's days off, planned that weekday or not. */
export function isDayOff(habit: Pick<HabitLite, "days_off">, date: string) {
  const rest = habit.days_off;
  if (!rest || rest.on.includes(date)) return false;
  return rest.off.includes(date) || rest.ranges.some((range) => date >= range.from && date <= range.to);
}

/** The habit was planned that day but rests, and was not done anyway. */
export function isResting(habit: HabitLite, log: LogLite | undefined, date: string) {
  return isScheduled(habit, date) && isDayOff(habit, date) && dayState(habit, log, date, date) === "off";
}

/** "3 times a week", or less when days off leave fewer days: 0 when the whole week is off. */
export function weekTarget(habit: HabitLite, start: string) {
  const target = habit.target_per_week ?? 1;
  if (!habit.days_off) return target;
  let open = 0;
  for (let i = 0; i < 7; i++) if (!isDayOff(habit, addDays(start, i))) open += 1;
  return Math.min(target, open);
}

/** Whether a log, on its own, means the habit was done that day (used by summaries elsewhere). */
export function logCountsAsDone(habit: HabitLite, log: LogLite) {
  const kind = kindOf(habit);
  if (kind === "avoid" || log.is_joker) return false;
  if (kind === "count" && log.value !== null && log.value !== undefined && habit.goal_value) return log.value >= habit.goal_value;
  return true;
}

export function dayState(habit: HabitLite, log: LogLite | undefined, date: string, today: string): DayState {
  if (!isScheduled(habit, date)) return "off";
  if (isDayOff(habit, date)) return log && logCountsAsDone(habit, log) ? "done" : "off";
  const kind = kindOf(habit);
  if (kind === "avoid") {
    if (log && !log.is_joker) return "slip";
    return date > today ? "pending" : "done";
  }
  if (log?.is_joker) return "joker";
  if (log) {
    if (kind === "count" && log.value !== null && log.value !== undefined && habit.goal_value && log.value < habit.goal_value) {
      if (log.value > 0) return date < today ? "partial" : "pending";
    } else {
      return "done";
    }
  }
  if (date >= today) return "pending";
  // A flexible habit is judged per week, not per day.
  return isFlexible(habit) ? "off" : "missed";
}

/** Days kept in the week starting at `from`, since the fresh start. */
export function keptCount(habit: HabitLite, logs: Map<string, LogLite> | undefined, from: string, today: string) {
  let count = 0;
  for (let day = from, i = 0; i < 7; day = addDays(day, 1), i++) if (day === countedFrom(habit, day) && kept(dayState(habit, logs?.get(day), day, today))) count += 1;
  return count;
}

/** How a week of a flexible habit ends; "skipped" when it was off from Monday to Sunday and nothing was done. */
export function weekOutcome(habit: HabitLite, logs: Map<string, LogLite> | undefined, start: string, today: string): "reached" | "skipped" | "missed" {
  const target = weekTarget(habit, start);
  const count = keptCount(habit, logs, start, today);
  return target === 0 ? (count ? "reached" : "skipped") : count >= target ? "reached" : "missed";
}

/** Weeks in a row that reached the weekly target; the current week counts once reached, a week off is skipped. */
function weeklyStreak(habit: HabitLite, logs: Map<string, LogLite> | undefined, today: string) {
  let start = weekStart(today);
  let streak = 0;
  if (weekOutcome(habit, logs, start, today) === "reached") streak += 1;
  for (let guard = 0; guard < 520; guard++) {
    start = addDays(start, -7);
    if (addDays(start, 6) < countedFrom(habit, habit.created_at.slice(0, 10))) break;
    const outcome = weekOutcome(habit, logs, start, today);
    if (outcome === "missed") break;
    if (outcome === "reached") streak += 1;
  }
  return streak;
}

const kept = (state: DayState) => state === "done" || state === "joker";

/** Consecutive kept scheduled days ending today, or yesterday while today is still open. */
export function currentStreak(habit: HabitLite, logs: Map<string, LogLite> | undefined, today: string) {
  if (isFlexible(habit)) return weeklyStreak(habit, logs, today);
  let date = today;
  let streak = 0;
  const start = countedFrom(habit, habit.created_at.slice(0, 10));
  if (!kept(dayState(habit, logs?.get(today), today, today))) date = addDays(today, -1);
  for (let guard = 0; guard < 3000 && date >= start; guard++, date = addDays(date, -1)) {
    const state = dayState(habit, logs?.get(date), date, today);
    if (state === "off") continue;
    if (!kept(state)) break;
    streak += 1;
  }
  return streak;
}

/** Longest run of kept days in a row, ever: a fresh start doesn't erase a record. */
export function longestStreak(habit: HabitLite, logs: Map<string, LogLite> | undefined, today: string) {
  let best = 0;
  let run = 0;
  const flexible = isFlexible(habit);
  for (let date = habit.created_at.slice(0, 10), guard = 0; date <= today && guard < 3000; date = addDays(date, 1), guard++) {
    const state = dayState(habit, logs?.get(date), date, today);
    if (flexible) {
      // A flexible habit marks its open days "off"; skipping them would add up every
      // check-in ever made. Count calendar days checked in a row instead.
      if (state === "pending" || (state === "off" && isDayOff(habit, date))) continue;
      run = kept(state) ? run + 1 : 0;
      best = Math.max(best, run);
      continue;
    }
    if (state === "off" || state === "pending") continue;
    run = kept(state) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Done and expected scheduled days between two dates (inclusive, not after today); joker days are left out. */
export function tally(habit: HabitLite, logs: Map<string, LogLite> | undefined, from: string, to: string, today: string) {
  let done = 0;
  let expected = 0;
  if (isFlexible(habit)) {
    // The weeks before the habit existed owe nothing.
    const created = habit.created_at.slice(0, 10);
    if (created > from) from = created;
    for (let start = weekStart(from); start <= to && start <= today; start = addDays(start, 7)) {
      const end = addDays(start, 6);
      let kept = 0;
      for (let day = start, i = 0; i < 7; day = addDays(day, 1), i++) if (day >= from && day <= to && day <= today && dayState(habit, logs?.get(day), day, today) === "done") kept += 1;
      const finished = end < today && start >= from && end <= to;
      done += kept;
      expected += finished ? Math.max(weekTarget(habit, start), kept) : kept;
    }
    return { done, expected };
  }
  for (let date = from, guard = 0; date <= to && date <= today && guard < 1000; date = addDays(date, 1), guard++) {
    const state = dayState(habit, logs?.get(date), date, today);
    // Not due, covered by a joker, or still open today: neither done nor missed.
    if (state === "off" || state === "joker" || state === "pending") continue;
    expected += 1;
    if (state === "done") done += 1;
  }
  return { done, expected };
}

/** A joker may cover one missed day per ISO week, within the last 7 days. */
export function canUseJoker(habit: HabitLite, logs: Map<string, LogLite> | undefined, date: string, today: string) {
  if (kindOf(habit) === "avoid" || habit.joker_enabled === false) return false;
  if (date >= today || date < addDays(today, -7)) return false;
  if (dayState(habit, logs?.get(date), date, today) !== "missed") return false;
  const start = weekStart(date);
  for (let day = start, i = 0; i < 7; day = addDays(day, 1), i++) if (logs?.get(day)?.is_joker) return false;
  return true;
}

export function jokerLeftThisWeek(habit: HabitLite, logs: Map<string, LogLite> | undefined, today: string) {
  if (kindOf(habit) === "avoid" || habit.joker_enabled === false) return false;
  const start = weekStart(today);
  for (let day = start, i = 0; i < 7; day = addDays(day, 1), i++) if (logs?.get(day)?.is_joker) return false;
  return true;
}

type Index = Map<string, Map<string, LogLite>>;
const rate = (done: number, expected: number) => (expected ? Math.round((done / expected) * 100) : null);

/** Last full ISO week against the one before: overall rate, best and weakest habit. */
export function weeklyReview(habits: HabitLite[], index: Index, today: string) {
  const start = addDays(weekStart(today), -7);
  const end = addDays(start, 6);
  const before = addDays(start, -7);
  let done = 0, expected = 0, doneBefore = 0, expectedBefore = 0;
  const perHabit = habits.map((habit) => {
    const week = tally(habit, index.get(habit.id), start, end, today);
    const previous = tally(habit, index.get(habit.id), before, addDays(start, -1), today);
    done += week.done; expected += week.expected; doneBefore += previous.done; expectedBefore += previous.expected;
    return { habit, ...week };
  }).filter((row) => row.expected > 0);
  if (!expected) return null;
  const sorted = [...perHabit].sort((a, b) => b.done / b.expected - a.done / a.expected);
  const weakest = sorted.at(-1)!;
  return {
    start, end,
    rate: rate(done, expected)!,
    delta: expectedBefore ? rate(done, expected)! - rate(doneBefore, expectedBefore)! : null,
    best: sorted[0] ? { name: sorted[0].habit.name, done: sorted[0].done, expected: sorted[0].expected } : null,
    weakest: weakest && weakest.done < weakest.expected && weakest !== sorted[0] ? { name: weakest.habit.name, done: weakest.done, expected: weakest.expected } : null,
  };
}

/** Figures for the last `days` days (since the fresh start at most) against the period before. */
export function periodStats(habits: HabitLite[], index: Index, today: string, days: number) {
  const from = addDays(today, 1 - days);
  const previousFrom = addDays(from, -days);
  let done = 0, expected = 0, doneBefore = 0, expectedBefore = 0;
  for (const habit of habits) {
    const now = tally(habit, index.get(habit.id), countedFrom(habit, from), today, today);
    const before = tally(habit, index.get(habit.id), countedFrom(habit, previousFrom), addDays(from, -1), today);
    done += now.done; expected += now.expected; doneBefore += before.done; expectedBefore += before.expected;
  }
  let perfectDays = 0;
  // "All done" is about every habit: with a partial fresh start, days when only some of them count are left out.
  const allCount = habits.reduce((latest, habit) => countedFrom(habit, latest), from);
  for (let date = allCount; date <= today; date = addDays(date, 1)) {
    const states = habits.map((habit) => dayState(habit, index.get(habit.id)?.get(date), date, today)).filter((state) => state !== "off" && !(state === "pending"));
    if (states.length && states.every((state) => state === "done")) perfectDays += 1;
  }
  const streaks = habits.map((habit) => ({ name: habit.name, value: currentStreak(habit, index.get(habit.id), today) })).sort((a, b) => b.value - a.value);
  const perHabit = habits.map((habit) => {
    const row = tally(habit, index.get(habit.id), countedFrom(habit, from), today, today);
    return { id: habit.id, name: habit.name, ...row, rate: rate(row.done, row.expected), streak: currentStreak(habit, index.get(habit.id), today) };
  });
  return {
    rate: rate(done, expected),
    delta: expectedBefore && expected ? rate(done, expected)! - rate(doneBefore, expectedBefore)! : null,
    perfectDays, done, expected,
    bestStreak: streaks[0] && streaks[0].value > 0 ? streaks[0] : null,
    perHabit,
  };
}

/** Share of scheduled habits done on each day of `month` (yyyy-MM, today's by default); null: nothing due, or future. */
export function monthShares(habits: HabitLite[], index: Index, today: string, month = today.slice(0, 7)) {
  const first = `${month}-01`;
  const days: { date: string; share: number | null }[] = [];
  for (let date = first; date.slice(0, 7) === month; date = addDays(date, 1)) {
    if (date > today) { days.push({ date, share: null }); continue; }
    // Today, habits still open count as not done yet: 2 of 8 done reads 25 %, not 100 %.
    const states = habits.map((habit) => dayState(habit, index.get(habit.id)?.get(date), date, today)).filter((state) => state !== "off" && state !== "joker");
    days.push({ date, share: states.length ? states.filter((state) => state === "done").length / states.length : null });
  }
  return { first, offset: isoWeekday(first) - 1, days };
}

/** Rate per ISO weekday over the last `days` days. */
export function weekdayRates(habits: HabitLite[], index: Index, today: string, days = 90) {
  const totals = Array.from({ length: 7 }, () => ({ done: 0, expected: 0 }));
  for (let date = addDays(today, 1 - days); date < today; date = addDays(date, 1)) {
    for (const habit of habits) {
      if (countedFrom(habit, date) !== date) continue;
      const state = dayState(habit, index.get(habit.id)?.get(date), date, today);
      if (state === "off" || state === "joker" || state === "pending") continue;
      totals[isoWeekday(date) - 1].expected += 1;
      if (state === "done") totals[isoWeekday(date) - 1].done += 1;
    }
  }
  return totals.map((row, i) => ({ day: i + 1, rate: rate(row.done, row.expected) }));
}

export type HabitBadge = { id: string; earned: boolean; progress: number; detail: string | null };

export function habitBadges(habits: HabitLite[], index: Index, today: string): HabitBadge[] {
  const longest = habits.map((habit) => ({ name: habit.name, value: longestStreak(habit, index.get(habit.id), today) })).sort((a, b) => b.value - a.value)[0];
  const best = longest?.value ?? 0;
  let checks = 0;
  for (const habit of habits) for (const log of index.get(habit.id)?.values() ?? []) if (logCountsAsDone(habit, log)) checks += 1;
  const perfect = (from: string, to: string) => {
    let any = false;
    for (let date = from; date <= to; date = addDays(date, 1)) {
      for (const habit of habits) {
        const state = dayState(habit, index.get(habit.id)?.get(date), date, today);
        if (state === "off" || state === "joker") continue;
        if (state !== "done") return false;
        any = true;
      }
    }
    return any;
  };
  // Back to the first habit: a badge, once earned, stays earned.
  const oldest = habits.reduce((first, habit) => (habit.created_at.slice(0, 10) < first ? habit.created_at.slice(0, 10) : first), today);
  let perfectWeek = false;
  for (let start = addDays(weekStart(today), -7); addDays(start, 6) >= oldest && !perfectWeek; start = addDays(start, -7)) perfectWeek = perfect(start, addDays(start, 6));
  let perfectMonth = false;
  let bestMonthShare = 0;
  for (let i = 1; !perfectMonth; i++) {
    const d = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i);
    const from = d.toISOString().slice(0, 10);
    const end = new Date(d); end.setUTCMonth(end.getUTCMonth() + 1); end.setUTCDate(0);
    const to = end.toISOString().slice(0, 10);
    if (to < oldest) break;
    perfectMonth = perfect(from, to);
  }
  const current = monthShares(habits, index, today).days.filter((day) => day.share !== null);
  if (current.length) bestMonthShare = current.filter((day) => day.share === 1).length / current.length;
  const streakBadge = (id: string, goal: number): HabitBadge => ({ id, earned: best >= goal, progress: Math.min(1, best / goal), detail: best >= goal ? longest!.name : null });
  return [
    streakBadge("streak7", 7),
    streakBadge("streak30", 30),
    streakBadge("streak100", 100),
    { id: "perfectWeek", earned: perfectWeek, progress: perfectWeek ? 1 : 0, detail: null },
    { id: "perfectMonth", earned: perfectMonth, progress: perfectMonth ? 1 : bestMonthShare, detail: null },
    { id: "checks100", earned: checks >= 100, progress: Math.min(1, checks / 100), detail: null },
  ];
}

/** Average mood on days a habit was kept against its other due days; at least 3 of each. */
export function moodEffects(habits: HabitLite[], index: Index, moods: { entry_date: string; mood_score: number }[], today: string) {
  const moodByDate = new Map(moods.map((mood) => [mood.entry_date, mood.mood_score]));
  return habits.map((habit) => {
    const yes: number[] = [];
    const no: number[] = [];
    for (const [date, score] of moodByDate) {
      const state = dayState(habit, index.get(habit.id)?.get(date), date, today);
      if (state === "done") yes.push(score);
      else if (state === "missed" || state === "slip" || state === "partial") no.push(score);
    }
    if (yes.length < 3 || no.length < 3) return null;
    const avg = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const withHabit = Math.round(avg(yes) * 10) / 10;
    const without = Math.round(avg(no) * 10) / 10;
    return { id: habit.id, name: habit.name, withHabit, without, diff: Math.round((withHabit - without) * 10) / 10 };
  }).filter((row): row is NonNullable<typeof row> => !!row).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

/**
 * Days a habit was really kept between two dates, whatever its kind: check-ins, counters at
 * their goal, or days without a slip. Lets older summaries keep working on a set of dates.
 */
export function keptDates(habit: HabitLite, logs: LogLite[], from: string, to: string, today: string) {
  const byDate = new Map(logs.filter((log) => log.habit_id === habit.id).map((log) => [log.log_date, log]));
  const dates = new Set<string>();
  const start = from > habit.created_at.slice(0, 10) ? from : habit.created_at.slice(0, 10);
  for (let date = start, guard = 0; date <= to && date <= today && guard < 4000; date = addDays(date, 1), guard++) {
    if (dayState(habit, byDate.get(date), date, today) === "done") dates.add(date);
  }
  return dates;
}
