"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLanguage } from "@/components/language-provider";
import type { HabitLogRow } from "@/components/habits/use-habit-logs";
import { formatLocalizedDate } from "@/lib/format-date";
import { weekdaySlug } from "@/lib/habit-categories";
import { canOpenDay, habitMonth } from "@/lib/habit-detail";
import { addDays, isDayOff, isFlexible, isResting, isScheduled, type HabitLite } from "@/lib/habits-v2";
import { Icon } from "@/components/ui/icon";

/** Months ahead that can be opened, to plan days off. */
const AHEAD = 3;
const Arrow = () => <Icon name="caret-left" size={20} />;

/** The habit's calendar: days kept in a row form a band; a tap opens a day, drawn by `renderDay`. */
export function HabitMonth({ habit, logs, today, canRest, renderDay }: {
  habit: HabitLite;
  logs: Map<string, HabitLogRow>;
  today: string;
  /** Days off can be chosen: the days to come open too. */
  canRest: boolean;
  renderDay: (date: string) => ReactNode;
}) {
  const { t, language } = useLanguage();
  const d = (key: string, vars?: Record<string, string | number>) => t(`habits.detail.${key}`, vars);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = habitMonth(habit, logs, today, month);
  // A check-in can be added up to a month before the habit's first day (it then starts there).
  const created = habit.created_at.slice(0, 10);
  const firstMonth = (habit.kind === "avoid" ? created : addDays(created, -31)).slice(0, 7);
  const lastMonth = canRest ? addDays(`${today.slice(0, 7)}-15`, AHEAD * 30).slice(0, 7) : today.slice(0, 7);
  const move = (by: number) => {
    const date = new Date(`${month}-15T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + by);
    setStep(by);
    setPicked(null);
    setMonth(date.toISOString().slice(0, 7));
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => move(-1)} disabled={month <= firstMonth} aria-label={t("habits.calendar.prevMonth")} className="hd-icon rtl:rotate-180" data-habit-month-prev><Arrow /></button>
        <div className="min-w-0 text-center">
          <h2 id="habit-month" className="hd-title first-letter:uppercase" aria-live="polite">{formatLocalizedDate(`${month}-15`, language, { month: "long", year: "numeric", numberingSystem: "latn" })}</h2>
          {shown.expected > 0 && <p className="hd-sub tabular-nums">{d("monthCount", { done: shown.done, expected: shown.expected, rate: Math.round((shown.done / shown.expected) * 100) })}</p>}
        </div>
        <button type="button" onClick={() => move(1)} disabled={month >= lastMonth} aria-label={t("habits.calendar.nextMonth")} className="hd-icon rotate-180 rtl:rotate-0" data-habit-month-next><Arrow /></button>
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-xs text-foreground-muted" aria-hidden>
        {[1, 2, 3, 4, 5, 6, 7].map((day) => <span key={day}>{t(`habits.weekdaysShort.${weekdaySlug(day)}`)}</span>)}
      </div>
      <motion.div key={month} initial={step ? { x: step * 32, opacity: 0 } : false} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }} className="mt-1.5 grid grid-cols-7 gap-y-1.5" data-habit-month={month}>
        {Array.from({ length: shown.offset }, (_, i) => <span key={`pad-${i}`} />)}
        {shown.days.map(({ date, state, joinsBefore, joinsAfter }) => {
          const note = !!logs.get(date)?.note;
          const rests = isScheduled(habit, date) && isDayOff(habit, date) && (date > today || isResting(habit, logs.get(date), date));
          const props = {
            className: "hd-day", "data-day": date, "data-state": state ?? "none", "data-before": joinsBefore || undefined, "data-after": joinsAfter || undefined,
            "data-today": date === today || undefined, "data-note": note || undefined, "data-rest": rests || undefined,
          };
          const content = <span>{Number(date.slice(8))}</span>;
          if (!canOpenDay(habit, logs, date, today) && !(canRest && date > today && isScheduled(habit, date))) return <span key={date} {...props}>{content}</span>;
          const name = formatLocalizedDate(date, language, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" });
          const label = t("habits.v2.card.dayLabel", { day: name, state: rests ? t("daysOff.single") : date > today ? t("daysOff.upcoming") : state === null || state === "off" ? d("notDone") : t(`habits.v2.card.states.${state}`) });
          return <button key={date} type="button" {...props} aria-label={note ? `${label}, ${d("legend.note")}` : label} aria-expanded={picked === date} data-picked={picked === date || undefined} onClick={() => setPicked(picked === date ? null : date)}>{content}</button>;
        })}
      </motion.div>

      <AnimatePresence initial={false}>
        {picked && (
          <motion.div key="day" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden" data-habit-day-panel={picked}>
            <div className="pt-3.5">{renderDay(picked)}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <ul className="hd-legend">
        <li><i data-kind="done" />{d("legend.done")}</li>
        {habit.kind !== "avoid" && habit.joker_enabled !== false && <li><i data-kind="joker" />{d("legend.joker")}</li>}
        {/* "3 times a week" is judged by the week: no day is missed. */}
        {!isFlexible(habit) && <li><i data-kind="missed" />{d(habit.kind === "avoid" ? "legend.slip" : "legend.missed")}</li>}
        {habit.days_off && <li><i data-kind="rest" />{t("daysOff.legend")}</li>}
        <li><i data-kind="note" />{d("legend.note")}</li>
      </ul>
    </>
  );
}
