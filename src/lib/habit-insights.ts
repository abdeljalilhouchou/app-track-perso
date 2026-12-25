import { eachDayOfInterval, format, getISODay } from "date-fns";

/** Success rate (0-100) over a date range, counting only days the habit was actually scheduled. */
export function successRate(
  loggedDates: Set<string>,
  scheduledDays: number[],
  start: Date,
  end: Date,
  /** A day off is left out, unless the habit was done anyway. */
  isOff?: (date: string) => boolean
): { rate: number; completed: number; expected: number } {
  if (start > end || scheduledDays.length === 0) return { rate: 0, completed: 0, expected: 0 };
  const days = eachDayOfInterval({ start, end });
  let expected = 0;
  let completed = 0;

  for (const day of days) {
    if (!scheduledDays.includes(getISODay(day))) continue;
    const date = format(day, "yyyy-MM-dd");
    const done = loggedDates.has(date);
    if (!done && isOff?.(date)) continue;
    expected += 1;
    if (done) completed += 1;
  }

  return { rate: expected > 0 ? Math.round((completed / expected) * 100) : 0, completed, expected };
}
