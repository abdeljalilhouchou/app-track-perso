"use client";

import { useLanguage } from "@/components/language-provider";
import { dayOffReason } from "@/lib/days-off";
import { formatLocalizedDate } from "@/lib/format-date";
import { isFlexible, type HabitLite } from "@/lib/habits-v2";

/** The words shared by the days off screens: a date, a streak, why a day is off. */
export function useDaysOffText() {
  const { t, language } = useLanguage();
  const o = (key: string, vars?: Record<string, string | number>) => t(`daysOff.${key}`, vars);
  // French writes the first of the month "1er".
  const dated = (date: string, options: Intl.DateTimeFormatOptions) => {
    const text = formatLocalizedDate(date, language, { ...options, numberingSystem: "latn" });
    return language === "fr" ? text.replace(/(^|\s)1(?=\s)/, "$11er") : text;
  };
  const long = (date: string) => dated(date, { weekday: "long", day: "numeric", month: "long" });
  const short = (date: string) => dated(date, { day: "numeric", month: "short" });
  const streak = (habit: HabitLite, value: number) => t(`habits.detail.${isFlexible(habit) ? "weeks" : "days"}.${value === 1 ? "one" : "many"}`, { count: value });
  const reason = (habit: HabitLite, date: string) => {
    const why = dayOffReason(habit, date);
    return why && why !== "day" ? ("holiday" in why ? o(`holidays.${why.holiday}`) : why.name) : o("single");
  };
  return { t, o, dated, long, short, streak, reason };
}
