"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { LIMITS, PROMPTS, type EveningEntry, type Prompt } from "@/lib/evening";

/** What is being written for a day, kept on this phone until the day is closed (or the person signs out). */
export type JournalDraft = Pick<EveningEntry, "rating" | "prompt" | "body" | "intention">;

const PREFIX = "track-perso:journal:";
/** Read first: writing goes on even when the browser refuses to store anything. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** A draft from storage or from the outbox, with every field in its limits. */
export function toDraft(raw: unknown): JournalDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const text = (value: unknown, limit: number) => typeof value === "string" ? value.slice(0, limit) : "";
  return {
    rating: [1, 2, 3, 4, 5].includes(d.rating as number) ? d.rating as number : null,
    prompt: (PROMPTS as readonly unknown[]).includes(d.prompt) ? d.prompt as Prompt : "good",
    body: text(d.body, LIMITS.body), intention: text(d.intention, LIMITS.intention),
  };
}

/** Keeps the draft of a day, or forgets it (null). */
export function writeDraft(day: string, draft: JournalDraft | null) {
  const raw = draft && JSON.stringify(draft);
  if (raw) memory.set(day, raw); else memory.delete(day);
  try { if (raw) localStorage.setItem(PREFIX + day, raw); else localStorage.removeItem(PREFIX + day); } catch { /* storage full or blocked */ }
  listeners.forEach((fn) => fn());
}

/** Forgets every draft, or only those of the days not kept. */
export function clearJournalDrafts(keep: (day: string) => boolean = () => false) {
  for (const day of [...memory.keys()]) if (!keep(day)) memory.delete(day);
  try { for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) && !keep(key.slice(PREFIX.length))) localStorage.removeItem(key); } catch { /* storage blocked */ }
  listeners.forEach((fn) => fn());
}

export function useJournalDraft(day: string): JournalDraft | null {
  const read = useCallback(() => { try { return memory.get(day) ?? localStorage.getItem(PREFIX + day); } catch { return null; } }, [day]);
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => { try { return raw ? toDraft(JSON.parse(raw)) : null; } catch { return null; } }, [raw]);
}
