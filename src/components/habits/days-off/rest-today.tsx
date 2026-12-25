"use client";

import { useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useActionToast } from "@/components/toast/use-action-toast";
import { EmojiIcon } from "@/components/ui/icon";
import { useDaysOffText } from "@/components/habits/days-off/use-days-off-text";
import { toggleHabitLog } from "@/lib/actions/habits";
import { nextDueDay } from "@/lib/days-off";
import { currentStreak, type LogLite } from "@/lib/habits-v2";
import { queueable } from "@/lib/offline/outbox";
import type { Habit } from "@/types/database";

type Index = Map<string, Map<string, LogLite>>;

/** Today is a day off for some habits: why, when they are back, and that the streak waits. */
export function RestBanner({ habits, index, today }: { habits: Habit[]; index: Index; today: string }) {
  const { o, long, dated, streak, reason } = useDaysOffText();
  const [first] = habits;
  const reasons = new Set(habits.map((habit) => reason(habit, today)));
  const back = habits.map((habit) => nextDueDay(habit, today)).filter((day): day is string => !!day).sort()[0];
  const running = currentStreak(first, index.get(first.id), today);
  const one = habits.length === 1;
  return (
    <section className="rest-banner" style={{ "--c": one ? first.color : "var(--habit)" } as CSSProperties} aria-labelledby="rest-title" data-rest-banner={habits.length}>
      <span className="rest-leaf" aria-hidden><i>{dated(today, { month: "short" })}</i>{Number(today.slice(8))}</span>
      <div className="min-w-0">
        <h2 id="rest-title" className="font-bold break-words">{reasons.size === 1 ? [...reasons][0] : o("title")}</h2>
        <p className="text-sm text-foreground-muted">
          {o(`today.${one ? "one" : "many"}${back ? "" : "NoDate"}`, { name: first.name, count: habits.length, date: back ? long(back) : "" })}
          {one && running > 0 && ` ${o("today.streak", { streak: streak(first, running) })}`}
        </p>
      </div>
    </section>
  );
}

/** The habits resting today, in short; done anyway, they go back to the day's list. */
export function RestList({ habits, index, today }: { habits: Habit[]; index: Index; today: string }) {
  const { o, streak, t } = useDaysOffText();
  const run = useActionToast();
  const [pending, startTransition] = useTransition();
  return (
    <section aria-labelledby="rest-list" className="space-y-3" data-rest-list>
      <h2 id="rest-list" className="font-semibold">{o("today.section")}</h2>
      <ul className="space-y-3">
        {habits.map((habit) => {
          const running = currentStreak(habit, index.get(habit.id), today);
          return (
            <li key={habit.id} className="rest-card" data-rest-habit={habit.name}>
              <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-xl" style={{ background: `color-mix(in srgb, ${habit.color} 18%, var(--surface))` }}><EmojiIcon emoji={habit.icon} color={habit.color} /></span>
              <div className="min-w-0 flex-1">
                <Link href={`/habits/${habit.id}`} className="block font-semibold leading-tight break-words hover:underline">{habit.name}</Link>
                <p className="text-sm text-foreground-muted">{running > 0 ? o("today.streakLine", { streak: streak(habit, running) }) : t(`habits.v2.moments.${habit.moment ?? "any"}`)}</p>
              </div>
              {habit.kind === "count" ? <Link href={`/habits/${habit.id}`} className="rest-act">{o("today.open")}</Link> : (
                <button type="button" disabled={pending} aria-label={o("today.markDone", { name: habit.name })} className="rest-act" data-rest-done
                  onClick={() => startTransition(async () => void (await run(queueable({ kind: "habit", habitId: habit.id, date: today }, () => toggleHabitLog(habit.id, today)), { success: habit.name })))}>
                  {o("today.done")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
