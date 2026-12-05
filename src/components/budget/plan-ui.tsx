"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLanguage } from "@/components/language-provider";
import { Amount } from "@/components/budget/bank-card";
import { CATEGORY_COLORS } from "@/components/budget/category-ui";
export { CategoryGlyph, CategoryIcon } from "@/components/budget/category-ui";
import { formatMoney, type Account, type BudgetSettings, type Currency, type Movement } from "@/lib/budget";
import { budgetAlerts, monthBudgets, type BudgetAlert, type BudgetRow, type BudgetStatus } from "@/lib/budget-plan";
import type { PlanData } from "@/lib/budget-data";

export const STATUS_COLOR: Record<BudgetStatus, string> = { ok: "#34d399", fast: "#fbbf24", near: "#fb923c", over: "#fb7185" };

/** The month's budget rows and alerts, recomputed when the data changes. */
export function useBudgetRows(plan: PlanData | null, movements: Movement[], accounts: Account[], settings: BudgetSettings, month: string, today: string) {
  return useMemo(() => {
    if (!plan) return { rows: [] as BudgetRow[], alerts: [] as BudgetAlert[] };
    const rows = monthBudgets(plan.limits, plan.moves, movements, accounts, month, today, settings.currency, settings.rates);
    return { rows, alerts: month === today.slice(0, 7) ? budgetAlerts(rows) : [] };
  }, [plan, movements, accounts, settings, month, today]);
}

export function useMonthLabel() {
  const { language } = useLanguage();
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR";
  return useMemo(() => {
    const long = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", numberingSystem: "latn" });
    const short = new Intl.DateTimeFormat(locale, { month: "long", numberingSystem: "latn" });
    const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", numberingSystem: "latn" });
    const at = (month: string) => new Date(`${month}-15T12:00:00`);
    return {
      long: (month: string) => { const text = long.format(at(month)); return text.charAt(0).toUpperCase() + text.slice(1); },
      short: (month: string) => short.format(at(month)),
      day: (iso: string) => day.format(new Date(`${iso}T12:00:00`)),
    };
  }, [locale]);
}

/** A sentence with its `{value}` in bold. */
export function Bold({ text, value, className }: { text: (value: string) => string; value: string; className?: string }) {
  const [before, after] = text("{{v}}").split("{{v}}");
  return <>{before}<b className={className}>{value}</b>{after}</>;
}

/** A whole number that counts up from 0 as its ring fills (at once when motion is reduced). */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const start = performance.now() + (still ? 0 : 200);
    const duration = still ? 0 : 1300;
    const step = (now: number) => {
      const progress = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <><span aria-hidden>{shown}{suffix}</span><span className="sr-only">{value}{suffix}</span></>;
}

/** A ring that fills to `share` (over 100 % it turns red and stays full). */
export function Ring({ share, size = 132, stroke = 12, color, children }: { share: number; size?: number; stroke?: number; color: string; children?: React.ReactNode }) {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const filled = Math.min(1, Math.max(0, share)) * length;
  return <div className="relative shrink-0" style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${filled} ${length}`} className="bk-ring-fill" style={{ ["--len" as string]: `${length}` } as CSSProperties} />
    </svg>
    <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
  </div>;
}

/** One budget as a line: name, spent / amount, a bar coloured by its status. */
export function BudgetBar({ row, currency, hidden, index = 0 }: { row: BudgetRow; currency: Currency; hidden: boolean; index?: number }) {
  const { t, language } = useLanguage();
  const money = (value: number) => formatMoney(value, currency, language, { decimals: false, symbol: false });
  const tint = CATEGORY_COLORS[row.category] ?? "#818cf8";
  // Fine: the category's own colour. Close to the limit: amber. Over: orange to red, with a glow.
  const fill = row.status === "over" ? "linear-gradient(90deg, #fb923c, #f43f5e)" : row.status === "ok" ? `linear-gradient(90deg, color-mix(in srgb, ${tint} 55%, #fff), ${tint})` : "linear-gradient(90deg, #fde68a, #f59e0b)";
  return <span className="block w-full">
    <span className="flex items-baseline justify-between gap-2">
      <span className="truncate text-[14px] font-semibold">{t(`budget.categories.${row.category}`)}</span>
      {row.status === "over"
        ? <Amount hidden={hidden} className="bk-hot-text shrink-0 text-[13px] font-bold">{money(row.spent)} / {money(row.amount)} · +{money(row.spent - row.amount)}</Amount>
        : <Amount hidden={hidden} className="shrink-0 text-[13px] text-foreground-muted"><b className={row.status === "ok" ? "text-foreground" : "bk-warn-text"}>{money(row.spent)}</b> / {money(row.amount)}</Amount>}
    </span>
    <span className="mt-[7px] block h-1.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
      <span className="bk-grow block h-full rounded-full" style={{ width: `${Math.min(100, row.share * 100)}%`, background: fill, boxShadow: row.status === "over" ? "0 0 10px rgba(244,63,94,.55)" : undefined, ["--i" as string]: index } as CSSProperties} />
    </span>
  </span>;
}

/** An alert written out: what happened and what to do. */
export function AlertCard({ alert, currency, hidden }: { alert: BudgetAlert; currency: Currency; hidden: boolean }) {
  const { t, language } = useLanguage();
  const money = (value: number) => hidden ? "•••" : formatMoney(value, currency, language, { decimals: false });
  const name = t(`budget.categories.${alert.category}`);
  const tone = alert.kind === "over" ? "#fb7185" : alert.kind === "level" ? "#fb923c" : "#fbbf24";
  const [title, text] = alert.kind === "over"
    ? [t("budgetPlan.alert.over", { name }), t("budgetPlan.alert.overText", { over: money(alert.over), days: alert.daysLeft })]
    : alert.kind === "level"
      ? [t("budgetPlan.alert.level", { name, level: alert.level }), t("budgetPlan.alert.levelText", { left: money(alert.left), days: alert.daysLeft, perDay: money(alert.perDay) })]
      : [t("budgetPlan.alert.pace", { name }), t("budgetPlan.alert.paceText", { extra: money(alert.extra) })];
  return <div className="bk-in flex items-start gap-3 rounded-2xl border p-3.5" style={{ borderColor: `color-mix(in srgb, ${tone} 35%, var(--border))`, background: `color-mix(in srgb, ${tone} 8%, var(--surface))` }} role="status" data-budget-alert={alert.kind}>
    <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${alert.kind === "pace" ? "bk-zap" : "bk-shake"}`} style={{ background: `color-mix(in srgb, ${tone} 20%, transparent)`, color: tone }} aria-hidden>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">{alert.kind === "pace" ? <path d="M13 2L4 14h7l-1 8 9-12h-7z" /> : <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>}</svg>
    </span>
    <span className="min-w-0">
      <span className="block text-[14.5px] font-bold">{title}</span>
      <span className="block text-[13px] leading-snug text-foreground-muted">{text}</span>
    </span>
  </div>;
}
