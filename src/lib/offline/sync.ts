"use client";

import { toggleHabitLog } from "@/lib/actions/habits";
import { logMood } from "@/lib/actions/mood";
import { addWater } from "@/lib/actions/nutrition";
import { saveSleep } from "@/lib/actions/sleep";
import { saveNote } from "@/lib/actions/notes";
import { addMoment, saveEvening } from "@/lib/actions/evening";
import { saveStrengthSession } from "@/lib/actions/strength";
import { flushEntries, type OutboxEntry, type SendResult } from "./outbox-core";
import { getOutbox, isNetworkFailure, setOutbox } from "./outbox";

async function send(entry: OutboxEntry): Promise<SendResult> {
  try {
    let result: { error: string | null };
    if (entry.kind === "habit") result = await toggleHabitLog(entry.habitId, entry.date);
    else if (entry.kind === "water") result = await addWater(entry.ml, entry.date);
    else if (entry.kind === "sleep") result = await saveSleep(entry.input);
    else if (entry.kind === "note") result = await saveNote(entry.input);
    else if (entry.kind === "evening") result = await saveEvening(entry.input);
    else if (entry.kind === "moment") result = await addMoment(entry.date, entry.moment);
    else if (entry.kind === "strength") result = await saveStrengthSession(entry.input);
    else {
      const form = new FormData();
      for (const [key, value] of Object.entries(entry.fields)) form.set(key, value);
      result = await logMood(form);
    }
    return result.error ? "rejected" : "sent";
  } catch (error) {
    if (isNetworkFailure(error)) return "offline";
    return "rejected";
  }
}

let running: Promise<{ sent: number; rejected: number; offline: boolean }> | null = null;

/**
 * Sends what waits, in order, once at a time. Whatever was added while sending stays in
 * the outbox for the next round.
 */
export function flushOutbox() {
  if (running) return running;
  running = (async () => {
    const before = getOutbox();
    if (!before.length) return { sent: 0, rejected: 0, offline: false };
    const result = await flushEntries(before, send);
    const done = new Set(before.filter((e) => !result.left.includes(e)).map((e) => e.id));
    setOutbox(getOutbox().filter((e) => !done.has(e.id)));
    return { sent: result.sent, rejected: result.rejected, offline: result.offline };
  })().finally(() => { running = null; });
  return running;
}
