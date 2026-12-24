"use client";

import type { Habit } from "@/types/database";
import { useOutbox } from "@/lib/offline/outbox";
import { pendingHabits } from "@/lib/offline/outbox-core";

export type HabitLogRow = { habit_id: string; log_date: string; value: number | null; is_joker: boolean; note: string | null; source: string | null };

/** A habit's check-ins by date: days ticked or unticked offline show as such until they are sent. */
export function useHabitLogs(habit: Habit, saved: Map<string, HabitLogRow>) {
  const waiting = pendingHabits(useOutbox());
  const logs = new Map(saved);
  for (const key of waiting) {
    const [id, date] = [key.slice(0, key.lastIndexOf(":")), key.slice(key.lastIndexOf(":") + 1)];
    if (id !== habit.id) continue;
    if (logs.has(date)) logs.delete(date);
    else logs.set(date, { habit_id: habit.id, log_date: date, value: habit.kind === "count" ? habit.goal_value : null, is_joker: false, note: null, source: null });
  }
  return { logs, isWaiting: (date: string) => waiting.has(`${habit.id}:${date}`) };
}
