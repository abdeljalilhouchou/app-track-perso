"use client";

import { useMemo, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { Bold } from "@/components/budget/plan-ui";
import { useModulesOff } from "@/components/modules/modules-provider";
import { MoreHeader } from "@/components/budget/more-ui";
import { formatMoney, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { habitSpending, mealSpending, moodSpending, sportSpending, type MoodBucket, type SplitLink } from "@/lib/budget-more";
import type { LinksData } from "@/lib/budget-data";

const MOOD_COLOR: Record<MoodBucket, string> = { great: "#34d399", good: "#a3e635", meh: "#fbbf24", low: "#fb7185" };
const MOOD_FACE: Record<MoodBucket, string> = { great: "M8 14s1.5 2.5 4 2.5 4-2.5 4-2.5", good: "M8.5 14.5s1.3 1.5 3.5 1.5 3.5-1.5 3.5-1.5", meh: "M8.5 15h7", low: "M8 16s1.5-2 4-2 4 2 4 2" };

function Card({ title, children, index, data, tone = "var(--border)" }: { title: string; children: ReactNode; index: number; data: string; tone?: string }) {
  return <section className="bk-in rounded-[24px] border bg-surface p-4" style={{ ["--i" as string]: index, borderColor: tone } as CSSProperties} {...{ [`data-budget-link-${data}`]: "" }}>
    <h2 className="text-xs font-extrabold uppercase tracking-[.1em] text-foreground-muted">{title}</h2>
    {children}
  </section>;
}

function Empty({ href, module }: { href: string; module: string }) {
  const { t } = useLanguage();
  return <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface-muted px-3.5 py-3">
    <span className="min-w-0"><span className="block text-sm font-semibold">{t("budgetMore.links.empty")}</span><span className="block text-xs text-foreground-muted">{t("budgetMore.links.emptyHint")}</span></span>
    <Link href={href} className="shrink-0 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-bold">{t("budgetMore.links.open", { name: module })}</Link>
  </div>;
}

/** A percentage with its sign: −18 % in green when spending goes down, +12 % in red. */
function Change({ link }: { link: SplitLink }) {
  const down = link.change <= 0;
  return <b className={down ? "bk-in-text" : "bk-out-text"}>{down ? `−${Math.abs(link.change)}` : link.change}&nbsp;%</b>;
}

/** Budget next to Mood, Meals, Sport and Habits: what changes in the spending on the days that matter. */
export function LinksView({ settings, accounts, movements, links }: { settings: BudgetSettings; accounts: Account[]; movements: Movement[]; links: LinksData }) {
  const { t, language } = useLanguage();
  const k = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.links.${key}`, vars);
  const off = useModulesOff();
  const [hidden] = useHiddenAmounts();
  const { since, until } = links;
  const money = (value: number) => formatMoney(value, settings.currency, language, { decimals: false });
  const result = useMemo(() => ({
    mood: moodSpending(links.moods, movements, accounts, since, until, settings.currency, settings.rates),
    meals: mealSpending(links.meals, movements, accounts, since, until, settings.currency, settings.rates),
    sport: sportSpending(links.sessions, movements, accounts, since, until, settings.currency, settings.rates),
    habits: habitSpending(links.habits, movements, accounts, since, until, settings.currency, settings.rates),
  }), [links, movements, accounts, since, until, settings]);
  const { mood, meals, sport, habits } = result;
  const highest = mood ? Math.max(...mood.buckets.map((item) => item.average), 1) : 1;
  const lowBucket = mood?.buckets.find((item) => item.bucket === "low") ?? mood?.buckets.find((item) => item.bucket === "meh");
  const mealMax = meals ? Math.max(meals.withAverage, meals.withoutAverage, 1) : 1;

  return <div className="budget-page mx-auto max-w-xl space-y-3.5" data-budget-links>
    <MoreHeader title={k("title")} subtitle={k("subtitle")} />

    {!off.includes("humeur") && <Card title={k("mood.title")} index={1} data="mood" tone={mood ? "rgba(251,113,133,.3)" : undefined}>
      {mood ? <>
        <p className="mt-2 text-[15px] leading-snug" data-budget-link-mood-text>
          {mood.ratio !== null && mood.ratio > 1.05 && lowBucket
            ? <><Bold text={(value) => k("mood.text", { low: k(`mood.buckets.${lowBucket.bucket}`), ratio: value })} value={String(mood.ratio).replace(".", language === "en" ? "." : ",")} className="bk-out-text" />{mood.topLow && <Bold text={(value) => k("mood.textTop", { category: value })} value={t(`budget.categories.${mood.topLow}`)} className="text-[#e879f9]" />}.</>
            : k("mood.textLess", { low: k(`mood.buckets.${lowBucket?.bucket ?? "low"}`) })}
        </p>
        <div className="mt-4 grid h-[190px] items-end gap-2.5" style={{ gridTemplateColumns: `repeat(${mood.buckets.length}, minmax(0, 1fr))` }}>
          {mood.buckets.map((item, index) => {
            const color = MOOD_COLOR[item.bucket];
            const low = item.bucket === lowBucket?.bucket && (mood.ratio ?? 0) > 1.05;
            return <div key={item.bucket} className="flex h-full flex-col items-center justify-end gap-1.5">
              <Amount hidden={hidden} className="text-[12.5px] font-extrabold" style={{ color: `color-mix(in srgb, ${color} var(--bk-text-mix), #000)` }}>{formatMoney(item.average, settings.currency, language, { decimals: false, symbol: false })}</Amount>
              <span className="bk-vbar block w-full rounded-t-[14px] rounded-b-md" style={{ ["--i" as string]: index, height: `${Math.max(8, (item.average / highest) * 100)}%`, background: `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 55%, #000))`, boxShadow: low ? `0 0 26px -2px ${color}` : undefined } as CSSProperties} />
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" aria-hidden className="mt-1"><circle cx="12" cy="12" r="9.5" /><path d={MOOD_FACE[item.bucket]} /><path d="M9 9.5h.01M15 9.5h.01" strokeWidth={2.6} /></svg>
              <span className="text-[11.5px] font-semibold text-foreground-muted">{k(`mood.buckets.${item.bucket}`)}</span>
            </div>;
          })}
        </div>
        <p className="mt-2 text-end text-[11px] text-foreground-muted">{settings.currency} · {k("perDay")}</p>
      </> : <Empty href="/humeur" module={t("nav.mood")} />}
    </Card>}

    {!off.includes("nutrition") && <Card title={k("meals.title")} index={2} data="meals">
      {meals ? <>
        <div className="mt-3 space-y-3">
          {[["with", meals.withAverage, "#34d399"], ["without", meals.withoutAverage, "#fb923c"]].map(([key, value, color], index) => <div key={key as string}>
            <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold">{k(`meals.${key}`)}</span><Amount hidden={hidden} className="font-extrabold">{money(value as number)}</Amount></div>
            <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]" aria-hidden>
              <span className="bk-grow block h-full rounded-full" style={{ ["--i" as string]: index + 1, width: `${Math.max(3, ((value as number) / mealMax) * 100)}%`, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 70%, #fff))` } as CSSProperties} /></span>
          </div>)}
        </div>
        <p className="mt-3 text-[13.5px] leading-snug">{meals.withAverage < meals.withoutAverage
          ? <Bold text={(value) => k("meals.less", { value })} value={hidden ? "•••" : money(meals.withoutAverage - meals.withAverage)} className="bk-in-text" />
          : k("meals.more")}</p>
      </> : <Empty href="/nutrition" module={t("nav.nutrition")} />}
    </Card>}

    <div className="grid grid-cols-2 gap-3">
      {([["sport", sport, "#34d399", "/sport", "M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"], ["habits", habits, "#facc15", "/habits", "M12 3l2.6 5.6 6 .9-4.4 4.2 1 6-5.2-2.8L6.8 19.7l1-6L3.4 9.5l6-.9z"]] as const).map(([key, link, color, href, icon], index) =>
        <section key={key} className="bk-in flex flex-col rounded-[22px] border border-border bg-surface p-3.5" style={{ ["--i" as string]: index + 3 } as CSSProperties} data-budget-link={key}>
          <span className="bk-pop-in grid h-9 w-9 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }} aria-hidden>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
          </span>
          <p className="mt-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-foreground-muted">{k(`${key}.title`)}</p>
          {link
            ? <p className="mt-1 text-[13px] leading-snug">{(() => { const [before, after] = k(`${key}.${link.change <= 0 ? "less" : "more"}`, { change: "{{c}}" }).replace(/[−+]?\{\{c\}\}\s?%/, "{{c}}").split("{{c}}"); return <>{before}<Change link={link} />{after}</>; })()}</p>
            : <Link href={href} className="mt-1 text-[12.5px] leading-snug text-foreground-muted underline-offset-2 hover:underline">{k("empty")} ›</Link>}
        </section>)}
    </div>

    <p className="flex items-start gap-2 px-1 pt-1 text-xs text-foreground-muted">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-px shrink-0"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
      {k("privacy")}
    </p>
  </div>;
}
