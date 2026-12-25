"use client";

import { Fragment, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setPageStarred } from "@/lib/actions/evening";
import { addDays, EDIT_DAYS, FACT_KINDS, filterPages, isEditable, markParts, yearAgo, type EveningEntry } from "@/lib/evening";
import { clockOf, Face, JournalTabs, ratingStyle, useFactText, useLongDay, useNow } from "@/components/evening/evening-ui";
import { Icon } from "@/components/ui/icon";

/** Pages drawn at first, then added each time more are asked for. */
const STEP = 30;

function Marked({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return text;
  return markParts(text, query.trim()).map((part, i) => part.hit ? <mark key={i} className="ev-mark">{part.text}</mark> : part.text);
}

function DateTile({ day, rating }: { day: string; rating?: number | null }) {
  const longDay = useLongDay();
  return <div className={`ev-date ${rating === undefined ? "is-empty" : rating ? "is-rated" : ""}`} style={ratingStyle(rating ?? null)} aria-hidden>
    <b>{Number(day.slice(8))}</b><span>{longDay(day, { weekday: "short" })}</span>
  </div>;
}

function Page({ entry, today, open, query, onOpen, onStar }: { entry: EveningEntry; today: string; open: boolean; query: string; onOpen: () => void; onStar: () => void }) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`evening.notebook.${key}`, vars);
  const longDay = useLongDay();
  const fact = useFactText();
  // The hours are the phone's: shown once the page runs on it.
  const onPhone = useNow() !== null;
  const wide = open || !!query.trim();
  const count = entry.moments.length;
  const facts = FACT_KINDS.filter((kind) => kind !== "mood" && entry.facts[kind]).map((kind) => { const { label, value } = fact(kind, entry.facts); return `${label} ${value}`; });
  return <article id={`soir-${entry.entry_date}`} className="ev-page" data-evening-entry={entry.entry_date}>
    <DateTile day={entry.entry_date} rating={entry.rating} />
    <div className="min-w-0">
      <h3 className="sr-only">{longDay(entry.entry_date)}</h3>
      <button type="button" onClick={onOpen} aria-expanded={wide} className="relative block w-full text-start leading-normal after:absolute after:inset-x-0 after:-inset-y-2.5" data-evening-open-page>
        <span className={`whitespace-pre-line [overflow-wrap:anywhere] ${wide ? "block" : "line-clamp-3"} ${entry.body ? "" : "text-foreground-muted"}`} dir="auto">{entry.body ? <Marked text={wide ? entry.body : entry.body.replace(/\n{2,}/g, "\n")} query={query} /> : n(entry.closed ? "noText" : "notClosed")}</span>
      </button>
      {wide && <div className="mt-2.5 space-y-2 text-sm" data-evening-page-detail>
        {entry.moments.map((moment) => <p key={moment.id} className="flex gap-2.5"><time className="shrink-0 font-semibold tabular-nums ev-accent" dir="ltr">{onPhone ? clockOf(moment.at) : ""}</time><span className="min-w-0 [overflow-wrap:anywhere]" dir="auto"><Marked text={moment.text} query={query} /></span></p>)}
        {entry.intention && <p className="text-foreground-muted [overflow-wrap:anywhere]" dir="auto">{n("intention", { text: entry.intention })}</p>}
        {facts.length > 0 && <p className="text-foreground-muted" dir="auto">{facts.join(" · ")}</p>}
        {isEditable(entry.entry_date, today) && <Link href={`/journal?jour=${entry.entry_date}`} className="inline-flex min-h-11 items-center font-semibold ev-accent">{n(entry.closed ? "edit" : "finish")}</Link>}
      </div>}
      <div className="mt-0.5 flex items-center justify-between gap-2 text-sm text-foreground-muted">
        <span>{[entry.rating ? t(`evening.rating.labels.${entry.rating}`) : entry.closed ? n("noRating") : null, count ? n(count === 1 ? "momentsOne" : "moments", { count }) : null].filter(Boolean).join(", ")}</span>
        <button type="button" onClick={onStar} aria-pressed={entry.starred} aria-label={`${n("star")}, ${longDay(entry.entry_date)}`} className={`-me-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl ${entry.starred ? "ev-star-on" : ""}`} data-evening-star={entry.entry_date}><Icon name={entry.starred ? "star-fill" : "star"} size={20} /></button>
      </div>
    </div>
  </article>;
}

/** The notebook: every page, newest first, found again by a word, a face or the star; forgotten evenings still open; one year ago. */
export function EveningNotebook({ today, entries, query: asked, day }: { today: string; entries: EveningEntry[]; query: string; day: string | null }) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`evening.notebook.${key}`, vars);
  const longDay = useLongDay();
  const toast = useToast();
  const [query, setQuery] = useState(asked);
  const [rating, setRating] = useState(0);
  const [starred, setStarred] = useState(false);
  const [open, setOpen] = useState<string | null>(day);
  const [stars, setStars] = useState<Record<string, boolean>>({});
  const [limit, setLimit] = useState(() => Math.max(STEP, entries.findIndex((entry) => entry.entry_date === day) + 5));

  useEffect(() => { if (day) document.getElementById(`soir-${day}`)?.scrollIntoView({ block: "center" }); }, [day]);

  const all = entries.map((entry) => entry.entry_date in stars ? { ...entry, starred: stars[entry.entry_date] } : entry);
  const plain = !query.trim() && !rating && !starred;
  const pages = filterPages(all, { query: query.trim(), rating, starred });
  const known = new Set(entries.map((entry) => entry.entry_date));
  const first = entries.at(-1)?.entry_date ?? today;
  // Evenings forgotten since the first page, while they can still be written.
  const forgotten = plain ? Array.from({ length: EDIT_DAYS }, (_, i) => addDays(today, -(i + 1))).filter((date) => date > first && !known.has(date)) : [];
  const rows: { date: string; entry?: EveningEntry }[] = [...pages.slice(0, limit).map((entry) => ({ date: entry.entry_date, entry })), ...forgotten.map((date) => ({ date }))]
    .sort((a, b) => b.date.localeCompare(a.date));
  const memory = plain ? entries.find((entry) => entry.entry_date === yearAgo(today) && entry.closed) : undefined;

  const star = (entry: EveningEntry) => {
    const next = !entry.starred;
    setStars((now) => ({ ...now, [entry.entry_date]: next }));
    const undo = () => { setStars((now) => ({ ...now, [entry.entry_date]: !next })); toast.error(t("evening.error")); };
    void setPageStarred(entry.entry_date, next).then((result) => { if (result.error) undo(); }, undo);
  };

  return <div className="mx-auto max-w-xl" data-evening-notebook>
    <JournalTabs current="notebook" />
    <div className="mt-5 flex items-baseline justify-between gap-3">
      <h1 className="text-[27px] font-extrabold leading-tight tracking-tight">{n("title")}</h1>
      <p className="text-sm text-foreground-muted" data-evening-count={entries.length}>{entries.length === 1 ? n("countOne") : n("count", { count: entries.length })}</p>
    </div>

    {entries.length > 0 && <>
      <div className="relative mt-4">
        <Icon name="magnifying-glass" size={18} className="pointer-events-none absolute start-4 top-[15px] text-foreground-muted" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={60} placeholder={n("search")} aria-label={n("search")} dir={query ? "auto" : undefined} className="ev-field !ps-11" data-evening-search />
      </div>
      <div className="mt-2.5 grid grid-cols-6 gap-2" role="group" aria-label={n("filter")}>
        {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-pressed={rating === value} aria-label={t(`evening.rating.labels.${value}`)} onClick={() => setRating(rating === value ? 0 : value)} className="ev-face !h-11 !rounded-[14px]" style={ratingStyle(value)} data-evening-filter={value}><Face rating={value} size={24} /></button>)}
        <button type="button" aria-pressed={starred} aria-label={n("starred")} onClick={() => setStarred(!starred)} className="ev-face !h-11 !rounded-[14px]" style={{ "--r": "var(--ev-star)" } as CSSProperties} data-evening-filter="starred"><Icon name={starred ? "star-fill" : "star"} size={22} /></button>
      </div>
    </>}

    {memory && <section className="ev-ago" data-evening-year-ago>
      <p className="text-sm font-semibold text-[#dbe6f6]">{n("yearAgo")}</p>
      <p className="mt-1 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]" dir="auto">{memory.body || t(`evening.rating.labels.${memory.rating ?? 3}`)}</p>
    </section>}

    <div className="mt-1" data-evening-pages>
      {rows.map(({ date, entry }, index) => {
        const month = date.slice(0, 7);
        const left = EDIT_DAYS - Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
        return <Fragment key={date}>
          {index > 0 && month !== rows[index - 1].date.slice(0, 7) && <h2 className="pb-1 pt-7 text-[17px] font-bold tracking-tight first-letter:uppercase">{longDay(`${month}-15`, { month: "long", year: "numeric" })}</h2>}
          {entry ? <Page entry={entry} today={today} open={open === date} query={query} onOpen={() => setOpen(open === date ? null : date)} onStar={() => star(entry)} />
            : <div className="ev-page items-center" data-evening-forgotten={date}>
              <DateTile day={date} />
              <div className="flex min-w-0 items-center justify-between gap-3">
                <p className="text-sm text-foreground-muted">{left > 0 ? n("openDays", { count: left }) : n("openDay")}</p>
                <Link href={`/journal?jour=${date}`} aria-label={`${n("write")}, ${longDay(date)}`} className="inline-flex min-h-11 shrink-0 items-center rounded-[14px] bg-[var(--ev-field)] px-4 text-sm font-semibold">{n("write")}</Link>
              </div>
            </div>}
        </Fragment>;
      })}
    </div>
    {pages.length > limit && <button type="button" onClick={() => setLimit(limit + STEP)} className="mt-4 min-h-12 w-full rounded-2xl bg-[var(--ev-field)] text-[15px] font-semibold" data-evening-more>{n("more")}</button>}
    {!pages.length && !forgotten.length && <p className="px-3 py-12 text-center text-foreground-muted" data-evening-none>{n(entries.length ? "none" : "empty")}</p>}
  </div>;
}
