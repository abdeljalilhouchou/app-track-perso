"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useActionToast } from "@/components/toast/use-action-toast";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { HabitDial } from "@/components/habits/detail/habit-dial";
import { HabitMonth } from "@/components/habits/detail/habit-month";
import { HabitSheet } from "@/components/habits/habit-sheet";
import { RevealBlock } from "@/components/habits/reveal-block";
import { useHabitLogs, type HabitLogRow } from "@/components/habits/use-habit-logs";
import { useDaysOffText } from "@/components/habits/days-off/use-days-off-text";
import { saveDaysOff } from "@/lib/actions/days-off";
import { nextDueDay } from "@/lib/days-off";
import { applyHabitJoker, deleteHabit, pauseHabit, resumeHabit, setHabitCount, setHabitLogNote, toggleHabitLog } from "@/lib/actions/habits";
import { formatLocalizedDate } from "@/lib/format-date";
import { categorySlug, weekdaySlug } from "@/lib/habit-categories";
import { BADGE_DAYS, badgeTrack, habitSummary, lastDays, weekdayProfile } from "@/lib/habit-detail";
import { addDays, canUseJoker, dayState, isDayOff, isFlexible, isResting, isScheduled, weekStart, weekTarget, type HabitDaysOff } from "@/lib/habits-v2";
import { queueable } from "@/lib/offline/outbox";
import type { Habit } from "@/types/database";
import { EmojiIcon, Icon } from "@/components/ui/icon";

const NOTES_SHOWN = 5;
type Patch = { date: string; row: HabitLogRow | null };
type Outcome = { error: string | null; queued?: boolean };

/** One habit, as on the approved mockup: the dial and today's button, then badges, month, weekdays and notes. */
export function HabitDetail({ habit, logs: savedLogs, today, canRest: restReady }: { habit: Habit & { counts_from: string | null; days_off: HabitDaysOff | null }; logs: HabitLogRow[]; today: string; canRest: boolean }) {
  const { t, language } = useLanguage();
  const d = (key: string, vars?: Record<string, string | number>) => t(`habits.detail.${key}`, vars);
  const v = (key: string, vars?: Record<string, string | number>) => t(`habits.v2.card.${key}`, vars);
  const run = useActionToast();
  const router = useRouter();
  const off = useDaysOffText();
  const [pending, startTransition] = useTransition();
  const [burst, setBurst] = useState(0);
  const [menu, setMenu] = useState<"actions" | "delete" | null>(null);
  // A new key each time, so the sheet always opens on the habit as saved.
  const [editing, setEditing] = useState(0);
  const [allNotes, setAllNotes] = useState(false);

  const saved = useHabitLogs(habit, new Map(savedLogs.map((log) => [log.log_date, log])));
  // A tap shows at once; what the server answers takes over, and an error puts the day back.
  const [logs, showNow] = useOptimistic(saved.logs, (current, { date, row }: Patch) => {
    const next = new Map(current);
    if (row) next.set(date, row); else next.delete(date);
    return next;
  });

  const kind = habit.kind ?? "check";
  const flexible = isFlexible(habit);
  const goal = habit.goal_value ?? 0;
  // A paused habit stops the day it was paused: the days since then are not missed.
  const pausedOn = habit.archived ? habit.paused_at?.slice(0, 10) ?? today : null;
  const lastDay = pausedOn && pausedOn < today ? addDays(pausedOn, -1) : today;
  const summary = habitSummary(habit, logs, lastDay);
  const dial = lastDays(habit, logs, lastDay);
  const badges = badgeTrack(summary.streak, summary.best);
  const week = weekdayProfile(habit, logs, lastDay);
  const todayLog = logs.get(today);
  const todayDone = dayState(habit, todayLog, today, today) === "done";
  const notToday = dayState(habit, todayLog, today, today) === "off";
  // Days off need migration 0043; a habit to avoid never rests.
  const canRest = restReady && kind !== "avoid" && !habit.archived;
  const restsToday = canRest && isResting(habit, todayLog, today);
  const back = restsToday ? nextDueDay(habit, today) : null;
  const notes = [...logs.values()].filter((log) => log.note).sort((a, b) => b.log_date.localeCompare(a.log_date));

  const blank = (date: string): HabitLogRow => ({ habit_id: habit.id, log_date: date, value: null, is_joker: false, note: null, source: null });
  const act = (patch: Patch | null, action: () => Promise<Outcome>, success?: string) => startTransition(async () => {
    if (patch) showNow(patch);
    await run(action, success ? { success } : undefined);
  });
  const toggle = (date: string) => queueable({ kind: "habit", habitId: habit.id, date }, () => toggleHabitLog(habit.id, date));
  const uncheck = (date: string, success?: string) => act({ date, row: null }, toggle(date), success);
  const check = (date: string) => {
    if (date === today) setBurst((value) => value + 1);
    const row = logs.get(date);
    // A counter already started is topped up; toggling would erase it.
    if (kind === "count" && row) act({ date, row: { ...row, value: goal, is_joker: false } }, () => setHabitCount(habit.id, date, goal));
    else act({ date, row: { ...blank(date), value: kind === "count" ? goal : null } }, toggle(date));
  };
  const slip = (date: string) => act({ date, row: blank(date) }, toggle(date), v("slipToast"));
  const count = todayLog && !todayLog.is_joker ? todayLog.value ?? (todayDone ? goal : 0) : 0;
  const changeCount = (next: number) => {
    const value = Math.max(0, Math.round(next * 100) / 100);
    if (count < goal && value >= goal) setBurst((current) => current + 1);
    act({ date: today, row: value === 0 && !todayLog?.note ? null : { ...(todayLog ?? blank(today)), value, is_joker: false } }, () => setHabitCount(habit.id, today, value));
  };
  const saveNote = (date: string, note: string) => {
    const row = logs.get(date);
    if (!row || note.trim() === (row.note ?? "")) return;
    act({ date, row: { ...row, note: note.trim() || null } }, () => setHabitLogNote(habit.id, date, note), d("noteSaved"));
  };
  const remove = () => {
    setMenu(null);
    startTransition(async () => {
      const result = await run(() => deleteHabit(habit.id), { success: t("habits.card.deleteSuccess", { name: habit.name }) });
      if (result && !result.error) startTransition(() => router.replace("/habits"));
    });
  };

  // French writes "0 jour", the others "0 days".
  const plural = (value: number) => (value === 1 || (language === "fr" && value === 0) ? "one" : "many");
  const amount = (value: number) => d(`${flexible ? "weeks" : "days"}.${plural(value)}`, { count: value });
  const short = (date: string) => formatLocalizedDate(date, language, { day: "numeric", month: "short", numberingSystem: "latn" });
  const news = summary.news;
  const newsText = d(`news.${news.key}${flexible && (news.key === "beatToday" || news.key === "keepLongest" || news.key === "restart" || news.key === "first") ? "Week" : ""}`, {
    ...("record" in news ? { record: amount(news.record) } : {}), ...("left" in news ? { left: amount(news.left) } : {}),
  });
  const unit = d(`unit.${kind === "avoid" ? "avoid" : flexible ? "week" : "day"}.${plural(summary.streak)}`);
  const frequency = kind === "avoid" ? d("avoidDaily") : flexible ? d("perWeek", { count: habit.target_per_week })
    : habit.scheduled_days.length === 7 ? d("everyDay") : habit.scheduled_days.map((day) => t(`habits.weekdaysMid.${weekdaySlug(day)}`)).join(" ");
  const meta = [
    t(`habits.categories.${categorySlug(habit.category)}`), habit.days_off?.ranges.length ? `${frequency}, ${off.o("frequency")}` : frequency,
    kind === "count" && `${goal} ${habit.goal_unit ?? ""}`.trim(),
    habit.reminder_time && d("reminder", { time: habit.reminder_time.slice(0, 5) }),
    habit.auto_source && v("auto", { source: v(`sources.${habit.auto_source}`) }),
  ].filter(Boolean).join(" · ");
  const dayNames = (days: number[], opening: boolean) => {
    const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
    const names = days.map((day, i) => { const name = t(`habits.weekdaysLong.${weekdaySlug(day)}`); return language === "fr" && (i > 0 || !opening) ? name.toLowerCase() : name; });
    return new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
  };
  const figure = (value: number) => (week?.unit === "times" ? d("times", { count: value }) : `${value} %`);

  const { ref: head, stuck } = usePassed();

  return (
    <div className="hd page-shell" style={{ "--c": habit.color } as CSSProperties} data-habit-detail={kind}>
      <div className="hd-bar" data-stuck={stuck || undefined}>
        <Link href="/habits" aria-label={d("back")} className="hd-icon rtl:rotate-180" data-habit-back><Icon name="caret-left" size={22} /></Link>
        <p className="hd-mini" aria-hidden><span className="truncate">{habit.name}</span><span className="hd-mini-streak">{v(flexible ? "streakWeeks" : "streakDays", { count: summary.streak })}</span></p>
        <button type="button" onClick={() => setMenu("actions")} aria-label={d("menu")} aria-haspopup="dialog" className="hd-icon" data-habit-menu><Icon name="dots-three" size={22} /></button>
      </div>

      <div className="hd-columns">
        <div className="hd-hero">
          <div ref={head} className="flex items-center gap-3.5">
            <span aria-hidden className="hd-emoji"><EmojiIcon emoji={habit.icon} color={habit.color} /></span>
            <div className="min-w-0">
              <h1 className="text-[25px] font-bold leading-[1.12] tracking-tight break-words">{habit.name}</h1>
              <p className="mt-1 text-sm text-foreground-muted">{meta}</p>
            </div>
          </div>

          <HabitDial days={dial} live={!habit.archived} streak={summary.streak} unit={unit} burst={burst}
            label={d("dialLabel", { count: dial.filter((day) => day.state === "done" || day.state === "joker").length })}
            from={short(dial[0].date)} to={lastDay === today ? d("today") : short(lastDay)} />

          <p className="hd-news" data-habit-news={restsToday ? "rest" : news.key}>{habit.archived ? d("paused", { date: short(pausedOn!) }) : restsToday ? (back ? off.o("resumes", { date: off.long(back) }) : off.o("resting")) : newsText}</p>

          <div data-habit-action>
            {habit.archived ? (
              <button type="button" disabled={pending} onClick={() => act(null, () => resumeHabit(habit.id), t("habits.paused.resumeSuccess", { name: habit.name }))} className="hd-go" data-habit-resume>{t("habits.v2.manage.resume")}</button>
            ) : kind === "count" ? (
              <div className="flex items-center gap-3">
                <button type="button" aria-label={v("less")} disabled={count <= 0} onClick={() => changeCount(count - 1)} className="hd-step"><Icon name="minus" inline /></button>
                <div className="min-w-0 flex-1 text-center font-semibold">
                  <span className="text-2xl font-bold tabular-nums" aria-live="polite" data-habit-count>{count}</span> / {goal} {habit.goal_unit ?? ""}
                  <span className="hd-rail mt-1.5"><i style={{ transform: `scaleX(${goal ? Math.min(1, count / goal) : 0})` }} /></span>
                </div>
                <button type="button" aria-label={v("more")} onClick={() => changeCount(count + 1)} className="hd-step hd-step-more" data-habit-plus><Icon name="plus" inline /></button>
              </div>
            ) : kind === "avoid" ? (
              <button type="button" disabled={pending} onClick={() => (todayDone ? slip(today) : uncheck(today))} className="hd-go hd-go-quiet" data-habit-today>{todayDone ? d("slippedToday") : d("undoSlip")}</button>
            ) : (
              <button type="button" aria-pressed={todayDone} disabled={pending} onClick={() => (todayDone ? uncheck(today) : check(today))} className="hd-go" data-habit-today>
                <span aria-hidden className="hd-check"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M5 13l4.5 4.5L19 7" /></svg></span>
                {todayDone ? d("doneToday") : d("markDone")}
              </button>
            )}
            {!habit.archived && notToday && kind !== "avoid" && <p className="mt-2 text-center text-xs text-foreground-muted" data-habit-not-due>{restsToday ? off.o("notCounted", { reason: off.reason(habit, today) }) : d("notPlanned")}</p>}
            {saved.isWaiting(today) && <p className="mt-2 text-center text-xs text-[var(--mood-text)]">{t("offline.waiting")}</p>}
          </div>

          <dl className="hd-facts" data-habit-facts>
            <div><dd>{summary.total}</dd><dt>{d(kind === "avoid" ? "factHeld" : "factTotal")}</dt></div>
            <div><dd>{summary.rate === null ? "—" : `${summary.rate} %`}</dd><dt>{summary.expected ? d("factRate", { done: summary.done, expected: summary.expected }) : d("factNoRate")}</dt></div>
            <div><dd>{v(flexible ? "streakWeeks" : "streakDays", { count: summary.best })}</dd><dt>{d("factBest")}</dt></div>
          </dl>
          {habit.counts_from && habit.counts_from > habit.created_at.slice(0, 10) && (
            <p className="mt-3 text-center text-xs text-foreground-muted" data-habit-since>{t("newYear.since", { date: formatLocalizedDate(habit.counts_from, language, { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" }) })}</p>
          )}
        </div>

        <div className="hd-side">
          {flexible ? <WeekGoal habit={habit} logs={logs} today={lastDay} /> : (
            <RevealBlock labelledBy="habit-badges">
              <h2 id="habit-badges" className="hd-title">{d("badges")}</h2>
              <p className="hd-sub">{badges.next === null ? d("allBadges") : d("nextBadge", { left: amount(badges.left) })}</p>
              <div className="hd-track">
                <span className="hd-rail"><i style={{ transform: `scaleX(${badges.progress})` }} /></span>
                <ol>
                  {BADGE_DAYS.map((days) => (
                    <li key={days} data-badge={days} data-won={summary.best >= days || undefined} data-next={badges.next === days || undefined}>
                      <b>{days}</b><span>{summary.best >= days ? d("won") : d("daysWord")}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </RevealBlock>
          )}

          <RevealBlock labelledBy="habit-month">
            <HabitMonth habit={habit} logs={logs} today={lastDay} canRest={canRest} renderDay={(date) => (
              <DayPanel key={date} habit={habit} logs={logs} date={date} today={today} pending={pending} canRest={canRest} onRest={(rest) => act(null, () => saveDaysOff({ type: "day", habitId: habit.id, date, off: rest }), off.o(rest ? "offSaved" : "onSaved"))} onCheck={() => check(date)} onUncheck={() => uncheck(date)} onSlip={() => slip(date)}
                onJoker={() => act({ date, row: { ...blank(date), is_joker: true } }, () => applyHabitJoker(habit.id, date, today), v("jokerToast"))} onNote={(note) => saveNote(date, note)} />
            )} />
          </RevealBlock>

          <RevealBlock labelledBy="habit-weekdays">
            <h2 id="habit-weekdays" className="hd-title">{d("weekdays")}</h2>
            {week ? (
              <>
                <p className="hd-sub">
                  {!week.strong.length ? d("sameRhythm") : [
                    week.strong.length <= 3 && d("strong", { days: dayNames(week.strong, true), value: figure(week.high) }),
                    week.weak.length <= 3 && d("weak", { days: dayNames(week.weak, false), value: figure(week.low) }),
                  ].filter(Boolean).join(" ")}
                </p>
                <ol className="hd-week" data-habit-weekdays>
                  {week.rows.map((row, i) => (
                    <li key={row.day} data-top={week.strong.includes(row.day) || undefined}>
                      <b>{row.value === null ? "—" : figure(row.value)}</b>
                      <span className="hd-col"><i style={{ transform: `scaleY(${row.share})`, transitionDelay: `${i * 55}ms` }} /></span>
                      {t(`habits.weekdaysMid.${weekdaySlug(row.day)}`)}
                    </li>
                  ))}
                </ol>
              </>
            ) : <p className="hd-sub">{d("weekdaysEmpty")}</p>}
          </RevealBlock>

          <RevealBlock labelledBy="habit-notes">
            <h2 id="habit-notes" className="hd-title">{d("notes")}</h2>
            {notes.length ? (
              <ul className="mt-1 divide-y divide-border" data-habit-notes>
                {(allNotes ? notes : notes.slice(0, NOTES_SHOWN)).map((log) => (
                  <li key={log.log_date} className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-3 py-3.5 text-[15px]"><span className="text-sm text-foreground-muted">{short(log.log_date)}</span><p className="break-words">{log.note}</p></li>
                ))}
              </ul>
            ) : <p className="hd-sub">{d(kind === "avoid" ? "notesEmptyAvoid" : "notesEmpty")}</p>}
            {!allNotes && notes.length > NOTES_SHOWN && <button type="button" onClick={() => setAllNotes(true)} className="min-h-11 text-sm font-semibold text-accent">{d("allNotes", { count: notes.length })}</button>}
          </RevealBlock>
        </div>
      </div>

      <Dialog open={menu === "actions"} onClose={() => setMenu(null)} ariaLabel={d("menu")} widthClassName="max-w-sm">
        <div className="hd-menu" data-habit-menu-open>
          <button type="button" onClick={() => { setMenu(null); setEditing(Date.now()); }} data-habit-edit>{t("habits.v2.sheet.editTitle")}</button>
          {!habit.archived && <button type="button" disabled={pending} onClick={() => { setMenu(null); act(null, () => pauseHabit(habit.id), t("habits.card.pauseSuccess", { name: habit.name })); }}>{d("pause")}</button>}
          {canRest && <Link href="/habits/jours-off" data-habit-days-off>{off.o("open")}</Link>}
          <button type="button" onClick={() => setMenu("delete")} className="text-danger" data-habit-delete>{v("delete")}</button>
        </div>
      </Dialog>
      <ConfirmDialog open={menu === "delete"} title={t("habits.card.deleteConfirmTitle", { name: habit.name })} message={t("habits.card.deleteConfirmMessage")} confirmLabel={v("delete")} cancelLabel={t("habits.v2.sheet.cancel")} onCancel={() => setMenu(null)} onConfirm={remove} />
      {editing > 0 && <HabitSheet key={editing} open onClose={() => setEditing(0)} habit={habit} />}
    </div>
  );
}

/** "3 times a week": this week against the target, in place of the badges, which count days in a row. */
function WeekGoal({ habit, logs, today }: { habit: Habit; logs: Map<string, HabitLogRow>; today: string }) {
  const { t } = useLanguage();
  const start = weekStart(today);
  const done = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((date) => ["done", "joker"].includes(dayState(habit, logs.get(date), date, today))).length;
  // Days off leave fewer days: the target follows.
  const target = Math.max(weekTarget(habit, start), done);
  const left = target - done;
  return (
    <RevealBlock labelledBy="habit-week">
      <h2 id="habit-week" className="hd-title">{t("habits.v2.card.thisWeek")}</h2>
      <p className="hd-sub">{!target ? t("daysOff.restWeek") : left <= 0 ? t("habits.detail.weekReached") : t("habits.detail.weekLeft", { left, target })}</p>
      <div className="hd-goal" role="img" aria-label={t("habits.v2.card.weekCount", { done, target })} data-habit-week-goal={done}>
        {Array.from({ length: target }, (_, i) => <span key={i} data-on={i < done || undefined} />)}
      </div>
    </RevealBlock>
  );
}

/** A day opened from the calendar: its state, what can be done about it, and its note. */
function DayPanel({ habit, logs, date, today, pending, canRest, onRest, onCheck, onUncheck, onSlip, onJoker, onNote }: {
  habit: Habit & { days_off?: HabitDaysOff | null };
  logs: Map<string, HabitLogRow>;
  date: string;
  today: string;
  pending: boolean;
  canRest: boolean;
  onRest: (off: boolean) => void;
  onCheck: () => void;
  onUncheck: () => void;
  onSlip: () => void;
  onJoker: () => void;
  onNote: (note: string) => void;
}) {
  const { t, language } = useLanguage();
  const d = (key: string, vars?: Record<string, string | number>) => t(`habits.detail.${key}`, vars);
  const off = useDaysOffText();
  const log = logs.get(date);
  const [note, setNote] = useState(log?.note ?? "");
  const state = dayState(habit, log, date, today);
  const beforeStart = date < habit.created_at.slice(0, 10);
  const avoid = habit.kind === "avoid";
  const checked = state === "done" || state === "joker";
  const started = !checked && !avoid && !!log?.value;
  const future = date > today;
  const rests = isScheduled(habit, date) && isDayOff(habit, date) && !checked;
  const text = beforeStart ? d("beforeStart") : rests ? off.o("notCounted", { reason: off.reason(habit, date) }) : future ? off.o("upcoming") : state === "joker" ? d("jokerDay") : avoid ? d(state === "slip" ? "slipDay" : "heldDay")
    : started ? `${log!.value} / ${habit.goal_value} ${habit.goal_unit ?? ""}` : checked ? d("legend.done") : date === today ? d("notYet") : state === "off" ? d("notDone") : d("legend.missed");
  return (
    <div className="space-y-3 rounded-[20px] border border-border bg-surface p-4">
      <div>
        <p className="font-semibold first-letter:uppercase">{formatLocalizedDate(date, language, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" })}</p>
        <p className="text-sm text-foreground-muted" data-habit-day-text>{text}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {avoid ? <button type="button" disabled={pending} onClick={state === "slip" ? onUncheck : onSlip} className="hd-act">{state === "slip" ? d("undoSlip") : t("habits.v2.card.slipped")}</button>
          : checked ? <button type="button" disabled={pending} onClick={onUncheck} className="hd-act" data-habit-day-off>{state === "joker" ? d("removeJoker") : t("habits.v2.card.uncheck")}</button>
          : (
            <>
              {!future && <button type="button" disabled={pending} onClick={onCheck} className="hd-act hd-act-main" data-habit-day-on>{beforeStart ? d("startHere") : started ? d("complete") : date === today ? d("markDone") : d("catchUp")}</button>}
              {canUseJoker(habit, logs, date, today) && <button type="button" disabled={pending} onClick={onJoker} className="hd-act hd-act-joker" data-habit-day-joker>{d("useJoker")}</button>}
              {canRest && isScheduled(habit, date) && <button type="button" disabled={pending} onClick={() => onRest(!rests)} className="hd-act" data-habit-day-rest={!rests}>{off.o(rests ? "setOn" : "setOff")}</button>}
            </>
          )}
      </div>
      {/* A note lives on the day's check-in: on an empty day, saving one would check the day. */}
      {log && <input value={note} onChange={(event) => setNote(event.target.value)} onBlur={() => onNote(note)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} maxLength={2000} placeholder={d("addNote")} aria-label={t("habits.v2.card.noteLabel")} className="min-h-11 w-full rounded-[14px] border border-border bg-background px-3.5 outline-none focus:border-accent" data-habit-day-note />}
    </div>
  );
}

/** True once the habit's name has gone under the top bar, which then shows it. */
function usePassed() {
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top < 200), { rootMargin: "-104px 0px 0px 0px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, stuck };
}
