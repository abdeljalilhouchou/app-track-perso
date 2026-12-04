"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { formatMoney } from "@/lib/budget";
import type { BudgetSummary } from "@/lib/budget-data";

/** The home tile of the Budget module: the total across accounts and this month's money in and out. */
export function BudgetTile({ summary }: { summary: BudgetSummary }) {
  const { t, language } = useLanguage();
  const [hidden] = useHiddenAmounts();
  const money = (value: number, sign = false) => formatMoney(value, summary.currency, language, { sign, decimals: false });
  if (!summary.accounts) return <Link href="/budget/nouveau-compte" className="flex min-w-0 flex-col gap-2 rounded-3xl border border-dashed border-border p-4" data-home-tile="budget">
    <span className="text-xs text-foreground-muted">{t("budget.tile.title")}</span>
    <span className="text-sm font-semibold">{t("budget.tile.none")} ›</span>
  </Link>;
  return <Link href="/budget" className="relative flex min-w-0 items-center gap-4 overflow-hidden rounded-3xl border border-border bg-surface p-4 transition hover:bg-surface-muted" data-home-tile="budget">
    <span className="bk-indigo relative h-[54px] w-[84px] shrink-0 rounded-[10px] shadow-md" aria-hidden />
    <span className="min-w-0 flex-1">
      <span className="flex items-center justify-between text-xs text-foreground-muted">{t("budget.tile.title")}<span aria-hidden className="rtl:rotate-180">›</span></span>
      <Amount hidden={hidden} className="block truncate text-2xl font-bold">{money(summary.total)}</Amount>
      <span className="block truncate text-xs text-foreground-muted">
        <Amount hidden={hidden} className="bk-in-text font-semibold">{money(summary.income, true)}</Amount>
        {" · "}
        <Amount hidden={hidden} className="bk-out-text font-semibold">{money(-summary.expense)}</Amount>
      </span>
    </span>
  </Link>;
}
