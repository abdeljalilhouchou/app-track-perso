"use client";

import { useEffect, useMemo, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { saveEvening } from "@/lib/actions/evening";
import { pendingEvening } from "@/lib/offline/outbox-core";
import { queueable, useLocalToday, useOutbox } from "@/lib/offline/outbox";
import { addDays, currentStreak, dayFill, isEditable, LIMITS, longestStreak, PROMPTS, timelineOf, type EveningEntry, type EveningFacts, type Prompt } from "@/lib/evening";
import { Face, KindIcon, MoonGlyph, ratingStyle, SunGlyph, useClock, useFactText, useLongDay } from "@/components/evening/evening-ui";

type Props = { day: string; explicit: boolean; entry: EveningEntry | null; facts: EveningFacts; recent: EveningEntry[]; days: string[] };

const STARS = [[18, 64, 0], [52, 88, .8], [96, 56, 1.6], [30, 80, .4], [70, 72, 2.1], [12, 30, 1.2]];

function Row({ kind, facts, index }: { kind: Parameters<ReturnType<typeof useFactText>>[0]; facts: EveningFacts; index: number }) {
  const { t } = useLanguage();
  const text = useFactText()(kind, facts);
  const clock = useClock((facts[kind] as { at?: string | null }).at ?? null);
  return <li className={`ev-row ev-in ev-k-${kind}`} style={{ ["--i" as string]: index } as CSSProperties} data-evening-fact={kind}>
    <span className="ev-icon"><KindIcon kind={kind} /></span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-bold">{text.label}</span>
      <span className="block text-xs font-semibold tabular-nums text-foreground-muted">{clock || t("evening.timeline.allDay")}</span>
    </span>
    <span className="ev-pill" dir="ltr">{text.value}</span>
  </li>;
}

/** The evening: the day in order, a rating, one sentence and tomorrow's intention, then the day is closed. */
export function EveningView({ day, explicit, entry, facts, recent, days }: Props) {
  const { t } = useLanguage();
  const e = (key: string, vars?: Record<string, string | number>) => t(`evening.${key}`, vars);
  const router = useRouter();
  const toast = useToast();
  const longDay = useLongDay();
  const outbox = useOutbox();
  const queued = useMemo(() => pendingEvening(outbox, day), [outbox, day]);
  const start = (queued ?? entry) as Partial<EveningEntry> | null;
  const [rating, setRating] = useState<number | null>(start?.rating ?? facts.mood?.score ?? null);
  const [prompt, setPrompt] = useState<Prompt>((start?.prompt as Prompt) ?? "good");
  const [body, setBody] = useState(start?.body ?? "");
  const [intention, setIntention] = useState(start?.intention ?? "");
  const [closed, setClosed] = useState(!!start);
  const [savedDays, setSavedDays] = useState<string[]>(days);
  const [pending, startTransition] = useTransition();
  const phoneToday = useLocalToday();

  // The server guessed the day from the time zone; the phone's own date wins when no day was asked for.
  useEffect(() => {
    if (!explicit && phoneToday && phoneToday !== day && isEditable(phoneToday, phoneToday)) router.replace(`/journal?jour=${phoneToday}`);
  }, [explicit, day, phoneToday, router]);

  const rows = timelineOf(facts);
  const fill = dayFill(facts, closed || !!body.trim());
  const ring = 2 * Math.PI * 34;
  const pastDay = phoneToday && day !== phoneToday;
  const streak = currentStreak(savedDays, day);
  const best = longestStreak(savedDays);
  const ratingOf = (date: string) => date === day ? rating : recent.find((item) => item.entry_date === date)?.rating ?? null;
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));

  const close = () => {
    if (rating === null && !body.trim()) { toast.error(e("need")); return; }
    const input = { entry_date: day, rating, prompt, body: body.trim(), intention: intention.trim() };
    startTransition(async () => {
      try {
        const result = await queueable({ kind: "evening", input }, () => saveEvening(input))();
        if (result.error) { toast.error(result.error === "schema" ? e("schema") : e("error")); return; }
        if ("queued" in result) toast.info(e("queued"));
        setSavedDays((list) => list.includes(day) ? list : [...list, day]);
        setClosed(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        toast.error(e("error"));
      }
    });
  };

  return <div className="mx-auto max-w-xl space-y-4" data-evening data-evening-day={day}>
    <header className="ev-hero" data-evening-hero>
      {STARS.map(([x, y, d], i) => <span key={i} className="ev-star" aria-hidden style={{ insetInlineStart: `${x}%`, top: `${y / 4}%`, ["--d" as string]: `${d}s` } as CSSProperties} />)}
      <div className="flex items-center gap-3">
        <Link href="/journal/carnet" aria-label={e("notebook.title")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20" data-evening-notebook-link>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></svg>
        </Link>
        <p className="min-w-0 flex-1 truncate text-xs font-bold uppercase tracking-[.1em] text-[#c4b5fd]">{longDay(day)}</p>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-[30px] font-black leading-[1.05] tracking-tight">{e("hero")}</h1>
          <p className="mt-2 text-[13.5px] text-[#ddd6fe]" data-evening-fill>{fill.filled === fill.total ? e("fillDone") : e("fill", { filled: fill.filled, total: fill.total })}</p>
        </div>
        <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden className="shrink-0">
          <circle cx="42" cy="42" r="34" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="8" />
          <circle className="ev-ring" cx="42" cy="42" r="34" fill="none" stroke="#fbbf24" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${fill.share * ring} ${ring}`} transform="rotate(-90 42 42)" />
          <path d="M50 30a13 13 0 1 0 4 19 10 10 0 0 1-4-19z" fill="#fde68a" />
        </svg>
      </div>
    </header>

    {pastDay && <p className="rounded-2xl bg-[var(--ev-soft)] px-4 py-3 text-sm font-semibold" data-evening-past>{e("past", { day: longDay(day) })}</p>}

    {closed ? <section className="flex flex-col items-center gap-3.5 px-1 pt-2 text-center" aria-live="polite" data-evening-closed>
      <span className="ev-moon"><MoonGlyph size={44} /></span>
      <h2 className="text-[26px] font-black">{e("done.title")}</h2>
      <p className="text-[15px] text-foreground-muted" data-evening-streak={streak}>{streak <= 1 ? e("done.first") : streak >= best ? e("done.best", { count: streak }) : e("done.streak", { count: streak })}</p>
      <div className="flex gap-1.5" role="img" aria-label={e("done.week")}>
        {week.map((date) => <span key={date} className={`ev-day w-[30px] !h-[30px] ${ratingOf(date) ? "is-rated" : ""} ${date === day ? "is-today" : ""}`} style={ratingStyle(ratingOf(date))} />)}
      </div>
      {intention.trim() && <div className="ev-morning w-full text-start" data-evening-tomorrow>
        <p className="text-[11px] font-extrabold uppercase tracking-[.1em] ev-accent">{e("done.tomorrow")}</p>
        <p className="mt-1 text-[15px] font-semibold">{intention.trim()}</p>
      </div>}
      <Link href="/journal/carnet" className="grid min-h-[54px] w-full place-items-center rounded-[18px] bg-foreground font-extrabold text-background" data-evening-to-notebook>{e("done.notebook")}</Link>
      <button type="button" onClick={() => setClosed(false)} className="min-h-11 text-sm font-bold ev-accent" data-evening-edit>{e("done.edit")}</button>
    </section> : <>
      <section className="ev-card" aria-labelledby="ev-timeline">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="ev-timeline" className="text-[15px] font-extrabold">{e("timeline.title")}</h2>
          <span className="text-xs font-semibold text-foreground-muted">{e("timeline.auto")}</span>
        </div>
        {rows.length
          ? <ol className="flex flex-col gap-2" data-evening-timeline>{rows.map((row, index) => <Row key={row.kind} kind={row.kind} facts={facts} index={index} />)}</ol>
          : <p className="text-sm text-foreground-muted" data-evening-timeline-empty>{e("timeline.empty")}</p>}
      </section>

      <section className="ev-card space-y-3" aria-labelledby="ev-rating">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="ev-rating" className="text-[15px] font-extrabold">{e("rating.title")}</h2>
          {rating && <span className="text-[13px] font-bold ev-accent" data-evening-rating-label>{e(`rating.labels.${rating}`)}</span>}
        </div>
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-pressed={rating === value} aria-label={e(`rating.labels.${value}`)} onClick={() => setRating(rating === value ? null : value)}
            className="ev-face" style={ratingStyle(value)} data-evening-rating={value}><Face rating={value} /></button>)}
        </div>
        {facts.mood && <p className="text-[12.5px] text-foreground-muted">{e("rating.hint")}</p>}
      </section>

      <section className="ev-card space-y-3">
        <label htmlFor="ev-body" className="block text-[15px] font-extrabold" data-evening-question>{e(`prompts.${prompt}.question`)}</label>
        <div className="bk-chips -mx-[18px] flex gap-2 overflow-x-auto px-[18px] pb-0.5" role="group" aria-label={e(`prompts.${prompt}.question`)}>
          {PROMPTS.map((item) => <button key={item} type="button" aria-pressed={prompt === item} onClick={() => setPrompt(item)} className="ev-chip" data-evening-prompt={item}>{e(`prompts.${item}.chip`)}</button>)}
        </div>
        <textarea id="ev-body" rows={4} maxLength={LIMITS.body} value={body} onChange={(event) => setBody(event.target.value)} placeholder={e(`prompts.${prompt}.placeholder`)} className="ev-field" data-evening-body />
        <p className="text-end text-xs tabular-nums text-foreground-muted" dir="ltr">{e("count", { count: body.length, max: LIMITS.body })}</p>
      </section>

      <section className="ev-morning space-y-2.5">
        <div className="flex items-center gap-2.5"><span className="ev-sun"><SunGlyph /></span><label htmlFor="ev-intention" className="text-[15px] font-extrabold">{e("tomorrow.title")}</label></div>
        <input id="ev-intention" maxLength={LIMITS.intention} value={intention} onChange={(event) => setIntention(event.target.value)} placeholder={e("tomorrow.placeholder")} className="ev-field !min-h-[50px] !bg-[var(--ev-card)] !py-0" data-evening-intention />
        <p className="text-[12.5px] text-foreground-muted">{e("tomorrow.hint")}</p>
      </section>

      <button type="button" onClick={close} disabled={pending} className="ev-close" data-evening-close>{start ? e("update") : e("close")}</button>
      <p className="text-center text-[12.5px] text-foreground-muted">{e("privacy")}</p>
    </>}
  </div>;
}
