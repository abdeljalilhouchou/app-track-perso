"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { RevealBlock } from "@/components/habits/reveal-block";
import { useLanguage } from "@/components/language-provider";
import { EmojiIcon, Icon } from "@/components/ui/icon";
import { formatLocalizedDate, formatLocalizedNumber } from "@/lib/format-date";
import { weekdaySlug } from "@/lib/habit-categories";
import { daysCounted, habitStrip, habitsOfDay, nextBadge, periodLength, progressMarks, weakestWeekday, type ProgressMark, type ProgressPeriod } from "@/lib/habits-progress";
import { addDays, countedSince, habitBadges, isFlexible, keptCount, monthShares, moodEffects, periodStats, tally, weekdayRates, weekStart, type LogLite } from "@/lib/habits-v2";
import type { Habit } from "@/types/database";

type Index = Map<string, Map<string, LogLite>>;
type Vars = Record<string, string | number>;

const PERIODS: ProgressPeriod[] = [7, 30, 365];
const BADGE_ICON: Record<string, string> = { streak7: "🔥", streak30: "🏔️", streak100: "💎", perfectWeek: "🌟", perfectMonth: "🗓️", checks100: "💯" };
/** Under this rate, the last habit of the list gets advice instead of its streak. */
const WEAK_BELOW = 80;

/** The texts and number formats every part of the tab shares. */
function useProgressText() {
  const { t, language } = useLanguage();
  return {
    t,
    p: (key: string, vars?: Vars) => t(`habits.v2.progress.${key}`, vars),
    percent: (value: number) => (language === "fr" ? `${value} %` : `${value}%`),
    one: (value: number) => formatLocalizedNumber(value, language, 1, 1),
    // French writes "0 jour", the others "0 days".
    plural: (value: number) => (value === 1 || (language === "fr" && value === 0) ? "one" : "many"),
    date: (date: string, options: Intl.DateTimeFormatOptions) => formatLocalizedDate(date, language, { ...options, numberingSystem: "latn" }),
    weekday: (day: number) => { const name = t(`habits.weekdaysLong.${weekdaySlug(day)}`); return language === "fr" ? name.toLowerCase() : name; },
  };
}

/** Habits › Progress, as on the approved mockup: the rate and its marks, each habit, then month, weekdays, mood and badges. */
export function HabitsProgress({ habits, index, moods, today }: {
  habits: Habit[];
  index: Index;
  /** null when the mood module is off. */
  moods: { entry_date: string; mood_score: number }[] | null;
  today: string;
}) {
  const { t, p, date } = useProgressText();
  const [period, setPeriod] = useState<ProgressPeriod>(30);

  if (!habits.length) return <p className="rounded-3xl border border-dashed border-border p-8 text-center text-sm text-foreground-muted">{p("empty")}</p>;

  const since = countedSince(habits);
  return (
    <div className="hp" data-habits-progress>
      <div className="hp-side">
        <div>
          <div role="group" aria-label={p("period")} className="hp-periods">
            {PERIODS.map((value) => (
              <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)} data-habits-period={value}>{p(`periods.p${value}`)}</button>
            ))}
          </div>
          {since && (
            <p className="mt-3 text-sm text-foreground-muted" data-habits-since>
              {"date" in since ? t("newYear.since", { date: date(since.date, { day: "numeric", month: "long", year: "numeric" }) }) : t("newYear.sinceFor", { names: since.names.join(", ") })}
            </p>
          )}
          <Overview key={period} habits={habits} index={index} today={today} period={period} />
        </div>
        <RevealBlock labelledBy="habits-per-habit"><PerHabit habits={habits} index={index} today={today} period={period} /></RevealBlock>
      </div>
      <div className="hp-side">
        <RevealBlock labelledBy="habits-month"><Month habits={habits} index={index} today={today} /></RevealBlock>
        <Weekdays habits={habits} index={index} today={today} />
        {moods && <RevealBlock labelledBy="habits-mood" data-habits-mood><Mood habits={habits} index={index} moods={moods} today={today} /></RevealBlock>}
        <RevealBlock labelledBy="habits-badges"><Badges habits={habits} index={index} today={today} /></RevealBlock>
      </div>
    </div>
  );
}

function Overview({ habits, index, today, period }: { habits: Habit[]; index: Index; today: string; period: ProgressPeriod }) {
  const { t, p, percent, one, plural, date } = useProgressText();
  const [picked, setPicked] = useState<number | null>(null);
  const days = periodLength(period, today);
  const stats = periodStats(habits, index, today, days);
  const marks = progressMarks(habits, index, today, period);
  const before = stats.rate !== null && stats.delta !== null ? stats.rate - stats.delta : null;
  const nameOf = (mark: ProgressMark) => (period === 365 ? date(mark.from, { month: "long", year: "numeric" }) : date(mark.from, { weekday: "long", day: "numeric", month: "long" }));
  const rateOf = (mark: ProgressMark) => (mark.expected ? percent(Math.round((mark.done / mark.expected) * 100)) : "—");
  const count = ({ done, expected }: { done: number; expected: number }) => (expected ? p("count", { done, expected }) : p(period === 365 ? "nothingMonth" : "nothingDay"));
  const mark = picked === null ? null : marks[picked];
  // Weeks and days don't compare as they are: "3 weeks" is longer than "10 days".
  const streak = stats.perHabit.map((row, i) => ({ ...row, weekly: isFlexible(habits[i]) }))
    .reduce((best, row) => (row.streak * (row.weekly ? 7 : 1) > best.streak * (best.weekly ? 7 : 1) ? row : best));

  return (
    <div className="mt-4">
      <div className="hp-rate" data-habits-stat="rate">
        <b>{stats.rate ?? "—"}{stats.rate !== null && <i>%</i>}</b>
        <span>
          {stats.delta === null ? p("rate") : stats.delta === 0 ? p(`same.p${period}`) : (
            <>
              <em style={{ color: stats.delta > 0 ? "var(--success)" : "var(--danger)" }}>{p(`delta.${plural(Math.abs(stats.delta))}`, { sign: stats.delta > 0 ? "+" : "−", value: Math.abs(stats.delta) })}</em>
              {p(`than.p${period}`)}
            </>
          )}
        </span>
      </div>

      <Marks marks={marks} picked={picked} onPick={setPicked} before={before} label={p("marks")} describe={(item) => `${nameOf(item)}, ${rateOf(item)}, ${count(item)}`} />
      <div className="hp-ends" aria-hidden>
        <span className="first-letter:uppercase">{date(marks[0].from, period === 365 ? { month: "long" } : { day: "numeric", month: "short" })}</span>
        {before !== null && <span className="hp-before">{p("before", { rate: percent(before) })}</span>}
        <span className="first-letter:uppercase">{period === 365 ? date(today, { month: "long" }) : t("habits.v2.tabs.today")}</span>
      </div>
      <div className="hp-say" data-habits-say>
        <p className="font-semibold first-letter:uppercase">{mark ? `${nameOf(mark)} · ${rateOf(mark)}` : stats.expected ? count(stats) : "—"}</p>
        <p className="text-foreground-muted">{mark ? count(mark) : p("tapMark")}</p>
      </div>

      <dl className="hd-facts hp-facts">
        <div><dd>{stats.perfectDays}</dd><dt>{p(`perfectDays.${plural(stats.perfectDays)}`)}</dt></div>
        <div><dd>{streak.streak ? t(`habits.v2.card.${streak.weekly ? "streakWeeks" : "streakDays"}`, { count: streak.streak }) : "—"}</dd><dt>{p("streak")}{streak.streak > 0 && <span className="block truncate">{streak.name}</span>}</dt></div>
        <div><dd>{one(stats.done / daysCounted(habits, today, days))}</dd><dt>{p("perDay")}</dt></div>
      </dl>
    </div>
  );
}

/**
 * One mark per day, or per month. They are too thin to be buttons: the whole row is one slider, so a finger
 * can slide over it, the arrows move from mark to mark, and a second tap goes back to the whole period.
 */
function Marks({ marks, picked, onPick, before, label, describe }: {
  marks: ProgressMark[];
  picked: number | null;
  onPick: (index: number | null) => void;
  before: number | null;
  label: string;
  describe: (mark: ProgressMark) => string;
}) {
  const { dir } = useLanguage();
  const start = useRef<number | null>(null);
  const slid = useRef(false);
  const last = marks.length - 1;
  const at = (event: { clientX: number; currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    return Math.max(0, Math.min(last, Math.floor((dir === "rtl" ? 1 - share : share) * marks.length)));
  };
  const slide = (event: PointerEvent<HTMLDivElement>) => {
    // A few pixels are still a tap.
    if (!event.buttons || start.current === null || (!slid.current && Math.abs(event.clientX - start.current) < 6)) return;
    slid.current = true;
    onPick(at(event));
  };
  const key = (event: KeyboardEvent) => {
    const [forward, back] = dir === "rtl" ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
    let next: number | null;
    if (event.key === forward || event.key === "ArrowUp") next = Math.min(last, (picked ?? last) + 1);
    // The first press opens today.
    else if (event.key === back || event.key === "ArrowDown") next = picked === null ? last : Math.max(0, picked - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape" && picked !== null) next = null;
    else return;
    event.preventDefault();
    onPick(next);
  };
  return (
    <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={picked ?? last} aria-valuetext={describe(marks[picked ?? last])}
      className="hp-marks" style={{ "--gap": marks.length > 12 ? "3px" : marks.length > 7 ? "7px" : "10px" } as CSSProperties} data-picked={picked ?? undefined} data-habits-marks
      onPointerDown={(event) => { start.current = event.clientX; slid.current = false; }} onPointerMove={slide}
      onClick={(event) => { if (slid.current) return; const next = at(event); onPick(next === picked ? null : next); }} onKeyDown={key}>
      {marks.map((mark, i) => {
        const share = mark.expected ? mark.done / mark.expected : 0;
        const fill = share === 1 ? 100 : share ? Math.round(30 + share * 42) : 0;
        return (
          <span key={mark.from} data-on={picked === i || undefined} data-empty={!mark.expected || undefined}>
            <i style={{ height: `max(5px, ${share * 100}%)`, "--fill": `${fill}%`, animationDelay: `${i * 14}ms` } as CSSProperties} />
          </span>
        );
      })}
      {before !== null && <u style={{ bottom: `${before}%` }} />}
    </div>
  );
}

function PerHabit({ habits, index, today, period }: { habits: Habit[]; index: Index; today: string; period: ProgressPeriod }) {
  const { p, percent, weekday } = useProgressText();
  const rows = periodStats(habits, index, today, periodLength(period, today)).perHabit
    .map((row, i) => ({ ...row, habit: habits[i] })).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  const weakest = [...rows].reverse().find((row) => row.rate !== null);

  const line = ({ habit, rate, streak, done, expected, id }: (typeof rows)[number]) => {
    if (id === weakest?.id && rate !== null && rate < WEAK_BELOW) {
      const day = weakestWeekday(habit, index, today);
      return { weak: true, text: day ? p("weakDay", { day: weekday(day) }) : p("weak", { done, expected }) };
    }
    if (streak > 1) return { weak: false, text: p(`running.${isFlexible(habit) ? "weeks" : habit.kind === "avoid" ? "avoid" : "days"}`, { count: streak }) };
    const logs = index.get(id);
    if (isFlexible(habit)) return { weak: false, text: p("thisWeek", { done: keptCount(habit, logs, weekStart(today), today), expected: habit.target_per_week }) };
    const week = tally(habit, logs, addDays(today, -6), today, today);
    return { weak: false, text: week.expected ? p("lately", week) : p("nothingLately") };
  };

  return (
    <>
      <h2 id="habits-per-habit" className="hd-title">{p("perHabit")}</h2>
      <ul className="hp-list">
        {rows.map((row) => {
          const { weak, text } = line(row);
          return (
            <li key={row.id} style={{ "--c": row.habit.color } as CSSProperties} data-habits-row={row.name}>
              <span className="hp-tile"><EmojiIcon emoji={row.habit.icon} color={row.habit.color} size={22} /></span>
              <b className="truncate">{row.name}</b>
              <strong>{row.rate === null ? "—" : percent(row.rate)}</strong>
              <div className="hp-strip" data-many={period === 30 || undefined} aria-hidden>
                {habitStrip(row.habit, index.get(row.id), today, period).map((mark, i) => (
                  <i key={i} data-state={mark.state === "month" && mark.share === null ? "off" : mark.state} style={mark.share === null ? undefined : { "--fill": `${mark.share ? Math.round(12 + mark.share * 88) : 0}%` } as CSSProperties} />
                ))}
              </div>
              <p data-weak={weak || undefined}>{text}</p>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Month({ habits, index, today }: { habits: Habit[]; index: Index; today: string }) {
  const { t, p, percent, date } = useProgressText();
  const thisMonth = today.slice(0, 7);
  const [shown, setShown] = useState(thisMonth);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const month = monthShares(habits, index, today, shown);
  const firstMonth = habits.reduce((min, habit) => (habit.created_at.slice(0, 7) < min ? habit.created_at.slice(0, 7) : min), thisMonth);
  const move = (by: number) => {
    const next = new Date(`${shown}-15T12:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + by);
    setStep(by);
    setPicked(null);
    setShown(next.toISOString().slice(0, 7));
  };
  const days = month.days.map((day) => ({ ...day, rows: habitsOfDay(habits, index, day.date, today) }));
  // The latest day with something in it, until one is tapped.
  const open = days.find((day) => day.date === picked) ?? [...days].reverse().find((day) => day.rows.length > 0);
  const nameOf = (day: string) => date(day, { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 id="habits-month" className="hd-title first-letter:uppercase" aria-live="polite">{date(`${shown}-15`, { month: "long", year: "numeric" })}</h2>
        <div className="-me-2 flex">
          <button type="button" onClick={() => move(-1)} disabled={shown <= firstMonth} aria-label={t("habits.calendar.prevMonth")} className="hd-icon rtl:rotate-180" data-habits-month-prev><Icon name="caret-left" size={20} /></button>
          <button type="button" onClick={() => move(1)} disabled={shown >= thisMonth} aria-label={t("habits.calendar.nextMonth")} className="hd-icon rtl:rotate-180" data-habits-month-next><Icon name="caret-right" size={20} /></button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-xs text-foreground-muted" aria-hidden>
        {[1, 2, 3, 4, 5, 6, 7].map((day) => <span key={day}>{t(`habits.weekdaysShort.${weekdaySlug(day)}`)}</span>)}
      </div>
      <motion.div key={shown} initial={step ? { x: step * 32, opacity: 0 } : false} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }} className="hp-month" data-habits-month>
        {Array.from({ length: month.offset }, (_, i) => <span key={`pad-${i}`} />)}
        {days.map((day) => {
          const number = <span>{Number(day.date.slice(8))}</span>;
          if (!day.rows.length) return <span key={day.date} className="hp-day">{number}</span>;
          const share = day.share ?? 0;
          return (
            <button key={day.date} type="button" className="hp-day" onClick={() => setPicked(day.date)} aria-pressed={open?.date === day.date} aria-label={`${nameOf(day.date)}, ${day.share === null ? "—" : percent(Math.round(share * 100))}`} data-full={share === 1 || undefined} data-day={day.date}>
              <Ring share={share} width={3.4} />{number}
            </button>
          );
        })}
      </motion.div>
      {open && open.rows.length > 0 && (
        <div className="hp-day-panel" aria-live="polite" data-habits-day={open.date}>
          <p className="font-semibold first-letter:uppercase">{p("dayCount", { day: nameOf(open.date), done: open.rows.filter((row) => row.state === "done").length, expected: open.rows.filter((row) => row.state !== "joker").length })}</p>
          <ul>
            {open.rows.map(({ habit, state }) => (
              <li key={habit.id} style={{ "--c": habit.color } as CSSProperties} data-state={state}>
                <EmojiIcon emoji={habit.icon} color={state === "done" ? habit.color : "var(--foreground-muted)"} size={17} />
                <span className="min-w-0 truncate">{habit.name}</span>
                <span className={state === "joker" || state === "partial" || state === "slip" ? "shrink-0" : "sr-only"}>· {t(`habits.v2.card.states.${state}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Weekdays({ habits, index, today }: { habits: Habit[]; index: Index; today: string }) {
  const { t, p, percent, weekday } = useProgressText();
  // "3 times a week" is judged by the week: it has no missed day to weigh here.
  const daily = habits.filter((habit) => !isFlexible(habit));
  if (!daily.length) return null;
  const rows = weekdayRates(daily, index, today);
  const known = rows.filter((row): row is { day: number; rate: number } => row.rate !== null);
  const best = known.length > 1 ? known.reduce((a, b) => (b.rate > a.rate ? b : a)) : null;
  const worst = known.length > 1 ? known.reduce((a, b) => (b.rate < a.rate ? b : a)) : null;
  const uneven = best && worst && best.rate !== worst.rate ? { best, worst } : null;
  return (
    <RevealBlock labelledBy="habits-weekdays">
      <h2 id="habits-weekdays" className="hd-title">{uneven ? p("weekdays", { best: weekday(uneven.best.day), worst: weekday(uneven.worst.day) }) : t("habits.detail.weekdays")}</h2>
      <p className="hd-sub">{known.length < 2 ? t("habits.detail.weekdaysEmpty") : uneven ? p("weekdaysHint") : t("habits.detail.sameRhythm")}</p>
      {known.length > 1 && (
        <ol className="hp-week" data-habits-weekdays>
          {rows.map((row, i) => (
            <li key={row.day} data-kind={row.day === uneven?.best.day ? "best" : row.day === uneven?.worst.day ? "worst" : undefined}>
              <b>{row.rate === null ? "—" : percent(row.rate)}</b>
              <span className="hd-col"><i style={{ transform: `scaleY(${(row.rate ?? 0) / 100})`, transitionDelay: `${i * 55}ms` }} /></span>
              {t(`habits.weekdaysMid.${weekdaySlug(row.day)}`)}
            </li>
          ))}
        </ol>
      )}
    </RevealBlock>
  );
}

function Mood({ habits, index, moods, today }: { habits: Habit[]; index: Index; moods: { entry_date: string; mood_score: number }[]; today: string }) {
  const { p, one } = useProgressText();
  const effects = moodEffects(habits, index, moods, today).slice(0, 5);
  const place = (score: number) => ((score - 1) / 4) * 100;
  return (
    <>
      <h2 id="habits-mood" className="hd-title">{p("moodTitle")}</h2>
      <p className="hd-sub">{p(effects.length ? "moodHint" : "moodEmpty")}</p>
      {effects.length > 0 && (
        <>
          <p className="hp-key" aria-hidden><span><i />{p("moodWithout")}</span><span><i data-on />{p("moodWith")}</span></p>
          <ul className="hp-moods">
            {effects.map(({ id, name, withHabit, without, diff }) => {
              const flat = Math.abs(diff) < 0.2;
              const [low, high] = [place(Math.min(withHabit, without)), place(Math.max(withHabit, without))];
              return (
                <li key={id} style={{ "--c": habits.find((habit) => habit.id === id)!.color } as CSSProperties}>
                  <b className="truncate">{name}</b>
                  <strong dir="ltr" style={{ color: flat ? "var(--foreground-muted)" : undefined }}>{flat ? "≈ 0" : `${diff > 0 ? "+" : "−"}${one(Math.abs(diff))}`}</strong>
                  <div className="hp-rail" role="img" aria-label={p("moodLine", { with: one(withHabit), without: one(without) })}>
                    <u style={{ insetInlineStart: `${low}%`, width: `${high - low}%` }} />
                    <i style={{ insetInlineStart: `${place(without)}%` }} />
                    <i data-on style={{ insetInlineStart: `${place(withHabit)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

function Badges({ habits, index, today }: { habits: Habit[]; index: Index; today: string }) {
  const { t, p, percent, plural } = useProgressText();
  const badges = habitBadges(habits, index, today);
  const next = nextBadge(badges, habits, index, today);
  const title = next ? p(`badges.${next.id}.title`) : "";
  return (
    <>
      <h2 id="habits-badges" className="hd-title">{p("badgesTitle")}</h2>
      {next ? (
        <div className="hp-next" data-habit-badge={next.id} data-habits-next>
          <Medal icon={BADGE_ICON[next.id]}><Ring share={next.progress} width={3} /></Medal>
          <div className="min-w-0">
            <p className="font-semibold">{next.left === null ? p("nextBadge", { badge: title }) : p(`next.${next.unit}.${plural(next.left)}`, { count: next.left, badge: title })}</p>
            <p className="text-sm">{next.streak ? p("nextStreak", { name: next.streak.name, count: next.streak.value }) : p(`badges.${next.id}.hint`)}</p>
          </div>
        </div>
      ) : <p className="hd-sub">{t("habits.detail.allBadges")}</p>}
      <ul className="hp-medals" data-all={!next || undefined}>
        {badges.filter((badge) => badge.id !== next?.id).map((badge) => (
          <li key={badge.id} title={badge.detail ?? p(`badges.${badge.id}.hint`)} data-habit-badge={badge.id} data-earned={badge.earned || undefined}>
            <Medal icon={BADGE_ICON[badge.id]}>{!badge.earned && <Ring share={badge.progress} width={2.6} />}</Medal>
            {p(`badges.${badge.id}.title`)}
            <span className="sr-only">{badge.earned ? t("habits.detail.won") : percent(Math.round(badge.progress * 100))}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const Medal = ({ icon, children }: { icon: string; children?: ReactNode }) => (
  <span className="hp-medal" aria-hidden>{children}<EmojiIcon emoji={icon} color="var(--medal)" /></span>
);

/** A circle filled up to `share`. */
function Ring({ share, width }: { share: number; width: number }) {
  const r = 18 - width / 2;
  return (
    <svg className="hp-ring" viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r={r} strokeWidth={width} />
      {share > 0 && <circle cx="18" cy="18" r={r} strokeWidth={width} pathLength={100} strokeDasharray={`${share * 100} 100`} data-on />}
    </svg>
  );
}
