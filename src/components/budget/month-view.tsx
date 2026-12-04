"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { EyeButton, Odometer } from "@/components/budget/wallet-view";
import { AlertCard, BudgetBar, CategoryIcon, CountUp, Ring, STATUS_COLOR, useBudgetRows, useMonthLabel } from "@/components/budget/plan-ui";
import { useLocalToday } from "@/lib/offline/outbox";
import { formatMoney, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { daysInMonth, monthTotals, savedInMonth, shiftMonth, spentByCategory } from "@/lib/budget-plan";
import type { PlanData } from "@/lib/budget-data";

/** "This month": the month's budgets, what is left per day, alerts, and what went into savings. */
export function MonthView({ settings, accounts, movements, plan, month: chosen, serverToday }: {
  settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan: PlanData | null; month: string | null; serverToday: string;
}) {
  const { t, language } = useLanguage();
  const p = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.${key}`, vars);
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const month = chosen ?? today.slice(0, 7);
  const label = useMonthLabel();
  const { rows, alerts } = useBudgetRows(plan, movements, accounts, settings, month, today);
  const totals = monthTotals(rows);
  const money = (value: number, decimals = false) => formatMoney(value, settings.currency, language, { decimals });
  const current = month === today.slice(0, 7);
  const budgeted = new Set(rows.map((row) => row.category));
  const outside = Object.entries(spentByCategory(movements, accounts, month, settings.currency, settings.rates)).filter(([category]) => !budgeted.has(category)).reduce((sum, [, value]) => sum + value, 0);
  const saved = savedInMonth(movements, accounts, month, settings.currency, settings.rates);
  const planned = (plan?.plans ?? []).filter((item) => item.start_on.slice(0, 7) <= month && (!item.end_on || item.end_on.slice(0, 7) >= month)).reduce((sum, item) => sum + item.amount, 0);
  const ringColor = totals.share > 1 ? STATUS_COLOR.over : totals.share >= 0.8 ? STATUS_COLOR.near : "#818cf8";
  const sectionTitle = "text-xs font-bold uppercase tracking-[.1em] text-foreground-muted";
  const arrow = "grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-lg text-foreground-muted transition hover:text-foreground";

  return <div className="budget-page mx-auto max-w-xl space-y-5" data-budget-month={month}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Link href="/budget" className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent"><span aria-hidden className="rtl:rotate-180">‹</span>{t("budget.wallet")}</Link>
        <h1 className="text-2xl font-semibold tracking-tight">{label.long(month)}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-2">
        <Link href={`/budget/mois?m=${shiftMonth(month, -1)}`} aria-label={p("month.previous")} className={arrow} data-budget-month-prev><span className="rtl:rotate-180">‹</span></Link>
        <Link href={`/budget/mois?m=${shiftMonth(month, 1)}`} aria-label={p("month.next")} className={arrow} data-budget-month-next><span className="rtl:rotate-180">›</span></Link>
        <EyeButton hidden={hidden} onToggle={toggleHidden} />
      </div>
    </div>

    <div key={month} className="space-y-5">
    {!plan && <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-budget-plan-schema>{p("schema")}</p>}

    {plan && rows.length > 0 && <section className="bk-in flex items-center gap-5 rounded-[26px] border border-border bg-surface p-5" aria-label={p("month.left")}>
      <Ring key={month} share={totals.share} color={ringColor}>
        <span><span className="block text-[26px] font-black leading-none"><CountUp key={month} value={Math.round(totals.share * 100)} suffix="%" /></span><span className="mt-1 block text-[11px] text-foreground-muted">{p("month.used")}</span></span>
      </Ring>
      <div className="min-w-0">
        <p className="text-sm text-foreground-muted">{p("month.left")}</p>
        <Amount hidden={hidden} className={`block whitespace-nowrap text-[28px] font-bold leading-tight ${totals.left < 0 ? "bk-out-text" : ""}`}><Odometer key={month} text={money(totals.left)} /></Amount>
        <p className="mt-1 text-xs text-foreground-muted">{current
          ? hidden ? "•••" : p("month.perDay", { value: money(totals.perDay), day: daysInMonth(month) })
          : month < today.slice(0, 7) ? p("month.ended") : ""}</p>
        <Amount hidden={hidden} className="mt-1 block text-xs text-foreground-muted">{money(totals.spent)} / {money(totals.amount)}</Amount>
      </div>
    </section>}

    {current && plan && rows.length > 0 && <section className="space-y-2" aria-labelledby="budget-alerts">
      <h2 id="budget-alerts" className={sectionTitle}>{p("month.alerts")}</h2>
      {alerts.length ? alerts.map((alert) => <AlertCard key={`${alert.kind}-${alert.category}`} alert={alert} currency={settings.currency} hidden={hidden} />)
        : <p className="rounded-2xl border border-border bg-surface p-3.5 text-sm text-foreground-muted" data-budget-no-alerts>{p("month.noAlerts")}</p>}
    </section>}

    {plan && <section className="rounded-[22px] border border-border bg-surface p-2" aria-labelledby="budget-categories">
      <div className="flex items-center justify-between px-2 pb-1 pt-2">
        <h2 id="budget-categories" className={sectionTitle}>{p("month.categories")}</h2>
        <Link href="/budget/budgets/nouveau" className="inline-flex min-h-9 items-center rounded-full bg-accent-soft px-3 text-xs font-bold text-accent" data-budget-add-limit>{p("month.addBudget")}</Link>
      </div>
      {rows.length === 0
        ? <div className="px-3 pb-4 pt-2 text-center" data-budget-no-limits>
            <p className="font-semibold">{p("month.noneTitle")}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-foreground-muted">{p("month.noneText")}</p>
          </div>
        : <ul>{rows.map((row, index) => <li key={row.category}>
            <Link href={`/budget/budgets/${row.category}${current ? "" : `?m=${month}`}`} className="bk-in flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-surface-muted" style={{ ["--i" as string]: index } as CSSProperties} data-budget-limit-row={row.category}>
              <CategoryIcon category={row.category} />
              <BudgetBar row={row} currency={settings.currency} hidden={hidden} index={index} />
            </Link>
          </li>)}</ul>}
      {outside > 0 && <Amount hidden={hidden} className="block px-3 pb-3 text-xs text-foreground-muted">{p("month.unbudgeted", { value: money(outside) })}</Amount>}
    </section>}

    {(saved > 0 || planned > 0) && <section className="rounded-[22px] border border-border bg-surface p-4" aria-label={p("month.savings")}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold">{p("month.savings")}</p>
        <Amount hidden={hidden} className="text-sm text-foreground-muted">{planned > 0 ? p("month.savingsOf", { saved: money(saved), planned: money(planned) }) : money(saved)}</Amount>
      </div>
      {planned > 0 && <span className="mt-2 block h-2.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden><span className="bk-grow block h-full rounded-full bg-[#34d399]" style={{ width: `${Math.min(100, (saved / planned) * 100)}%` }} /></span>}
    </section>}
    </div>
  </div>;
}
