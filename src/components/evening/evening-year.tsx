"use client";

import { Fragment } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { sportEffect, topWords, yearStats, type EveningEntry } from "@/lib/evening";
import { BackLink, ratingStyle } from "@/components/evening/evening-ui";
import { RatingLegend } from "@/components/evening/evening-notebook";
import { Icon } from "@/components/ui/icon";

const DAYS_IN = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The year in pixels: one square per evening, the year's numbers and the words that come back. */
export function EveningYear({ year, today, entries }: { year: string; today: string; entries: EveningEntry[] }) {
  const { t, language } = useLanguage();
  const y = (key: string, vars?: Record<string, string | number>) => t(`evening.year.${key}`, vars);
  const byDay = new Map(entries.map((entry) => [entry.entry_date, entry]));
  const inYear = entries.filter((entry) => entry.entry_date.startsWith(`${year}-`));
  const stats = yearStats(entries, year);
  const words = topWords(inYear);
  const effect = sportEffect(inYear);
  const decimal = (value: number) => String(value).replace(".", language === "en" ? "." : ",");
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR";
  const monthName = (month: number) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(Date.UTC(Number(year), month - 1, 15)));
  const isCurrent = year >= today.slice(0, 4);
  const max = words[0]?.count ?? 1;

  return <div className="mx-auto max-w-xl space-y-4" data-evening-year={year}>
    <div className="flex items-center gap-3">
      <BackLink href="/journal/carnet" label={t("evening.notebook.title")} />
      <div className="min-w-0 flex-1">
        <h1 className="text-[24px] font-black leading-tight tracking-tight">{y("title")}</h1>
        <p className="text-[13px] text-foreground-muted">{y("subtitle")}</p>
      </div>
    </div>

    <section className="ev-card space-y-3 !p-4" aria-label={year}>
      <div className="flex items-center gap-2">
        <Link href={`/journal/annee?an=${Number(year) - 1}`} aria-label={y("previous")} className="grid h-10 w-10 place-items-center rounded-full bg-[var(--ev-field)] text-sm font-bold rtl:rotate-180"><Icon name="caret-left" inline /></Link>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="text-[15px] font-extrabold tabular-nums">{year}</h2>
          <p className="text-xs font-bold ev-accent" data-evening-year-count={stats.written}>{y("written", { count: stats.written })}</p>
        </div>
        {isCurrent ? <span className="h-10 w-10" /> : <Link href={`/journal/annee?an=${Number(year) + 1}`} aria-label={y("next")} className="grid h-10 w-10 place-items-center rounded-full bg-[var(--ev-field)] text-sm font-bold rtl:rotate-180"><Icon name="caret-right" inline /></Link>}
      </div>
      <div className="grid items-center gap-[2px]" style={{ gridTemplateColumns: "26px repeat(31, minmax(0, 1fr))" }} role="img" aria-label={y("written", { count: stats.written })} data-evening-pixels dir="ltr">
        {Array.from({ length: 12 }, (_, m) => <Fragment key={m}>
          <span className="text-[9.5px] font-bold text-foreground-muted">{t(`evening.year.months.${m}`)}</span>
          {Array.from({ length: 31 }, (_, d) => {
            const day = `${year}-${String(m + 1).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`;
            const entry = byDay.get(day);
            const out = d + 1 > DAYS_IN(Number(year), m + 1);
            return <span key={d} className={`ev-pixel ${out ? "is-out" : entry?.rating ? "is-rated" : ""} ${entry && !entry.rating ? "!bg-[var(--ev-accent)] opacity-50" : ""} ${day === today ? "outline outline-[1.5px] outline-foreground" : ""}`} style={ratingStyle(entry?.rating ?? null)} />;
          })}
        </Fragment>)}
      </div>
      <RatingLegend />
    </section>

    <div className="grid grid-cols-3 gap-2.5">
      <div className="rounded-[20px] bg-[var(--ev-mood)] p-3 text-[var(--ev-mood-ink)]"><p className="text-2xl font-black tabular-nums" data-evening-longest>{stats.longest}</p><p className="text-xs font-semibold">{y("longest")}</p></div>
      <div className="rounded-[20px] bg-[var(--ev-sport)] p-3 text-[var(--ev-sport-ink)]"><p className="text-2xl font-black tabular-nums">{stats.average === null ? y("none") : decimal(stats.average)}</p><p className="text-xs font-semibold">{y("average")}</p></div>
      <div className="rounded-[20px] bg-[var(--ev-habits)] p-3 text-[var(--ev-habits-ink)]"><p className="truncate text-2xl font-black first-letter:uppercase">{stats.bestMonth ? monthName(stats.bestMonth) : y("none")}</p><p className="text-xs font-semibold">{y("best")}</p></div>
    </div>

    <section className="ev-card space-y-2.5 !p-4" data-evening-words>
      <h2 className="text-[15px] font-extrabold">{y("words")}</h2>
      {words.length ? <div className="flex flex-wrap gap-2">
        {words.map((item) => <span key={item.word} className="rounded-full bg-[var(--ev-soft)] px-3 py-1.5 font-bold" style={{ fontSize: `${12.5 + (item.count / max) * 3}px` }} dir="auto">{item.word}</span>)}
      </div> : <p className="text-sm text-foreground-muted">{y("wordsEmpty")}</p>}
      {effect && <p className="text-sm leading-relaxed text-foreground-muted">{t("evening.notebook.sport", { with: decimal(effect.with), without: decimal(effect.without) })}</p>}
    </section>
  </div>;
}
