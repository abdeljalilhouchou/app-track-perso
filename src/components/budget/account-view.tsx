"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, BankCard, useHiddenAmounts } from "@/components/budget/bank-card";
import { MovementRow, useDayLabel } from "@/components/budget/movement-list";
import { MovementSheet } from "@/components/budget/movement-sheet";
import { EyeButton } from "@/components/budget/wallet-view";
import { SavingsSection } from "@/components/budget/savings-section";
import type { PlanData } from "@/lib/budget-data";
import { useLocalToday } from "@/lib/offline/outbox";
import {
  balances as computeBalances, balanceSeries, formatMoney, groupByDay, monthFlows, monthOf, movementsOf,
  type Account, type BudgetSettings, type Movement, type MovementKind,
} from "@/lib/budget";
import { Icon } from "@/components/ui/icon";

/** The 30-day balance as a drawn line, with the area under it. */
function BalanceLine({ series, color }: { series: number[]; color: string }) {
  const width = 320, height = 90;
  const min = Math.min(...series), max = Math.max(...series);
  const span = max - min || 1;
  const points = series.map((value, index) => [index * (width / Math.max(1, series.length - 1)), height - 8 - ((value - min) / span) * (height - 16)]);
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return <svg viewBox={`0 0 ${width} ${height}`} className="h-[90px] w-full" preserveAspectRatio="none" aria-hidden>
    <defs><linearGradient id="bk-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
    <path d={`${line} L${width} ${height} L0 ${height} Z`} fill="url(#bk-area)" />
    <path d={line} pathLength={1} className="bk-line" fill="none" stroke={color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
  </svg>;
}

const LINE: Record<string, string> = { indigo: "#818cf8", emerald: "#34d399", graphite: "#a1a1aa", sand: "#d6b98c", rose: "#fb7185", ocean: "#22d3ee" };

export function AccountView({ account, accounts, movements, settings, plan = null, serverToday }: {
  account: Account | null; accounts: Account[]; movements: Movement[]; settings: BudgetSettings; plan?: PlanData | null; serverToday: string;
}) {
  const { t, language } = useLanguage();
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const dayLabel = useDayLabel(today);
  const [sheet, setSheet] = useState<{ kind: MovementKind; from?: string; to?: string } | null>(null);
  const balanceById = useMemo(() => computeBalances(accounts, movements), [accounts, movements]);
  const own = useMemo(() => account ? movementsOf(movements, account.id) : [], [account, movements]);
  const days = useMemo(() => groupByDay(own), [own]);

  if (!account) return <div className="mx-auto max-w-xl space-y-3" data-budget-missing>
    <h1 className="text-2xl font-semibold tracking-tight">{t("budget.account.notFound")}</h1>
    <Link href="/budget" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">{t("budget.account.back")}</Link>
  </div>;

  const balance = balanceById[account.id] ?? 0;
  const series = balanceSeries(account.id, balance, movements, today, 30);
  const flows = monthFlows(movements, accounts, monthOf(today), account.currency, settings.rates, account.id);
  const money = (value: number, sign = false) => formatMoney(value, account.currency, language, { sign });
  const sectionTitle = "text-xs font-bold uppercase tracking-[.1em] text-foreground-muted";

  return <div className="budget-page mx-auto max-w-xl space-y-5" data-budget-account={account.id}>
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Link href="/budget" className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent"><Icon name="caret-left" inline className="rtl:rotate-180" />{t("budget.wallet")}</Link>
        <h1 className="truncate text-2xl font-semibold tracking-tight">{account.name}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-2">
        <EyeButton hidden={hidden} onToggle={toggleHidden} />
        <Link href={`/budget/nouveau-compte?id=${account.id}`} className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold" data-budget-edit>{t("budget.detail.edit")}</Link>
      </div>
    </div>

    <div className="bk-in" style={{ perspective: "900px" }}><BankCard account={account} balance={balance} hidden={hidden} className="bk-rise" topAmount={false} /></div>

    <div className="grid grid-cols-3 gap-2">
      <button type="button" onClick={() => setSheet({ kind: "expense" })} className="bk-press min-h-12 rounded-2xl bg-foreground text-sm font-bold text-background" data-budget-detail-add>+ {t("budget.open.add")}</button>
      <button type="button" onClick={() => setSheet({ kind: "income" })} className="bk-press min-h-12 rounded-2xl border border-border bg-surface text-sm font-bold">{t("budget.quick.income")}</button>
      <button type="button" disabled={accounts.length < 2} onClick={() => setSheet({ kind: "transfer" })} className="bk-press min-h-12 rounded-2xl border border-border bg-surface text-sm font-bold disabled:opacity-40">{t("budget.open.transfer")}</button>
    </div>

    {account.kind === "savings" && plan && <SavingsSection account={account} balance={balance} plan={plan.plans.find((item) => item.account_id === account.id) ?? null}
      goals={plan.goals.filter((goal) => goal.account_id === account.id)} today={today} hidden={hidden}
      onPutAside={() => setSheet({ kind: "transfer", from: (accounts.find((item) => item.kind === "current" && item.id !== account.id) ?? accounts.find((item) => item.id !== account.id))?.id, to: account.id })}
      onWithdraw={() => setSheet({ kind: "transfer", from: account.id })} />}

    <section className="rounded-[22px] border border-border bg-surface p-4" aria-labelledby="budget-line">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="budget-line" className={sectionTitle}>{t("budget.detail.line")}</h2>
        <Amount hidden={hidden} className="text-sm font-bold">{money(balance)}</Amount>
      </div>
      <div className={hidden ? "opacity-40 blur-[6px]" : ""}><BalanceLine series={series} color={LINE[account.style] ?? "#818cf8"} /></div>
      <div className="mt-2 grid grid-cols-2 gap-2.5">
        <div><p className="text-xs text-foreground-muted">{t("budget.detail.monthIn")}</p><Amount hidden={hidden} className="bk-in-text text-base font-bold">{money(flows.income, true)}</Amount></div>
        <div><p className="text-xs text-foreground-muted">{t("budget.detail.monthOut")}</p><Amount hidden={hidden} className="bk-out-text text-base font-bold">{money(-flows.expense)}</Amount></div>
      </div>
    </section>

    <section className="rounded-[22px] border border-border bg-surface px-3 py-2" aria-labelledby="budget-history">
      <h2 id="budget-history" className={`${sectionTitle} px-1 pb-1 pt-2`}>{t("budget.detail.history")}</h2>
      {days.length === 0 && <p className="px-1 pb-3 text-sm text-foreground-muted">{t("budget.detail.none")}</p>}
      {days.map((day) => <div key={day.date} className="pb-1">
        <h3 className="px-1 pt-2 text-xs font-semibold text-foreground-muted">{dayLabel(day.date)}</h3>
        <ul>{day.items.map((movement, index) => <MovementRow key={movement.id} movement={movement} accounts={accounts} accountId={account.id} hidden={hidden} index={index} />)}</ul>
      </div>)}
      <p className="border-t border-border px-1 py-2.5 text-xs text-foreground-muted">{t("budget.detail.opening", { value: hidden ? "•••" : money(account.opening_balance) })}</p>
    </section>

    {sheet && <MovementSheet initialKind={sheet.kind} initialAccountId={sheet.from ?? account.id} initialToAccountId={sheet.to} accounts={accounts} balances={balanceById} rates={settings.rates}
      budget={{ plan, movements, settings }} onClose={() => setSheet(null)} />}
  </div>;
}
