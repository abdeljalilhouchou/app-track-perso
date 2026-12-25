import { addDays, format, startOfWeek, subWeeks } from "date-fns";

/** Records beaten, and the last twelve weeks of regularity. */

export type ProgressSession = { date: string; topWeight: number; est1RM: number };

const key = (date: Date) => format(date, "yyyy-MM-dd");

/** Sessions of an exercise that beat every earlier top load (the very first one never counts). */
export function recordDates(sessions: ProgressSession[]) {
  const dates: string[] = [];
  let best = 0;
  sessions.forEach((session, index) => {
    if (index > 0 && session.topWeight > best && best > 0) dates.push(session.date);
    best = Math.max(best, session.topWeight);
  });
  return dates;
}

/** Twelve weeks × seven days of sessions (oldest week first), and the weeks reaching the goal. */
export function regularity(dates: string[], weeklyGoal: number, now = new Date()) {
  const counts = new Map<string, number>();
  for (const date of dates) counts.set(date, (counts.get(date) ?? 0) + 1);
  const firstWeek = subWeeks(startOfWeek(now, { weekStartsOn: 1 }), 11);
  const today = key(now);
  const weeks = Array.from({ length: 12 }, (_, week) => {
    const days = Array.from({ length: 7 }, (_, day) => {
      const date = key(addDays(firstWeek, week * 7 + day));
      return { date, count: counts.get(date) ?? 0, future: date > today };
    });
    return { start: days[0].date, days, total: days.reduce((sum, day) => sum + day.count, 0) };
  });
  const total = weeks.reduce((sum, week) => sum + week.total, 0);
  // The current week counts once it has reached the goal.
  const goalWeeks = weeks.filter((week) => week.total >= weeklyGoal).length;
  // Weeks in a row reaching the goal, ending with this week when it is already reached, else last week.
  let streak = 0;
  for (let index = weeks[11].total >= weeklyGoal ? 11 : 10; index >= 0 && weeks[index].total >= weeklyGoal; index -= 1) streak += 1;
  // The average leaves out the current, unfinished week.
  const average = Math.round((weeks.slice(0, 11).reduce((sum, week) => sum + week.total, 0) / 11) * 10) / 10;
  return { weeks, total, goalWeeks, streak, average };
}
