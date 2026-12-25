"use client";

import { Fragment, useState, type PointerEvent } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { addDays, type Effect, type yearStats } from "@/lib/evening";
import { JournalTabs, RATING_COLORS, ratingStyle, useLongDay } from "@/components/evening/evening-ui";
import { Icon } from "@/components/ui/icon";

type Props = {
  year: string; today: string; days: (readonly [string, number | null])[]; stats: ReturnType<typeof yearStats>;
  effects: Effect[]; intentions: boolean[]; words: { word: string; count: number }[];
};

/** The year: one square per evening to touch, the numbers, what changes the evenings, the intentions kept and the words that come back. */
export function EveningYear({ year, today, days, stats, effects, intentions, words }: Props) {
  const { t, language } = useLanguage();
  const y = (key: string, vars?: Record<string, string | number>) => t(`evening.year.${key}`, vars);
  const longDay = useLongDay();
  const ratings = new Map(days);
  const isCurrent = year >= today.slice(0, 4);
  const last = isCurrent ? today : `${year}-12-31`;
  const [day, setDay] = useState(last);
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR";
  const decimal = (value: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, numberingSystem: "latn" }).format(value);
  const place = (value: number) => ((value - 1) / 4) * 100;
  const rating = ratings.get(day);
  const arrow = "ev-round disabled:opacity-35";

  // One gesture over the whole grid: the squares are too small to be touched one by one.
  const pick = (event: PointerEvent) => {
    if (event.type === "pointermove" && !event.buttons) return;
    const found = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.dataset.eveningDay;
    if (found) setDay(found);
  };

  return <div className="mx-auto max-w-xl" data-evening-year={year}>
    <JournalTabs current="year" />
    <div className="mt-5 flex items-center justify-between gap-3">
      <h1 className="text-[27px] font-extrabold leading-tight tracking-tight tabular-nums" aria-label={`${y("title")}, ${year}`}>{year}</h1>
      <div className="flex gap-2">
        <Link href={`/journal/annee?an=${Number(year) - 1}`} aria-label={y("previous")} className="ev-round" data-evening-year-prev><Icon name="caret-left" size={16} className="rtl:rotate-180" /></Link>
        {!isCurrent && <Link href={`/journal/annee?an=${Number(year) + 1}`} aria-label={y("next")} className="ev-round"><Icon name="caret-right" size={16} className="rtl:rotate-180" /></Link>}
      </div>
    </div>
    <p className="mt-1 text-sm text-foreground-muted">{y("subtitle")}</p>

    <div className="ev-pixels" role="img" aria-label={y("grid", { count: stats.written, year })} dir="ltr" onPointerDown={pick} onPointerMove={pick} data-evening-pixels>
      {Array.from({ length: 12 }, (_, m) => <Fragment key={m}>
        <span>{t(`evening.year.months.${m}`)}</span>
        {Array.from({ length: 31 }, (_, d) => {
          const date = `${year}-${String(m + 1).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`;
          const real = d < new Date(Date.UTC(Number(year), m + 1, 0)).getUTCDate();
          const value = ratings.get(date);
          return <i key={d} className={`ev-pixel ${!real ? "is-out" : value ? "is-rated" : value === null ? "is-written" : ""} ${date === day ? "is-chosen" : ""}`} style={ratingStyle(value ?? null)} data-evening-day={real && date <= last ? date : undefined} />;
        })}
      </Fragment>)}
    </div>

    <div className="mt-4 flex items-center gap-3">
      <button type="button" onClick={() => setDay(addDays(day, -1))} disabled={day <= `${year}-01-01`} aria-label={y("previousDay")} className={arrow} data-evening-day-prev><Icon name="caret-left" size={16} className="rtl:rotate-180" /></button>
      <div className="min-w-0 flex-1 text-center" aria-live="polite" data-evening-chosen={day}>
        <p className="font-semibold first-letter:uppercase">{longDay(day)}</p>
        <p className="flex min-h-6 flex-wrap items-center justify-center gap-x-2 text-sm text-foreground-muted">
          {rating ? <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: RATING_COLORS[rating] }} />{t(`evening.rating.labels.${rating}`)}</span> : rating === undefined ? <span>{y(day === today ? "waiting" : "noPage")}</span> : null}
          {ratings.has(day) && <Link href={`/journal/carnet?jour=${day}`} className="font-semibold ev-accent" data-evening-read>{y("read")}</Link>}
        </p>
      </div>
      <button type="button" onClick={() => setDay(addDays(day, 1))} disabled={day >= last} aria-label={y("nextDay")} className={arrow} data-evening-day-next><Icon name="caret-right" size={16} className="rtl:rotate-180" /></button>
    </div>

    <dl className="mt-5 grid grid-cols-3 gap-4 border-y border-border py-4">
      {([["written", stats.written], ["longest", stats.longest], ["average", stats.average === null ? y("none") : decimal(stats.average)]] as const).map(([key, value]) => <div key={key} className="flex flex-col-reverse justify-end">
        <dt className="text-[13px] leading-snug text-foreground-muted">{y(key)}</dt><dd className="text-[28px] font-bold leading-tight tracking-tight tabular-nums" data-evening-stat={key}>{value}</dd>
      </div>)}
    </dl>
    {stats.bestMonth && <p className="mt-3 text-sm text-foreground-muted">{y("best", { month: longDay(`${year}-${String(stats.bestMonth).padStart(2, "0")}-15`, { month: "long" }) })}</p>}

    <section className="mt-7" data-evening-effects>
      <h2 className="text-[17px] font-bold tracking-tight">{y("effects")}</h2>
      {effects.length ? <>
        <p className="mt-1.5 flex gap-4 text-[13px] text-foreground-muted" aria-hidden><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[var(--ev-accent)]" />{y("with")}</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-foreground-muted" />{y("without")}</span></p>
        {effects.map((effect) => <div key={effect.kind} className="mt-4" data-evening-effect={effect.kind}>
          <p className="flex items-baseline justify-between gap-3 text-[15px] font-semibold"><span>{y(`effect.${effect.kind}`)}</span><span className="shrink-0 tabular-nums">{decimal(effect.with)} <span className="text-sm font-medium text-foreground-muted">{y("against", { value: decimal(effect.without) })}</span></span></p>
          <div className="ev-scale" aria-hidden dir="ltr">
            <u style={{ left: `${place(Math.min(effect.with, effect.without))}%`, width: `${Math.abs(place(effect.with) - place(effect.without))}%` }} />
            <i className="is-without" style={{ left: `${place(effect.without)}%` }} /><i style={{ left: `${place(effect.with)}%` }} />
          </div>
        </div>)}
      </> : <p className="mt-1.5 text-sm text-foreground-muted">{y("effectsEmpty")}</p>}
    </section>

    {intentions.length > 0 && <section className="mt-8" data-evening-intentions>
      <div className="flex items-baseline justify-between gap-3"><h2 className="text-[17px] font-bold tracking-tight">{y("intentions")}</h2><p className="font-bold tabular-nums">{y("kept", { kept: intentions.filter(Boolean).length, total: intentions.length })}</p></div>
      <div className="mt-3 grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(7, intentions.length)}, minmax(0, 1fr))` }} aria-hidden>{intentions.map((kept, i) => <i key={i} className="h-6 rounded-md" style={{ background: kept ? "var(--ev-accent)" : "var(--ev-field)" }} />)}</div>
    </section>}

    <section className="mt-8" data-evening-words>
      <h2 className="text-[17px] font-bold tracking-tight">{y("words")}</h2>
      {words.length ? <div className="mt-3 flex flex-wrap gap-2">
        {words.map((item) => <Link key={item.word} href={`/journal/carnet?q=${encodeURIComponent(item.word)}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-[14px] bg-[var(--ev-field)] px-3.5 text-[15px] font-semibold" data-evening-word={item.word}><span dir="auto">{item.word}</span><span className="text-[13px] font-medium text-foreground-muted">{y("times", { count: item.count })}</span></Link>)}
      </div> : <p className="mt-1.5 text-sm text-foreground-muted">{y("wordsEmpty")}</p>}
    </section>
  </div>;
}
