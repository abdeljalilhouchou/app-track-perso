"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { Odometer } from "@/components/budget/wallet-view";
import { formatMoney, type CardStyle } from "@/lib/budget";
import type { BudgetSummary } from "@/lib/budget-data";
import { Icon } from "@/components/ui/icon";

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

/** The Budget line of the home page: two cards, what is left this month and what it makes a day. */
export function BudgetTile({ summary, today }: { summary: BudgetSummary; today: string }) {
  const { t, language } = useLanguage();
  const [hidden] = useHiddenAmounts();
  const money = (value: number, sign = false) => formatMoney(value, summary.currency, language, { sign, decimals: false });

  if (!summary.accounts) return <Link href="/budget/nouveau-compte" className="hm-line" data-home-tile="budget">
    <Cards styles={["emerald", "indigo"]} />
    <span className="min-w-0 flex-1"><b>{t("budget.tile.first")}</b><small>{t("budget.tile.firstHint")}</small></span>
    <Icon name="caret-right" size={18} className="shrink-0 text-foreground-muted rtl:rotate-180" />
  </Link>;

  const month = summary.month;
  // The days left, today included.
  const last = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0, 12));
  const daysLeft = last.getUTCDate() - Number(today.slice(8, 10)) + 1;
  const lastLabel = new Intl.DateTimeFormat(language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(last);
  return <Link href={month ? "/budget/mois" : "/budget"} className="hm-line" data-home-tile="budget">
    <Cards styles={summary.cards} />
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <b>{t(month ? "budget.tile.left" : "budget.tile.onAccounts")}</b>
        <Amount hidden={hidden} className={`text-xl font-bold leading-tight ${month && month.left < 0 ? "bk-out-text" : ""}`}><Odometer text={money(month ? month.left : summary.total)} /></Amount>
      </span>
      {month
        ? <>
            <span className="mb-1.5 mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-muted" title={t("budget.tile.used", { share: Math.round(month.share * 100) })} aria-hidden>
              <span className="bk-grow block h-full rounded-full" style={{ width: `${Math.min(100, month.share * 100)}%`, background: month.share > 1 ? "#fb7185" : month.share >= 0.8 ? "#fb923c" : "#34d399" }} />
            </span>
            <small>{month.left < 0 ? t("home.more.over") : hidden ? t("budget.tile.used", { share: Math.round(month.share * 100) }) : t("home.more.perDay", { amount: money(Math.floor(month.left / daysLeft)), day: lastLabel })}</small>
          </>
        : <small>
            <Amount hidden={hidden} className="bk-in-text font-semibold">{money(summary.income, true)}</Amount>
            {" · "}
            <Amount hidden={hidden} className="bk-out-text font-semibold">{money(-summary.expense)}</Amount>
          </small>}
    </span>
  </Link>;
}
