import { useMemo } from "react";
import { useLanguage } from "@/components/language-provider";
import { formatMoney, isCurrency } from "@/lib/budget";
import { formatLocalizedDate, formatLocalizedNumber } from "@/lib/format-date";
import { advice, camps, daysBetween, isLate, isStepped, nextCamp, pace, progress, weekCamp, type Advice, type Camp, type Goal, type GoalColor, type Pace } from "@/lib/goals";
import { weekStart } from "@/lib/habits-v2";
import type { Language } from "@/lib/language";
import type { IconName } from "@/lib/icon-names";

export const COLOR_OF: Record<GoalColor, string> = { amber: "var(--mood)", green: "var(--sport)", rose: "var(--go-rose)", blue: "var(--water)", violet: "var(--habit)" };
export const PACE_ICON: Record<Pace["key"], IconName> = { reached: "confetti", starting: "play", onTime: "check", ahead: "arrow-up-right", late: "clock", overdue: "clock" };

type Translate = (path: string, vars?: Record<string, string | number>) => string;
type Measure = Pick<Goal, "kind" | "unit" | "currency">;

/** Every sentence about goals, in the person's language. */
export function goalText(t: Translate, language: Language) {
  const g: Translate = (key, vars) => t(`goals.${key}`, vars);
  const rules = new Intl.PluralRules(language), number = (value: number, digits = 2) => formatLocalizedNumber(value, language, digits);
  /** A sentence that depends on a count. */
  const count = (key: string, n: number, vars?: Record<string, string | number>) => g(`${key}.${rules.select(n)}`, { n: number(n), ...vars });
  const day = (date: string, today: string, short = false) => formatLocalizedDate(date, language, { day: "numeric", month: short ? "short" : "long", ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) });
  const days = (n: number) => count("days", n);
  /** A figure with its unit: "750 €", "8,5 km", "25 jours", "3 livres". */
  const amount = ({ kind, unit, currency }: Measure, value: number) => {
    if (kind === "savings") return isCurrency(currency) ? formatMoney(value, currency, language, { decimals: !Number.isInteger(value) }) : number(value);
    if (kind === "run") return g("km", { n: number(value) });
    if (kind === "habit") return days(value);
    return unit ? `${number(value)} ${unit}` : number(value);
  };
  const camp = (goal: Measure, item: Camp) => item.text ?? amount(goal, item.value ?? 0);
  const paceText = (now: Pace) => (now.key === "ahead" || now.key === "late" || now.key === "overdue" ? count(`pace.${now.key}`, Math.abs(now.days)) : g(`pace.${now.key}`));
  const adviceText = (measure: Measure, what: Advice, today: string): string => {
    switch (what.key) {
      case "eta": return g("advice.eta", { date: day(what.date, today) });
      case "steps": return g("advice.steps", { steps: count("steps", what.n), days: days(what.days) });
      case "run": return g("advice.run", { km: amount(measure, what.n), days: days(what.days) });
      case "tooMany": return g("advice.tooMany", { left: days(what.n), days: days(what.days) });
      case "perWeek": case "perMonth": return g(`advice.${what.key}`, { amount: amount(measure, what.n) });
      case "everyDays": return count("advice.everyDays", what.n);
      default: return g(`advice.${what.key}`);
    }
  };
  /** What the goal needs, with a word of comfort when it is late but still within reach. */
  const need = (goal: Goal, today: string) => {
    const what = advice(goal, today), text = adviceText(goal, what, today);
    return isLate(pace(goal, today)) && what.key !== "overdue" && what.key !== "tooMany" && what.key !== "everyDay" ? `${g("advice.lateButOk")} ${text}` : text;
  };
  /** The line under a goal's name: the camp aimed at this week, else the next one. */
  const nextLine = (goal: Goal, today: string) => {
    const aimed = weekCamp(goal, weekStart(today)), next = nextCamp(goal);
    return !next ? g("list.top") : aimed && !aimed.done ? g("list.weekCamp", { camp: camp(goal, aimed) }) : g("list.camp", { camp: camp(goal, next) });
  };
  const climbed = (goal: Goal, until: string) => days(Math.max(1, daysBetween(goal.startedOn, until)));
  return { g, t, count, number, day, days, amount, camp, paceText, adviceText, need, nextLine, climbed, share: (goal: Goal) => number(Math.floor(progress(goal) * 100), 0), error: (code: string) => g(`errors.${["name", "steps", "target", "source", "due", "already", "limit", "weekLimit", "schema", "auth", "offline"].includes(code) ? code : "generic"}`) };
}
export type GoalText = ReturnType<typeof goalText>;
export function useGoalText(): GoalText & { language: Language } {
  const { t, language } = useLanguage();
  return useMemo(() => ({ ...goalText(t, language), language }), [t, language]);
}

/** What the mountains need to know about a goal. */
export const climbOf = (goal: Goal, today: string) => ({ id: goal.id, peak: goal.peak, color: COLOR_OF[goal.color], share: progress(goal), late: goal.status === "active" && isLate(pace(goal, today)), camps: camps(goal).map((item) => item.share) });
/** The steps in the order they were written; the other goals follow their camps. */
export const listOf = (goal: Goal): Camp[] => (isStepped(goal) ? goal.steps.map((step) => ({ key: step.id, value: null, text: step.text, share: 0, done: goal.status === "reached" || step.done })) : camps(goal));
