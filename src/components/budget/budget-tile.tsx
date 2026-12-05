"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { Odometer } from "@/components/budget/wallet-view";
import { formatMoney, type CardStyle } from "@/lib/budget";
import type { BudgetSummary } from "@/lib/budget-data";

/** Two of the person's cards, one leaning behind the other, the front one with its chip. */
function Cards({ styles }: { styles: CardStyle[] }) {
  const [back, front] = styles;
  return <span className="bk-tile-cards relative h-[52px] w-[74px] shrink-0" aria-hidden>
    <span className={`bk-${back} bk-tile-back absolute start-0 top-1.5 h-[42px] w-16 rounded-lg`} />
    <span className={`bk-${front} bk-tile-front absolute start-2.5 top-0.5 h-[42px] w-16 rounded-lg shadow-[0_10px_18px_-10px_#000]`}>
      <span className="absolute start-2 top-[15px] h-[9px] w-3 rounded-[2px] bg-[#e8c77a]" />
    </span>
  </span>;
}

const Arrow = () => <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden className="shrink-0 bk-in-text rtl:rotate-180"><path d="M4.5 3l3 3-3 3" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>;

/** The home tile of the Budget module, as in the mockup: two cards and what matters this month. */
export function BudgetTile({ summary }: { summary: BudgetSummary }) {
  const { t, language } = useLanguage();
  const [hidden] = useHiddenAmounts();
  const money = (value: number, sign = false) => formatMoney(value, summary.currency, language, { sign, decimals: false });
  const label = "flex items-center gap-1.5 text-[13px] font-semibold bk-in-text";

  if (!summary.accounts) return <Link href="/budget/nouveau-compte" className="bk-home-tile is-new" data-home-tile="budget">
    <Cards styles={["emerald", "indigo"]} />
    <span className="min-w-0 flex-1">
      <span className={label}>{t("budget.tile.title")}<span className="rounded-full bg-[#34d399] px-[7px] py-px text-[10px] font-extrabold uppercase text-[#022c22]">{t("budget.tile.badge")}</span></span>
      <span className="mt-0.5 block text-base font-bold">{t("budget.tile.first")}</span>
      <span className="block text-xs text-foreground-muted">{t("budget.tile.firstHint")}</span>
    </span>
    <Arrow />
  </Link>;

  const month = summary.month;
  return <Link href={month ? "/budget/mois" : "/budget"} className="bk-home-tile" data-home-tile="budget">
    <Cards styles={summary.cards} />
    <span className="min-w-0 flex-1">
      <span className={label}>{t("budget.tile.title")}</span>
      <Amount hidden={hidden} className={`mt-0.5 block truncate text-[22px] font-bold leading-tight ${month && month.left < 0 ? "bk-out-text" : ""}`}>
        <Odometer text={money(month ? month.left : summary.total)} />
      </Amount>
      <span className="block truncate text-xs text-foreground-muted">{t(month ? "budget.tile.left" : "budget.tile.onAccounts")}</span>
      {month
        ? <span className="mt-1.5 flex items-center gap-2" title={t("budget.tile.used", { share: Math.round(month.share * 100) })}>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]" aria-hidden>
              <span className="bk-grow block h-full rounded-full" style={{ width: `${Math.min(100, month.share * 100)}%`, background: month.share > 1 ? "#fb7185" : month.share >= 0.8 ? "#fb923c" : "#34d399" }} />
            </span>
            <span className="shrink-0 text-xs font-semibold text-foreground-muted">{Math.round(month.share * 100)} %</span>
          </span>
        : <span className="block truncate text-xs text-foreground-muted">
            <Amount hidden={hidden} className="bk-in-text font-semibold">{money(summary.income, true)}</Amount>
            {" · "}
            <Amount hidden={hidden} className="bk-out-text font-semibold">{money(-summary.expense)}</Amount>
          </span>}
    </span>
    <Arrow />
  </Link>;
}
