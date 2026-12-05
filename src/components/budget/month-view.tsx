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
import { fixedOfMonth } from "@/lib/budget-more";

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
  const bare = (value: number) => formatMoney(value, settings.currency, language, { decimals: false, symbol: false });
  const current = month === today.slice(0, 7);
  const budgeted = new Set(rows.map((row) => row.category));
  const outside = Object.entries(spentByCategory(movements, accounts, month, settings.currency, settings.rates)).filter(([category]) => !budgeted.has(category)).reduce((sum, [, value]) => sum + value, 0);
  const saved = savedInMonth(movements, accounts, month, settings.currency, settings.rates);
  const planned = (plan?.plans ?? []).filter((item) => item.start_on.slice(0, 7) <= month && (!item.end_on || item.end_on.slice(0, 7) >= month)).reduce((sum, item) => sum + item.amount, 0);
  const fixed = plan?.fixed?.length ? fixedOfMonth(plan.fixed, movements, accounts, month, today, settings.currency, settings.rates) : null;
  const ringColor = totals.share > 1 ? STATUS_COLOR.over : totals.share >= 0.8 ? STATUS_COLOR.near : "#818cf8";
  const sectionTitle = "text-xs font-bold uppercase tracking-[.1em] text-foreground-muted";
  const arrow = "grid h-11 w-11 shrink-0 place-items-center text-foreground-muted transition hover:text-foreground";
  const chevron = (d: string) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d={d} /></svg>;

  return <div className="budget-page mx-auto max-w-xl space-y-4" data-budget-month={month}>
    <div className="bk-in flex items-center justify-between gap-2" style={{ ["--i" as string]: 0 } as CSSProperties}>
      <Link href="/budget" aria-label={t("budget.wallet")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-foreground transition hover:bg-surface-muted" data-budget-month-back>{chevron("M15 5l-7 7 7 7")}</Link>
      <span className="flex min-w-0 items-center">
        <Link href={`/budget/mois?m=${shiftMonth(month, -1)}`} aria-label={p("month.previous")} className={arrow} data-budget-month-prev>{chevron("M15 5l-7 7 7 7")}</Link>
        <h1 className="min-w-[124px] truncate text-center text-[17px] font-bold">{label.long(month)}</h1>
        <Link href={`/budget/mois?m=${shiftMonth(month, 1)}`} aria-label={p("month.next")} className={arrow} data-budget-month-next>{chevron("M9 5l7 7-7 7")}</Link>
      </span>
      <EyeButton hidden={hidden} onToggle={toggleHidden} />
    </div>

    <div key={month} className="space-y-4">
    {!plan && <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-budget-plan-schema>{p("schema")}</p>}

    {plan && rows.length > 0 && <section className="bk-in bk-hero flex items-center gap-[18px] rounded-[24px] p-[18px]" style={{ ["--i" as string]: 1 } as CSSProperties} aria-label={p("month.left")} data-budget-month-hero>
      <Ring key={month} share={totals.share} size={104} stroke={9} color={ringColor}>
        <span><span className="block text-[20px] font-bold leading-none"><CountUp key={month} value={Math.round(totals.share * 100)} suffix="%" /></span><span className="mt-1 block text-[9.5px] text-foreground-muted">{p("month.used")}</span></span>
      </Ring>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-foreground-muted">{p("month.left")}</p>
        <Amount hidden={hidden} className={`mt-0.5 block whitespace-nowrap text-[30px] font-bold leading-tight tracking-tight ${totals.left < 0 ? "bk-out-text" : ""}`}>
          <Odometer key={month} text={formatMoney(totals.left, settings.currency, language, { decimals: false, symbol: false })} /><span className="text-[15px] font-semibold text-foreground-muted"> {settings.currency}</span>
        </Amount>
        {current
          ? !hidden && totals.left > 0 && <p className="bk-pill mt-1.5" data-budget-month-perday>{p("month.perDay", { value: money(totals.perDay), day: daysInMonth(month) })}</p>
          : month < today.slice(0, 7) && <p className="mt-1.5 text-xs text-foreground-muted">{p("month.ended")}</p>}
        <Amount hidden={hidden} className="mt-1.5 block text-xs text-foreground-muted">{money(totals.spent)} / {money(totals.amount)}</Amount>
      </div>
    </section>}

    {current && plan && rows.length > 0 && <section className="space-y-2" aria-labelledby="budget-alerts">
      <h2 id="budget-alerts" className={sectionTitle}>{p("month.alerts")}</h2>
      {alerts.length ? alerts.map((alert) => <AlertCard key={`${alert.kind}-${alert.category}`} alert={alert} currency={settings.currency} hidden={hidden} />)
        : <p className="rounded-2xl border border-border bg-surface p-3.5 text-sm text-foreground-muted" data-budget-no-alerts>{p("month.noAlerts")}</p>}
    </section>}

    {plan && <section className="bk-in rounded-[22px] border border-border bg-surface p-2" style={{ ["--i" as string]: 2 } as CSSProperties} aria-labelledby="budget-categories">
      <div className="flex items-center justify-between px-2 pb-1 pt-2">
        <h2 id="budget-categories" className={sectionTitle}>{p("month.categories")}</h2>
        <Link href="/budget/budgets/nouveau" className="bk-indigo-text inline-flex min-h-8 items-center rounded-full border border-[#a5b4fc]/45 px-2.5 text-xs font-bold" data-budget-add-limit>{p("month.addBudget")}</Link>
      </div>
      {rows.length === 0
        ? <div className="px-3 pb-4 pt-2 text-center" data-budget-no-limits>
            <p className="font-semibold">{p("month.noneTitle")}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-foreground-muted">{p("month.noneText")}</p>
          </div>
        : <ul>{rows.map((row, index) => <li key={row.category}>
            <Link href={`/budget/budgets/${row.category}${current ? "" : `?m=${month}`}`} className="bk-in flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-surface-muted" style={{ ["--i" as string]: index } as CSSProperties} data-budget-limit-row={row.category}>
              <CategoryIcon category={row.category} size={36} />
              <BudgetBar row={row} currency={settings.currency} hidden={hidden} index={index} />
            </Link>
          </li>)}</ul>}
      {outside > 0 && <Amount hidden={hidden} className="block px-3 pb-3 text-xs text-foreground-muted">{p("month.unbudgeted", { value: money(outside) })}</Amount>}
    </section>}

    {fixed && <Link href="/budget/fixes" className="bk-in flex items-center gap-3.5 rounded-[20px] border border-[#facc15]/30 px-4 py-3.5 transition hover:brightness-110" style={{ ["--i" as string]: 3, background: "linear-gradient(135deg, rgba(250,204,21,.14), transparent 70%), var(--surface)" } as CSSProperties} data-budget-month-fixed>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#facc15]/18 text-[#ca8a04]" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="M9 7h6M9 11h6" /></svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-bold">{t("budgetMore.fixed.monthCard")}</span>
        <Amount hidden={hidden} className="block truncate text-xs text-foreground-muted">{fixed.paidCount === fixed.count ? t("budgetMore.fixed.monthCardDone") : t("budgetMore.fixed.monthCardText", { paid: fixed.paidCount, count: fixed.count, left: money(fixed.left) })}</Amount>
      </span>
      <span className="flex shrink-0 gap-[3px]" aria-hidden>{fixed.items.slice(0, 8).map((item, index) => <span key={item.template.id} className="bk-pop-in h-2.5 w-2.5 rounded-full" style={{ ["--i" as string]: index, background: item.status === "paid" ? "#34d399" : item.status === "late" ? "#fb7185" : "color-mix(in srgb, var(--foreground) 18%, transparent)" } as CSSProperties} />)}</span>
      <span aria-hidden className="text-foreground-muted rtl:rotate-180">›</span>
    </Link>}

    {(saved > 0 || planned > 0) && <section className="bk-in bk-save-card rounded-[20px] px-4 py-3.5" style={{ ["--i" as string]: 3 } as CSSProperties} aria-label={p("month.savings")} data-budget-month-savings>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[14.5px] font-bold">{p("month.savings")}</p>
        <Amount hidden={hidden} className="bk-in-text text-[15px] font-bold">{planned > 0 ? p("month.savingsOf", { saved: bare(saved), planned: bare(planned) }) : money(saved)}</Amount>
      </div>
      {planned > 0 && <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-black/20" aria-hidden><span className="bk-grow block h-full rounded-full bg-[#34d399]" style={{ width: `${Math.min(100, (saved / planned) * 100)}%` }} /></span>}
    </section>}

    <Link href={`/budget/statistiques${current ? "" : `?m=${month}`}`} className="bk-in flex min-h-12 items-center justify-between gap-3 rounded-[18px] border border-border bg-surface px-4 text-sm font-bold transition hover:bg-surface-muted" style={{ ["--i" as string]: 4 } as CSSProperties} data-budget-month-stats>
      <span className="flex items-center gap-2.5"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>{t("budget.stats.entry")}</span>
      <span aria-hidden className="text-foreground-muted rtl:rotate-180">›</span>
    </Link>
    </div>
  </div>;
}
