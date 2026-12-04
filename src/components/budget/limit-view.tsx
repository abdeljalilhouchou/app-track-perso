"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { MovementRow, useDayLabel } from "@/components/budget/movement-list";
import { EyeButton, Odometer } from "@/components/budget/wallet-view";
import { CountUp, Ring, STATUS_COLOR, useBudgetRows, useMonthLabel } from "@/components/budget/plan-ui";
import { useLocalToday } from "@/lib/offline/outbox";
import { convert, formatMoney, sortMovements, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { daysElapsed, daysInMonth } from "@/lib/budget-plan";
import type { PlanData } from "@/lib/budget-data";

/** Spent day by day against the straight line that would land exactly on the budget. */
function PaceChart({ daily, amount, elapsed, color, labels }: { daily: number[]; amount: number; elapsed: number; color: string; labels: { real: string; ideal: string; today: string } }) {
  const width = 320, height = 120, days = daily.length;
  const cumulative = daily.reduce<number[]>((list, value) => [...list, (list.at(-1) ?? 0) + value], []);
  const top = Math.max(amount, ...cumulative) * 1.1 || 1;
  const x = (day: number) => (day / days) * width;
  const y = (value: number) => height - (value / top) * height;
  const real = cumulative.slice(0, Math.max(1, elapsed)).map((value, index) => `${index ? "L" : "M"}${x(index + 1).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
  return <div>
    <svg viewBox={`0 0 ${width} ${height}`} className="h-[120px] w-full overflow-visible" preserveAspectRatio="none" aria-hidden>
      <line x1="0" x2={width} y1={y(amount)} y2={y(amount)} stroke="var(--border)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
      <path d={`M0 ${height} L${width} ${y(amount)}`} fill="none" stroke="var(--foreground-muted)" strokeOpacity=".5" strokeWidth={1.6} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
      <path d={`M0 ${height} ${real.replace(/^M/, "L")}`} pathLength={1} className="bk-line" fill="none" stroke={color} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {elapsed > 0 && elapsed <= days && <line x1={x(elapsed)} x2={x(elapsed)} y1="0" y2={height} stroke="var(--border)" vectorEffect="non-scaling-stroke" />}
    </svg>
    <div className="mt-2 flex items-center justify-between text-[11px] text-foreground-muted">
      <span>1</span>
      <span className="flex gap-3"><span className="flex items-center gap-1.5"><span className="h-1 w-4 rounded" style={{ background: color }} />{labels.real}</span><span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t border-dashed border-foreground-muted" />{labels.ideal}</span></span>
      <span>{days}</span>
    </div>
  </div>;
}

export function LimitView({ category, settings, accounts, movements, plan, month: chosen, serverToday }: {
  category: string; settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan: PlanData; month: string | null; serverToday: string;
}) {
  const { t, language } = useLanguage();
  const d = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.detail.${key}`, vars);
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const month = chosen ?? today.slice(0, 7);
  const label = useMonthLabel();
  const dayLabel = useDayLabel(today);
  const { rows } = useBudgetRows(plan, movements, accounts, settings, month, today);
  const row = rows.find((item) => item.category === category);
  const name = t(`budget.categories.${category}`);

  if (!row) return <div className="mx-auto max-w-xl space-y-3" data-budget-limit-missing>
    <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
    <Link href={`/budget/budgets/nouveau?c=${category}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">{t("budgetPlan.month.addBudget")}</Link>
  </div>;

  const money = (value: number) => hidden ? "•••" : formatMoney(value, settings.currency, language, { decimals: false });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const spending = sortMovements(movements.filter((movement) => movement.kind === "expense" && (movement.category ?? "other") === category && movement.occurred_on.startsWith(month)));
  const daily = Array.from({ length: daysInMonth(month) }, () => 0);
  for (const movement of spending) {
    const account = byId.get(movement.account_id);
    if (account) daily[Number(movement.occurred_on.slice(8, 10)) - 1] += convert(movement.amount, account.currency, settings.currency, settings.rates);
  }
  const color = STATUS_COLOR[row.status];
  const elapsed = daysElapsed(month, today);
  const current = month === today.slice(0, 7);
  const monthName = label.short(month);
  const message = row.status === "over"
    ? { title: d("overTitle"), text: d("overText", { over: money(row.spent - row.amount), days: row.daysLeft }) }
    : row.status === "fast" && row.projected !== null
      ? { title: d("fastTitle"), text: d("fastText", { projected: money(row.projected), month: monthName, extra: money(row.projected - row.amount), perDay: money(row.perDay) }) }
      : row.projected !== null && current ? { title: d("calmTitle"), text: d("calmText", { projected: money(row.projected), month: monthName }) } : null;

  return <div className="budget-page mx-auto max-w-xl space-y-5" data-budget-limit={category}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Link href={`/budget/mois${current ? "" : `?m=${month}`}`} className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent"><span aria-hidden className="rtl:rotate-180">‹</span>{t("budgetPlan.month.title")}</Link>
        <h1 className="truncate text-2xl font-semibold tracking-tight">{name}</h1>
        <p className="text-sm text-foreground-muted">{d("of", { month: monthName, amount: money(row.amount) })}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-2">
        <EyeButton hidden={hidden} onToggle={toggleHidden} />
        <Link href={`/budget/budgets/nouveau?c=${category}`} className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold" data-budget-limit-edit>{d("edit")}</Link>
      </div>
    </div>

    <section className="bk-in flex items-center gap-5 rounded-[26px] border border-border bg-surface p-5">
      <Ring share={row.share} color={color}>
        <span><span className="block text-[26px] font-black leading-none" style={{ color: row.status === "over" ? color : undefined }}><CountUp value={Number.isFinite(row.share) ? Math.round(row.share * 100) : 100} suffix="%" /></span><span className="mt-1 block text-[11px] text-foreground-muted">{d("used")}</span></span>
      </Ring>
      <div className="min-w-0">
        <p className="text-sm text-foreground-muted">{row.left < 0 ? d("over") : d("left")}</p>
        <Amount hidden={hidden} className={`block text-[28px] font-bold leading-tight ${row.left < 0 ? "bk-out-text" : ""}`}><Odometer text={formatMoney(Math.abs(row.left), settings.currency, language, { decimals: false })} /></Amount>
        <p className="mt-1 text-xs text-foreground-muted">{d("spentOf", { spent: money(row.spent), amount: money(row.amount) })}</p>
        {current && row.left > 0 && <p className="text-xs text-foreground-muted">{d("perDay", { value: money(row.perDay), days: row.daysLeft })}</p>}
      </div>
    </section>

    {message && <div className="bk-in flex items-start gap-3 rounded-2xl border p-3.5" style={{ borderColor: `color-mix(in srgb, ${color} 35%, var(--border))`, background: `color-mix(in srgb, ${color} 8%, var(--surface))`, ["--i" as string]: 1 } as CSSProperties} role="status" data-budget-pace-message={row.status}>
      <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span><span className="block text-[14.5px] font-bold">{message.title}</span><span className="block text-[13px] text-foreground-muted">{message.text}</span></span>
    </div>}

    <section className="rounded-[22px] border border-border bg-surface p-4" aria-labelledby="budget-pace">
      <h2 id="budget-pace" className="mb-3 text-xs font-bold uppercase tracking-[.1em] text-foreground-muted">{d("pace")}</h2>
      <div className={hidden ? "opacity-40 blur-[6px]" : ""}><PaceChart daily={daily} amount={row.amount} elapsed={elapsed} color={color} labels={{ real: d("real"), ideal: d("ideal"), today: d("today") }} /></div>
    </section>

    <section className="rounded-[22px] border border-border bg-surface px-3 py-2" aria-labelledby="budget-limit-expenses">
      <h2 id="budget-limit-expenses" className="px-1 pb-1 pt-2 text-xs font-bold uppercase tracking-[.1em] text-foreground-muted">{d("expenses")}</h2>
      {spending.length
        ? <ul>{spending.map((movement, index) => <MovementRow key={movement.id} movement={movement} accounts={accounts} hidden={hidden} index={index} canDelete
            subtitle={[dayLabel(movement.occurred_on), byId.get(movement.account_id)?.name].filter(Boolean).join(" · ")} />)}</ul>
        : <p className="px-1 pb-3 text-sm text-foreground-muted">{d("noExpenses")}</p>}
    </section>
  </div>;
}
