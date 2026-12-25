"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { addMoment, removeMoment, saveEvening } from "@/lib/actions/evening";
import { clearJournalDrafts, toDraft, useJournalDraft, writeDraft, type JournalDraft } from "@/lib/offline/journal-draft";
import { pendingEvening, pendingMoments } from "@/lib/offline/outbox-core";
import { getOutbox, queueable, setOutbox, useLocalToday, useOutbox } from "@/lib/offline/outbox";
import { currentStreak, isEditable, LIMITS, longestStreak, questionsFor, sortMoments, wordCount, type EveningEntry, type EveningFacts, type Moment } from "@/lib/evening";
import { EveningSky } from "@/components/evening/evening-sky";
import { Face, JournalTabs, ratingStyle, useLongDay } from "@/components/evening/evening-ui";
import { Icon } from "@/components/ui/icon";

type Props = { day: string; explicit: boolean; entry: EveningEntry | null; facts: EveningFacts; days: string[]; encrypted: boolean };

const newId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** The day's page: moments through the day, then a face, some words and tomorrow's intention, and the day is closed. */
export function EveningView({ day, explicit, entry, facts, days, encrypted }: Props) {
  const { t } = useLanguage();
  const e = (key: string, vars?: Record<string, string | number>) => t(`evening.${key}`, vars);
  const router = useRouter();
  const toast = useToast();
  const longDay = useLongDay();
  const phoneToday = useLocalToday();
  const outbox = useOutbox();
  const draft = useJournalDraft(day);
  const [saved, setSaved] = useState<JournalDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [added, setAdded] = useState<Moment[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [line, setLine] = useState("");
  const [missing, setMissing] = useState(false);
  const [pending, startTransition] = useTransition();
  const field = useRef<HTMLTextAreaElement>(null);

  // The server guessed the day from the time zone; the phone's own date wins when no day was asked for.
  useEffect(() => {
    if (!explicit && phoneToday && phoneToday !== day && isEditable(phoneToday, phoneToday)) router.replace(`/journal?jour=${phoneToday}`);
  }, [explicit, day, phoneToday, router]);

  const isToday = phoneToday === day;
  const base = toDraft(pendingEvening(outbox, day)) ?? saved ?? (entry?.closed ? entry : null);
  const closed = !!base && !draft && !editing;
  const questions = questionsFor(facts);
  const page: JournalDraft = draft ?? base ?? { rating: facts.mood?.score ?? null, prompt: questions[0], body: "", intention: "" };
  const prompt = questions.includes(page.prompt) ? page.prompt : "good";
  const question = prompt === "sport" ? e("prompts.sport", { name: facts.sport!.name || e("facts.sport"), minutes: facts.sport!.minutes })
    : prompt === "habits" ? e(facts.habits!.done >= facts.habits!.total ? "prompts.habitsAll" : "prompts.habits", facts.habits!) : e(`prompts.${prompt}`);
  const moments = sortMoments([...(entry?.moments ?? []), ...pendingMoments(outbox, day), ...added]).filter((moment) => !removed.includes(moment.id));
  const change = (patch: Partial<JournalDraft>) => { setMissing(false); writeDraft(day, { rating: page.rating, prompt, body: page.body, intention: page.intention, ...patch }); };

  // The page grows with the text; the browsers that do it alone need nothing.
  const { body } = page;
  useEffect(() => {
    const el = field.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [body, closed]);

  const written = [...new Set(base ? [...days, day] : days)];
  const streak = currentStreak(written, day);
  const headline = written.length <= 1 ? e("done.first") : streak > 1 ? e("done.streak", { count: streak }) : null;
  const best = streak > 2 && streak >= longestStreak(written);
  const words = wordCount(page.body), left = LIMITS.body - page.body.length;

  const note = (event: FormEvent) => {
    event.preventDefault();
    const text = line.trim().replace(/\s+/g, " ");
    if (!text) return;
    if (moments.length >= LIMITS.moments) { toast.error(e("moment.full")); return; }
    const moment = { id: newId(), at: new Date().toISOString(), text };
    setAdded((list) => [...list, moment]);
    setLine("");
    const undo = (message: string) => { setAdded((list) => list.filter((item) => item.id !== moment.id)); setLine((now) => now || text); toast.error(message); };
    void queueable({ kind: "moment", date: day, moment }, () => addMoment(day, moment))().then((result) => {
      if (result.error) undo(e(result.error === "schema" ? "schema" : result.error === "full" ? "moment.full" : result.error === "locked" ? "locked" : "error"));
      else if ("queued" in result) toast.info(e("queued"));
    }, () => undo(e("error")));
  };

  const drop = (id: string) => {
    setRemoved((list) => [...list, id]);
    // Still on the phone: it is simply never sent.
    if (pendingMoments(getOutbox(), day).some((moment) => moment.id === id)) { setOutbox(getOutbox().filter((item) => item.kind !== "moment" || item.moment.id !== id)); setAdded((list) => list.filter((item) => item.id !== id)); return; }
    const undo = () => { setRemoved((list) => list.filter((item) => item !== id)); toast.error(e("error")); };
    void removeMoment(day, id).then((result) => { if (result.error) undo(); }, undo);
  };

  const close = () => {
    if (page.rating === null && !page.body.trim()) { setMissing(true); return; }
    const input = { entry_date: day, rating: page.rating, prompt, body: page.body.trim(), intention: page.intention.trim() };
    startTransition(async () => {
      try {
        const result = await queueable({ kind: "evening", input }, () => saveEvening(input))();
        if (result.error) { toast.error(e(result.error === "schema" ? "schema" : result.error === "locked" ? "locked" : "error")); return; }
        if ("queued" in result) toast.info(e("queued"));
        // The page is known as saved before its draft goes, so the empty form never flashes.
        flushSync(() => { setSaved(toDraft(input)); setEditing(false); });
        writeDraft(day, null);
        clearJournalDrafts((other) => !phoneToday || isEditable(other, phoneToday));
        window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      } catch {
        toast.error(e("error"));
      }
    });
  };

  return <div className="mx-auto max-w-xl space-y-5" data-evening data-evening-day={day}>
    <JournalTabs current="evening" />
    {phoneToday && !isToday && <p className="rounded-2xl bg-[var(--ev-soft)] px-4 py-3 text-sm font-semibold" data-evening-past>{e("past", { day: longDay(day) })}</p>}
    <EveningSky day={day} today={isToday} facts={facts} moments={moments} closed={closed} onRemove={drop} />

    {closed ? <section className="ev-in" aria-live="polite" data-evening-closed>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight" data-evening-streak={streak}>{headline ?? e("done.saved")}</h2>
          {headline && <p className="text-sm text-foreground-muted">{e("done.saved")}{best ? ` ${e("done.best")}` : ""}</p>}
        </div>
        {page.rating && <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--r)] text-[#14141a]" style={ratingStyle(page.rating)} role="img" aria-label={e(`rating.labels.${page.rating}`)}><Face rating={page.rating} /></span>}
      </div>
      {page.body && <p className="mt-4 whitespace-pre-line text-lg leading-relaxed [overflow-wrap:anywhere]" dir="auto" data-evening-text>{page.body}</p>}
      {page.intention && <div className="mt-5 rounded-2xl bg-[var(--ev-field)] px-4 py-3.5" data-evening-tomorrow>
        <p className="text-sm text-foreground-muted">{e("done.tomorrow")}</p>
        <p className="font-semibold [overflow-wrap:anywhere]" dir="auto">{page.intention}</p>
      </div>}
      <Link href="/journal/carnet" className="ev-main mt-5" data-evening-to-notebook>{e("done.notebook")}</Link>
      <button type="button" onClick={() => setEditing(true)} className="mt-1 min-h-11 w-full text-[15px] font-semibold ev-accent" data-evening-edit>{e("done.edit")}</button>
    </section> : <>
      {isToday && <form onSubmit={note} className="!mt-3 flex gap-2" data-evening-moment-form>
        <input value={line} onChange={(event) => setLine(event.target.value)} maxLength={LIMITS.moment} placeholder={e("moment.placeholder")} aria-label={e("moment.placeholder")} autoComplete="off" enterKeyHint="done" dir={line ? "auto" : undefined} className="ev-field" data-evening-moment />
        <button type="submit" aria-label={e("moment.add")} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-foreground text-background transition active:scale-95" data-evening-moment-add><Icon name="plus" size={20} /></button>
      </form>}

      <section aria-labelledby="ev-rating">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="ev-rating" className="text-[17px] font-bold tracking-tight">{e("rating.title")}</h2>
          {page.rating && <span className="text-sm text-foreground-muted" data-evening-rating-label>{e(`rating.labels.${page.rating}`)}</span>}
        </div>
        <div className="mt-2.5 grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-pressed={page.rating === value} aria-label={e(`rating.labels.${value}`)} onClick={() => change({ rating: page.rating === value ? null : value })}
            className="ev-face" style={ratingStyle(value)} data-evening-rating={value}><Face rating={value} /></button>)}
        </div>
        {!draft && !base && facts.mood && <p className="mt-2 text-[13px] text-foreground-muted">{e("rating.hint")}</p>}
      </section>

      <section className="ev-sheet">
        <div className="flex items-start justify-between gap-3">
          <label htmlFor="ev-body" className="text-[17px] font-bold leading-snug tracking-tight" data-evening-question={prompt}><span key={prompt} className="ev-in block text-balance">{question}</span></label>
          <button type="button" onClick={() => change({ prompt: questions[(questions.indexOf(prompt) + 1) % questions.length] })} aria-label={e("prompts.another")} className="ev-round" data-evening-another><Icon name="arrows-clockwise" size={20} /></button>
        </div>
        <textarea ref={field} id="ev-body" rows={5} maxLength={LIMITS.body} value={page.body} onChange={(event) => change({ body: event.target.value })} placeholder={e("prompts.placeholder")} dir={page.body ? "auto" : undefined} data-evening-body />
        <p className="text-sm tabular-nums text-foreground-muted" data-evening-words>{left <= 200 ? e("words.left", { count: left }) : !words ? e("words.none") : words === 1 ? e("words.one") : e("words.many", { count: words })}</p>
      </section>

      <section>
        <label htmlFor="ev-intention" className="text-[17px] font-bold tracking-tight">{e("tomorrow.title")}</label>
        <input id="ev-intention" maxLength={LIMITS.intention} value={page.intention} onChange={(event) => change({ intention: event.target.value })} placeholder={e("tomorrow.placeholder")} autoComplete="off" dir={page.intention ? "auto" : undefined} className="ev-field mt-2.5" data-evening-intention />
      </section>

      <div>
        {missing && <p role="alert" className="mb-2.5 text-center text-sm font-semibold text-danger" data-evening-need>{e("need")}</p>}
        <button type="button" onClick={close} disabled={pending} className="ev-main" data-evening-close><Icon name="moon-stars" size={20} />{e(base ? "update" : "close")}</button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-foreground-muted" data-evening-privacy><Icon name="lock-key" size={16} />{e(encrypted ? "privacyEncrypted" : "privacy")}</p>
      </div>
    </>}
  </div>;
}
