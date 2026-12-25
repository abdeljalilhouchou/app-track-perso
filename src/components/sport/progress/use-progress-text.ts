"use client";

import { parseISO } from "date-fns";
import { useLanguage } from "@/components/language-provider";
import { formatClock } from "@/components/sport/running/format";
import { formatLocalizedDate, formatLocalizedNumber } from "@/lib/format-date";
import { weekdaySlug } from "@/lib/habit-categories";
import type { TrendUnit } from "@/lib/sport-progress";

export type SportKind = "strength" | "calisthenics" | "running";
export type Noun = "sessions" | "runs" | "sets" | "records" | "weeks" | "days" | "reps";
type Vars = Record<string, string | number>;

/** The texts and formats every part of the sport progress tabs shares. */
export function useProgressText() {
  const { t, language } = useLanguage();
  const p = (key: string, vars?: Vars) => t(`sport.progressUi.${key}`, vars);
  // "95 kg" would be read "kg 95" inside an Arabic sentence.
  // A value stays in one piece at the end of a line.
  const ltr = (text: string) => { const whole = text.replace(/ /g, "\u00a0"); return language === "ar" ? `\u2066${whole}\u2069` : whole; };
  const n = (value: number, digits = 1) => formatLocalizedNumber(value, language, digits);
  const date = (value: string, options: Intl.DateTimeFormatOptions) => formatLocalizedDate(value, language, { ...options, numberingSystem: "latn" });
  const form = (count: number) => (language === "ar" ? (count === 0 || (count >= 2 && count <= 10) ? "many" : "one") : count === 1 || (language === "fr" && count < 2) ? "one" : "many");
  const noun = (key: Noun, count: number) => p(`noun.${key}.${form(count)}`);
  const counted = (key: Noun, count: number) => `${n(count, 0)}\u00a0${noun(key, count)}`;
  const otherYear = (value: string) => value.slice(0, 4) !== String(new Date().getFullYear());
  /** "58 min", then "1 h 21", and "32 h" past ten hours. */
  const duration = (seconds: number) => {
    const minutes = Math.round(seconds / 60);
    return ltr(minutes < 60 ? `${minutes} min` : minutes < 600 ? `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}` : `${n(minutes / 60, 0)} h`);
  };
  /** "45 s", then "1:45", then hours. */
  const held = (seconds: number) => (seconds < 60 ? ltr(`${Math.round(seconds)} s`) : seconds < 3600 ? ltr(formatClock(seconds)) : duration(seconds));
  return {
    t, p, n, ltr, date, noun, counted, held, duration,
    signed: (value: number, text: string) => ltr(`${value > 0 ? "+" : "−"}${text}`),
    measure: (value: number, unit: TrendUnit) => (unit === "kg" ? ltr(`${n(value, 2)} kg`) : unit === "s" ? held(value) : counted("reps", value)),
    day: (value: string) => date(value, { day: "numeric", month: "short", ...(otherYear(value) && { year: "numeric" }) }),
    inMonth: (value: string) => p("marks.inMonth", { month: date(value, { month: "long", ...(otherYear(value) && { year: "numeric" }) }) }),
    monthName: (value: string) => date(value, { month: "long", ...(otherYear(value) && { year: "numeric" }) }),
    /** "9 au 15 nov.": the month once when it is the same. */
    span: (from: string, to: string) => {
      const sameMonth = from.slice(0, 7) === to.slice(0, 7);
      const short: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
      const only = (value: string) => String(parseISO(value).getDate());
      if (!sameMonth) return p("span", { from: date(from, short), to: date(to, short) });
      return language === "en" ? p("span", { from: date(from, short), to: only(to) }) : p("span", { from: only(from), to: date(to, short) });
    },
    weekday: (day: number) => t(`habits.weekdaysLong.${weekdaySlug(day)}`),
    ordinal: (place: number) => {
      if (language === "fr") return place === 1 ? "1re" : `${place}e`;
      if (language === "ar") return String(place);
      return `${place}${{ one: "st", two: "nd", few: "rd", other: "th", many: "th", zero: "th" }[new Intl.PluralRules("en", { type: "ordinal" }).select(place)]}`;
    },
    list: (items: string[]) => new Intl.ListFormat(language, { type: "conjunction" }).format(items),
  };
}
