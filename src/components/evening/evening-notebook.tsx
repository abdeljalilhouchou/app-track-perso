"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { addDays, isEditable, monthGrid, shiftMonth, sportEffect, yearAgo, type EveningEntry, type FactKind } from "@/lib/evening";
import { BackLink, Face, ratingStyle, RATING_COLORS, useFactText, useLongDay } from "@/components/evening/evening-ui";

const CHIPS: FactKind[] = ["sport", "spent", "habits", "water"];

function Chevron({ back = false }: { back?: boolean }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden className="rtl:rotate-180"><path d={back ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} /></svg>;
}

export function RatingLegend() {
  const { t } = useLanguage();
  return <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-foreground-muted">
    {[5, 4, 3, 2, 1].map((value) => <span key={value} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: RATING_COLORS[value] }} />{t(`evening.rating.labels.${value}`)}</span>)}
  </div>;
}

function EntryCard({ entry, today, index }: { entry: EveningEntry; today: string; index: number }) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`evening.notebook.${key}`, vars);
  const longDay = useLongDay();
  const fact = useFactText();
  const chips = CHIPS.filter((kind) => entry.facts[kind]);
  return <article id={`soir-${entry.entry_date}`} className="ev-card ev-in space-y-2.5 !p-4" style={{ ["--i" as string]: index } as CSSProperties} data-evening-entry={entry.entry_date}>
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-extrabold first-letter:uppercase">{longDay(entry.entry_date, { weekday: "long", day: "numeric", month: "short" })}</h3>
      {entry.rating && <span className="flex items-center gap-1 rounded-full py-1 pe-2.5 ps-1.5 text-xs font-extrabold text-[#16161f]" style={{ background: RATING_COLORS[entry.rating] }}><Face rating={entry.rating} size={16} />{t(`evening.rating.labels.${entry.rating}`)}</span>}
    </div>
    {entry.body && <p className="whitespace-pre-line text-[15px] leading-relaxed" dir="auto">« {entry.body} »</p>}
    {entry.intention && <p className="text-[13px] text-foreground-muted" dir="auto">{n("intention", { text: entry.intention })}</p>}
    <div className="flex flex-wrap gap-1.5 text-xs">
      {chips.map((kind) => { const text = fact(kind, entry.facts); return <span key={kind} className={`ev-pill ev-k-${kind} !py-1 !text-xs !font-bold`} dir="auto">{kind === "sport" || kind === "spent" ? `${text.label} · ${text.value}` : `${text.label} ${text.value}`}</span>; })}
      {!entry.facts.sport && <span className="rounded-full bg-[var(--ev-field)] px-2.5 py-1 font-semibold text-foreground-muted">{n("noSport")}</span>}
    </div>
    {isEditable(entry.entry_date, today) && <Link href={`/journal?jour=${entry.entry_date}`} className="inline-flex min-h-9 items-center text-[13px] font-bold ev-accent">{n("open")}</Link>}
  </article>;
}

/** The notebook: the month in colours, the evenings one by one, forgotten ones still open, one year ago. */
export function EveningNotebook({ month, today, entries }: { month: string; today: string; entries: EveningEntry[] }) {
  const { t, language } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`evening.notebook.${key}`, vars);
  const longDay = useLongDay();
  const byDay = new Map(entries.map((entry) => [entry.entry_date, entry]));
  const grid = monthGrid(month);
  const inMonth = entries.filter((entry) => entry.entry_date.startsWith(month));
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR";
  const monthName = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", numberingSystem: "latn" }).format(new Date(`${month}-15T12:00:00`));
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(new Date(Date.UTC(2024, 0, 1 + i, 12))));
  const forgotten = Array.from({ length: 7 }, (_, i) => addDays(today, -(i + 1))).filter((day) => day.startsWith(month) && !byDay.has(day));
  const memory = month === today.slice(0, 7) ? byDay.get(yearAgo(today)) : undefined;
  const effect = sportEffect(entries.slice(0, 120));
  const isCurrent = month >= today.slice(0, 7);

  return <div className="mx-auto max-w-xl space-y-4" data-evening-notebook={month}>
    <div className="flex items-center gap-3">
      <BackLink href="/journal" label={t("evening.title")} />
      <div className="min-w-0 flex-1">
        <h1 className="text-[26px] font-black leading-tight tracking-tight">{n("title")}</h1>
        <p className="text-[13px] text-foreground-muted">{n("subtitle")}</p>
      </div>
    </div>

    <section className="ev-card space-y-3 !p-4" aria-label={monthName}>
      <div className="flex items-center gap-2">
        <Link href={`/journal/carnet?mois=${shiftMonth(month, -1)}`} aria-label={n("previous")} className="grid h-11 w-11 place-items-center rounded-full bg-[var(--ev-field)]" data-evening-month-prev><Chevron back /></Link>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="text-[15px] font-extrabold first-letter:uppercase">{monthName}</h2>
          <p className="text-xs font-bold ev-accent" data-evening-month-count={inMonth.length}>{inMonth.length === 1 ? n("writtenOne") : n("written", { count: inMonth.length })}</p>
        </div>
        {isCurrent ? <span className="h-11 w-11" /> : <Link href={`/journal/carnet?mois=${shiftMonth(month, 1)}`} aria-label={n("next")} className="grid h-11 w-11 place-items-center rounded-full bg-[var(--ev-field)]"><Chevron /></Link>}
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-foreground-muted" aria-hidden>{weekdays.map((day, i) => <span key={i}>{day}</span>)}</div>
      <div className="grid grid-cols-7 gap-1.5" data-evening-month-grid>
        {Array.from({ length: grid.blanks }, (_, i) => <span key={`b${i}`} />)}
        {grid.days.map((day) => {
          const entry = byDay.get(day);
          const className = `ev-day ${entry?.rating ? "is-rated" : ""} ${day === today ? "is-today" : ""} ${entry && !entry.rating ? "!bg-[var(--ev-soft)] !text-foreground" : ""}`;
          const label = `${longDay(day)}${entry?.rating ? ` · ${t(`evening.rating.labels.${entry.rating}`)}` : ""}`;
          const number = Number(day.slice(8));
          if (entry) return <a key={day} href={`#soir-${day}`} className={className} style={ratingStyle(entry.rating)} aria-label={label} data-evening-cell={day}>{number}</a>;
          if (isEditable(day, today)) return <Link key={day} href={`/journal?jour=${day}`} className={className} aria-label={label} data-evening-cell={day}>{number}</Link>;
          return <span key={day} className={`${className} ${day > today ? "opacity-40" : ""}`} aria-label={label}>{number}</span>;
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RatingLegend />
        <Link href={`/journal/annee?an=${month.slice(0, 4)}`} className="text-[13px] font-bold ev-accent" data-evening-year-link>{n("year")}</Link>
      </div>
    </section>

    {memory && <section className="ev-card !p-4" style={{ background: "linear-gradient(135deg, color-mix(in srgb, #818cf8 14%, var(--ev-card)), color-mix(in srgb, #f472b6 10%, var(--ev-card)))" }} data-evening-year-ago>
      <p className="text-[11px] font-extrabold uppercase tracking-[.1em] ev-accent">{n("yearAgo")}</p>
      <p className="mt-1.5 text-[15px] leading-relaxed" dir="auto">« {memory.body || t(`evening.rating.labels.${memory.rating ?? 3}`)} »</p>
    </section>}

    {forgotten.map((day) => <div key={day} className="flex items-center gap-3 rounded-[22px] border border-dashed border-[var(--ev-line)] bg-[var(--ev-card)] p-4" data-evening-forgotten={day}>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold first-letter:uppercase">{longDay(day)} · {n("forgotten")}</p>
        <p className="text-[13px] text-foreground-muted">{n("forgottenHint")}</p>
      </div>
      <Link href={`/journal?jour=${day}`} className="rounded-full bg-[var(--ev-soft)] px-4 py-2 text-[13px] font-bold ev-accent">{n("write")}</Link>
    </div>)}

    {inMonth.length ? <div className="space-y-3">{inMonth.map((entry, index) => <EntryCard key={entry.entry_date} entry={entry} today={today} index={index} />)}</div>
      : <p className="rounded-[22px] border border-dashed border-[var(--ev-line)] p-5 text-center text-sm text-foreground-muted" data-evening-month-empty>{n("empty")}</p>}

    {effect && <section className="ev-card space-y-1.5 !p-4" data-evening-sport-effect>
      <h2 className="text-[15px] font-extrabold">{n("says")}</h2>
      <p className="text-sm leading-relaxed text-foreground-muted">{n("sport", { with: String(effect.with).replace(".", language === "en" ? "." : ","), without: String(effect.without).replace(".", language === "en" ? "." : ",") })}</p>
    </section>}
  </div>;
}
