"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type CSSProperties, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useLanguage } from "@/components/language-provider";
import { useActionToast } from "@/components/toast/use-action-toast";
import { useToast } from "@/components/toast/toast-provider";
import { waterLook } from "@/components/toast/water-look";
import { streakLine } from "@/components/habits/streak-line";
import { Face, RATING_COLORS } from "@/components/evening/evening-ui";
import { setHabitCount, toggleHabitLog } from "@/lib/actions/habits";
import { quickLogMood } from "@/lib/actions/mood";
import { addWater, deleteMeals, repeatMeal } from "@/lib/actions/nutrition";
import { addMoment, saveEvening, setIntentionDone } from "@/lib/actions/evening";
import { addDays, LIMITS, morningIntention } from "@/lib/evening";
import type { EveningSummary } from "@/lib/evening-data";
import { useJournalDraft, writeDraft } from "@/lib/offline/journal-draft";
import { pendingEvening } from "@/lib/offline/outbox-core";
import { queueable, useLocalToday, useOutbox } from "@/lib/offline/outbox";
import { homeTasks, type HomeTask, type PendingHabit, type UsualMeal } from "@/lib/home";
import { useModulesOff } from "@/components/modules/modules-provider";
import { EmojiIcon, Icon, type IconName } from "@/components/ui/icon";

const localeOf = (language: string) => (language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR");

// The reader's hour, not the server's: the server renders with midday, the phone then corrects it.
const subscribeHour = (callback: () => void) => {
  const timer = window.setInterval(callback, 60_000);
  return () => window.clearInterval(timer);
};
const useHour = () => useSyncExternalStore(subscribeHour, () => new Date().getHours(), () => 12);

const LATER_KEY = "evening-intention-later";
const noop = () => () => {};
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
/** Rows shown under the card; the others wait behind one line. */
const ROWS = 4;

export type DayBar = { key: "habits" | "meals" | "water" | "mood"; share: number; value: string; muted?: boolean };
export type HomeHabit = PendingHabit & { done: boolean };

/**
 * What to do now: one thing at a time in a card that does it on the spot (tick, mood, glass of
 * water, usual meal, line for the journal), the next ones under it, and what is already done.
 */
export function HomeNow({ today, isoWeekday, habits, mood, waterMl, waterGoal, meals, usual, sportDone, sportGoal, evening }: {
  today: string;
  isoWeekday: number;
  habits: HomeHabit[];
  mood: number | null;
  waterMl: number;
  waterGoal: number;
  /** The kinds of meal logged today. */
  meals: string[];
  usual: UsualMeal[];
  sportDone: number;
  sportGoal: number;
  /** null when the journal is off. */
  evening: EveningSummary | null;
}) {
  const { t, language } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`home.now.${key}`, vars);
  const run = useActionToast();
  const toast = useToast();
  const hour = useHour();
  const off = useModulesOff();
  const [pending, startTransition] = useTransition();
  const locale = localeOf(language);
  const litres = (ml: number) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(ml / 1000)} L`;

  // What was just done here, ahead of the server's answer (or kept for later without network).
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [drunk, setDrunk] = useState({ seen: waterMl, ml: waterMl });
  const water = drunk.seen === waterMl ? drunk.ml : waterMl;
  const [focus, setFocus] = useState<string | null>(null);
  const [late, setLate] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const isDone = (habit: HomeHabit) => marks[habit.id] ?? habit.done;
  const moodNow = picked ?? mood;

  // The journal follows the phone's date.
  const day = useLocalToday() || today;
  const outbox = useOutbox();
  const draft = useJournalDraft(day);
  const [closedNow, setClosedNow] = useState(false);
  const [noted, setNoted] = useState(0);
  const [intentionHidden, setIntentionHidden] = useState(false);
  const laterDay = useSyncExternalStore(noop, () => localStorage.getItem(LATER_KEY) ?? "", () => "");
  const tonight = evening?.recent.find((entry) => entry.entry_date === day) ?? null;
  const yesterday = evening?.recent.find((entry) => entry.entry_date === addDays(day, -1)) ?? null;
  const closed = closedNow || !!tonight?.closed || !!pendingEvening(outbox, day);
  const intention = intentionHidden || laterDay === day ? null : morningIntention(yesterday);
  const moments = (tonight?.moments.length ?? 0) + noted;

  const tasks = homeTasks({
    hour, isoWeekday, habits: habits.filter((habit) => !isDone(habit)), moodLogged: moodNow !== null, waterMl: water, waterGoal,
    meals, usualMeals: usual.map((plate) => plate.meal), sportDone, sportGoal, journal: evening && !closed ? { intention } : null, off,
  });
  const present = tasks.filter((task) => task.now).sort((a, b) => late.indexOf(a.key) - late.indexOf(b.key));
  const current = tasks.find((task) => task.key === focus) ?? present[0] ?? null;
  const next = present.filter((task) => task !== current);
  const waiting = [...next.slice(ROWS), ...tasks.filter((task) => !task.now && task !== current)];
  const done = habits.filter(isDone);

  // After an action the button is gone: the keyboard goes on from the new card.
  const card = useRef<HTMLElement>(null);
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    if (!moved) return;
    const timer = window.setTimeout(() => {
      const box = card.current?.getBoundingClientRect();
      card.current?.focus({ preventScroll: true });
      if (box && box.top < 0) card.current?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [moved]);
  const show = (key: string | null) => { setFocus(key); setMoved((count) => count + 1); };
  const leave = () => show(null);

  const setMark = (id: string, value: boolean | null) => setMarks((all) => { const rest = { ...all }; if (value === null) delete rest[id]; else rest[id] = value; return rest; });
  const isCount = (habit: HomeHabit | PendingHabit) => habit.kind === "count";
  const write = (habit: PendingHabit, value: number) => (isCount(habit) ? () => setHabitCount(habit.id, today, value) : queueable({ kind: "habit", habitId: habit.id, date: today }, () => toggleHabitLog(habit.id, today)));
  const finish = (habit: PendingHabit) => {
    setMark(habit.id, true);
    leave();
    startTransition(async () => {
      const result = await run(write(habit, habit.goal ?? 1), {
        success: habit.name,
        look: { emoji: habit.icon, color: habit.color, detail: habit.weekly ? t("toast.habit.done") : streakLine(t, habit.streak + 1, false) },
        undo: { run: async () => { const back = await write(habit, habit.value ?? 0)(); if (!back.error) setMark(habit.id, false); return back; } },
      });
      if (!result || result.error) setMark(habit.id, null);
    });
  };
  const untick = (habit: HomeHabit) => {
    setMark(habit.id, false);
    startTransition(async () => {
      const result = await run(write(habit, 0));
      if (!result || result.error) setMark(habit.id, null);
    });
  };
  const addOne = (habit: PendingHabit) => {
    const value = (habit.value ?? 0) + 1;
    if (value >= (habit.goal ?? 1)) { finish(habit); return; }
    startTransition(async () => void (await run(() => setHabitCount(habit.id, today, value))));
  };
  const drink = (ml: number) => {
    const total = water + ml;
    setDrunk({ seen: waterMl, ml: total });
    if (total >= waterGoal) leave(); else setFocus("water");
    startTransition(async () => {
      const result = await run(queueable({ kind: "water", date: today, ml }, () => addWater(ml)), {
        success: n("waterAdded", { ml }),
        look: waterLook(t, locale, water, total, waterGoal),
        undo: { run: async () => { const back = await addWater(-ml); if (!back.error) setDrunk((now) => ({ ...now, ml: now.ml - ml })); return back; } },
      });
      if (!result || result.error) setDrunk((now) => ({ ...now, ml: now.ml - ml }));
    });
  };
  const feel = (score: number) => {
    setPicked(score);
    leave();
    const fields = { entry_date: today, mood_score: String(score), energy_level: "3", notes: "" };
    startTransition(async () => {
      const result = await run(queueable({ kind: "mood", date: today, fields }, () => quickLogMood(today, score)), { success: n("moodSaved"), look: { icon: "smiley", color: RATING_COLORS[score], detail: t(`evening.rating.labels.${score}`) } });
      if (!result || result.error) setPicked(null);
    });
  };
  const eat = (plate: UsualMeal) => startTransition(async () => {
    let ids: string[] = [];
    const result = await run(async () => { const added = await repeatMeal(plate.date, plate.meal); ids = added.ids ?? []; return added; }, {
      success: n("mealSaved"),
      look: { icon: "fork-knife", color: "var(--nutrition)", detail: `${plate.name} · ${plate.kcal} kcal` },
      undo: { run: () => deleteMeals(ids) },
    });
    if (result && !result.error) leave();
  });
  const keepIntention = () => startTransition(async () => {
    if (!yesterday) return;
    const result = await run(() => setIntentionDone(yesterday.entry_date, true).catch(() => ({ error: t("evening.error") })), { success: t("evening.tile.bravo") });
    if (result && !result.error) { setIntentionHidden(true); leave(); }
  });
  const journalError = (error: string) => toast.error(error === "locked" || error === "schema" ? n("closeLocked") : t(error === "full" ? "evening.moment.full" : "evening.error"));
  const body = draft?.body ?? tonight?.body ?? "";
  const page = { rating: draft?.rating ?? tonight?.rating ?? null, prompt: draft?.prompt ?? tonight?.prompt ?? "good", intention: draft?.intention ?? tonight?.intention ?? "" } as const;
  const closeDay = (event: FormEvent) => {
    event.preventDefault();
    if (!body.trim() && page.rating === null) { toast.error(n("closeEmpty")); return; }
    const input = { entry_date: day, ...page, body: body.trim(), intention: page.intention.trim() };
    startTransition(async () => {
      try {
        const result = await queueable({ kind: "evening", input }, () => saveEvening(input))();
        if (result.error) { journalError(result.error); return; }
        setClosedNow(true);
        writeDraft(day, null);
        leave();
        if ("queued" in result) toast.info(t("evening.queued")); else toast.success(n("closeSaved"), { icon: "moon-stars" });
      } catch { toast.error(t("evening.error")); }
    });
  };
  const noteMoment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("moment") ?? "").trim().replace(/\s+/g, " ");
    if (!text) return;
    const moment = { id: newId(), at: new Date().toISOString(), text };
    startTransition(async () => {
      try {
        const result = await queueable({ kind: "moment", date: day, moment }, () => addMoment(day, moment))();
        if (result.error) { journalError(result.error); return; }
        setNoted((count) => count + 1);
        leave();
        if ("queued" in result) toast.info(t("evening.queued")); else toast.success(n("momentSaved"), { icon: "pencil-simple", detail: text });
      } catch { toast.error(t("evening.error")); }
    });
  };
  const postpone = (key: string) => {
    if (key === "intention") { localStorage.setItem(LATER_KEY, day); setIntentionHidden(true); leave(); return; }
    if (tasks.length < 2) { toast.info(n("lastOne")); return; }
    setLate((keys) => [...keys.filter((other) => other !== key), key]);
    leave();
  };

  const streak = (habit: PendingHabit) => (habit.streak > 1 ? n(habit.weekly ? "weeks" : "days", { count: habit.streak }) : null);
  /** How a task looks, in the card and in its row. */
  const look = (task: HomeTask): { icon: ReactNode; color: string; title: string; hint: string } => {
    const icon = (name: IconName) => <Icon name={name} />;
    switch (task.type) {
      case "intention": return { icon: icon("sun-horizon"), color: "var(--mood)", title: task.text, hint: t("evening.tile.morning") };
      case "habit": {
        const { habit } = task;
        return { icon: <EmojiIcon emoji={habit.icon} color="currentColor" />, color: habit.color, title: habit.name, hint: task.late ? n(`late.${habit.moment}`) : streak(habit) ?? n(`when.${habit.moment}`) };
      }
      case "mood": return { icon: icon("smiley"), color: "var(--mood)", title: n("mood"), hint: n("moodHint") };
      case "meal": return { icon: icon("fork-knife"), color: "var(--nutrition)", title: n(`meal.${task.meal}`), hint: n(usual.some((plate) => plate.meal === task.meal) ? "mealHint" : "mealHintNew") };
      case "water": return { icon: icon("drop"), color: "var(--water)", title: n("water"), hint: n("waterHint", { left: litres(task.missingMl) }) };
      case "sport": return { icon: icon("barbell"), color: "var(--sport)", title: task.missing === 1 ? n("sport") : n("sports", { count: task.missing }), hint: n("sportHint", { done: sportDone, goal: sportGoal }) };
      case "journal": return task.closing
        ? { icon: icon("moon-stars"), color: "var(--hm-journal)", title: t("evening.tile.evening"), hint: moments ? t(moments === 1 ? "evening.tile.dayOne" : "evening.tile.dayMany", { count: moments }) : n("closeHint") }
        : { icon: icon("pencil-simple"), color: "var(--hm-journal)", title: t("evening.tile.day"), hint: moments ? t(moments === 1 ? "evening.tile.dayOne" : "evening.tile.dayMany", { count: moments }) : t("evening.tile.plain") };
    }
  };

  const content = (task: HomeTask) => {
    const { icon, title, hint } = look(task);
    const head = (lead: string) => <div className="flex items-center gap-3.5">
      <span className="hm-icon is-big" aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1"><h3 className="hm-title"><bdi>{title}</bdi></h3><p className="hm-lead">{lead}</p></div>
    </div>;
    const later = <button type="button" className="hm-alt" onClick={() => postpone(task.key)} data-home-later>{n("later")}</button>;
    switch (task.type) {
      case "intention": return <>{head(hint)}<div className="hm-acts"><button type="button" className="hm-big" disabled={pending} onClick={keepIntention} data-evening-intention-done><Icon name="check" size={20} />{t("evening.tile.done")}</button><button type="button" className="hm-alt" onClick={() => postpone(task.key)} data-evening-intention-later>{n("later")}</button></div></>;
      case "habit": {
        const { habit } = task;
        const days = Math.min(habit.streak, 6);
        const counted = habit.kind === "count" && (habit.goal ?? 0) > 0;
        const lead = habit.streak > 1 ? n(habit.weekly ? "aimWeeks" : "aim", { count: habit.streak, next: habit.streak + 1 }) : task.late ? hint : n("first");
        return <>
          {head(counted ? `${n("count", { value: habit.value ?? 0, goal: habit.goal! })}${streak(habit) ? ` · ${streak(habit)}` : ""}` : lead)}
          {counted
            ? <span className="hm-gauge" aria-hidden><i style={{ width: `${Math.min(100, ((habit.value ?? 0) / habit.goal!) * 100)}%` }} /></span>
            : <span className="hm-chain" aria-hidden>{Array.from({ length: 7 }, (_, i) => <i key={i} className={i < days ? "is-on" : i === days ? "is-next" : undefined} />)}</span>}
          <div className="hm-acts">
            <button type="button" className="hm-big" onClick={() => finish(habit)} data-home-habit-done={habit.id}><Icon name="check" size={20} />{n("done")}</button>
            {counted && habit.goal! <= 50 && <button type="button" className="hm-alt" disabled={pending} onClick={() => addOne(habit)} data-home-count-one>+ 1</button>}
            {later}
          </div>
        </>;
      }
      case "mood": return <>{head(n("moodLead"))}<div className="hm-faces" role="group" aria-label={title}>{[1, 2, 3, 4, 5].map((score) => <button key={score} type="button" onClick={() => feel(score)} aria-label={t(`evening.rating.labels.${score}`)} style={{ "--m": RATING_COLORS[score] } as CSSProperties} data-home-mood={score}><Face rating={score} size={32} /></button>)}</div></>;
      case "meal": {
        const plates = usual.filter((plate) => plate.meal === task.meal);
        return <>
          {head(plates.length ? n("mealLead") : hint)}
          {plates.length > 0 && <div className="mt-4 grid gap-2">{plates.map((plate) => <button key={plate.date} type="button" className="hm-plate" disabled={pending} onClick={() => eat(plate)} data-home-plate><span className="line-clamp-2 min-w-0 flex-1"><bdi>{plate.name}</bdi></span><small>{plate.kcal} kcal</small></button>)}</div>}
          <div className="hm-acts"><Link href="/nutrition?add=1" className={plates.length ? "hm-alt flex-1" : "hm-big"}>{n(plates.length ? "mealOther" : "mealAdd")}</Link>{later}</div>
        </>;
      }
      case "water": return <>
        {head(n("waterLead", { current: litres(water), goal: litres(waterGoal) }))}
        <span className="hm-glasses" aria-hidden>{Array.from({ length: 8 }, (_, i) => <i key={i} className={i < Math.floor((water / waterGoal) * 8) ? "is-on" : undefined} />)}</span>
        <div className="hm-acts"><button type="button" className="hm-big" onClick={() => drink(250)} data-home-water="250">+ 250 ml</button><button type="button" className="hm-alt" onClick={() => drink(500)} data-home-water="500">+ 500 ml</button>{later}</div>
      </>;
      case "sport": return <>{head(hint)}<div className="hm-acts"><Link href="/sport" className="hm-big">{n("sportCta")}</Link>{later}</div></>;
      case "journal": return task.closing
        ? <form onSubmit={closeDay}>
            {head(hint)}
            <textarea rows={1} className="hm-field" value={body} maxLength={LIMITS.body} onChange={(event) => writeDraft(day, { ...page, body: event.target.value })} aria-label={n("closePlaceholder")} placeholder={n("closePlaceholder")} dir={body ? "auto" : undefined} data-home-page />
            <div className="hm-acts"><button className="hm-big" disabled={pending} data-home-close-day>{n("closeCta")}</button><Link href="/journal" className="hm-alt">{n("closeMore")}</Link></div>
          </form>
        : <form onSubmit={noteMoment}>
            {head(hint)}
            <input name="moment" className="hm-field" maxLength={LIMITS.moment} autoComplete="off" aria-label={n("momentPlaceholder")} placeholder={n("momentPlaceholder")} data-home-moment />
            <div className="hm-acts"><button className="hm-big" disabled={pending}>{n("momentCta")}</button><Link href="/journal" className="hm-alt">{t("evening.tile.plain")}</Link></div>
          </form>;
    }
  };

  const row = (task: HomeTask) => {
    const { icon, color, title, hint } = look(task);
    return <li key={task.key} style={{ "--c": color } as CSSProperties} data-home-action={task.type}>
      <button type="button" className="hm-row" onClick={() => show(task.key)}>
        <span className="hm-icon" aria-hidden>{icon}</span>
        <span className="min-w-0 flex-1"><b className="line-clamp-2"><bdi>{title}</bdi></b><small>{hint}</small></span>
        {task.type !== "habit" && <Icon name="caret-right" size={18} className="shrink-0 text-foreground-muted rtl:rotate-180" />}
      </button>
      {task.type === "habit" && <button type="button" className="hm-tick" aria-label={`${n("done")} : ${title}`} onClick={() => finish(task.habit)} data-home-habit-done={task.habit.id}><i /></button>}
    </li>;
  };

  const chips = [
    ...done.map((habit) => ({ key: habit.id, label: habit.name, color: habit.color, icon: <EmojiIcon emoji={habit.icon} color="currentColor" />, habit, href: "/habits" })),
    ...(moodNow !== null && !off.includes("humeur") ? [{ key: "mood", label: t("home.day.mood"), color: RATING_COLORS[moodNow], icon: <Face rating={moodNow} size={18} />, habit: null, href: "/humeur" }] : []),
    ...(evening && closed ? [{ key: "journal", label: t("evening.tile.closed"), color: "var(--hm-journal)", icon: <Icon name="moon-stars" />, habit: null, href: "/journal/carnet" }] : []),
  ];

  return <MotionConfig reducedMotion="user">
    <section aria-labelledby="home-now" data-home-now data-home-journal={!evening ? undefined : closed ? "closed" : hour < 12 && intention ? "morning" : hour >= 17 ? "evening" : "day"}>
      <div className="hm-head"><h2 id="home-now">{n("title")}</h2>{next.length > 0 && <span className="text-sm text-foreground-muted">{next.length === 1 ? n("nextOne") : n("next", { count: next.length })}</span>}</div>
      <div className={next.length ? "hm-deck" : undefined}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.article key={current?.key ?? "done"} ref={card} tabIndex={-1} className={current ? "hm-now" : "hm-now is-done"} style={{ "--c": current ? look(current).color : "var(--sport)" } as CSSProperties}
            initial={{ opacity: .3, scale: .95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0, x: 0, rotate: 0 }} exit={{ opacity: 0, x: "40%", rotate: 4, transition: { duration: .2, ease: "easeIn" } }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }} data-home-card={current?.type ?? "done"}>
            {current ? content(current) : <div className="flex items-center gap-3.5"><span className="hm-icon is-big" aria-hidden><Icon name="confetti" /></span><div><h3 className="hm-title">{n("allDone")}</h3><p className="hm-lead">{n(waiting.length ? "allDoneLater" : "allDoneRest")}</p></div></div>}
          </motion.article>
        </AnimatePresence>
      </div>
      {next.length > 0 && <ul className="hm-rows mt-2.5">{next.slice(0, ROWS).map(row)}</ul>}
      {waiting.length > 0 && <>
        <button type="button" className="hm-more" aria-expanded={open} onClick={() => setOpen(!open)} data-home-more>
          <span>{waiting.length === 1 ? n("laterOne") : n("laterCount", { count: waiting.length })}</span>
          <span className="hm-pile" aria-hidden>{!open && waiting.slice(0, 5).map((task) => { const { icon, color } = look(task); return <span key={task.key} className="hm-icon" style={{ "--c": color } as CSSProperties}>{icon}</span>; })}</span>
          <Icon name="caret-down" size={18} className="hm-caret" />
        </button>
        {open && <ul className="hm-rows">{waiting.map(row)}</ul>}
      </>}
      {chips.length > 0 && <div className="hm-done" data-home-done>
        <span className="me-2 text-sm text-foreground-muted">{n("doneList")}</span>
        {chips.map(({ key, label, color, icon, habit, href }) => {
          const chip = <span className="hm-icon" style={{ "--c": color } as CSSProperties} aria-hidden>{icon}</span>;
          const name = n(habit ? "undo" : "open", { name: label });
          return habit
            ? <button key={key} type="button" aria-label={name} title={name} onClick={() => untick(habit)} data-home-undo={key}>{chip}</button>
            : <Link key={key} href={href} aria-label={name} title={name} data-home-chip={key}>{chip}</Link>;
        })}
      </div>}
    </section>
  </MotionConfig>;
}
