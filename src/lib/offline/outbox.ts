"use client";

import { useSyncExternalStore } from "react";
import { addEntry, parseOutbox, type NewEntry, type OutboxEntry } from "./outbox-core";
import { track } from "@/lib/analytics";

const KEY = "track-perso:outbox";
const EMPTY: OutboxEntry[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; list: OutboxEntry[] } = { raw: null, list: EMPTY };

function readRaw() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** The waiting actions; the same array until something changes (for useSyncExternalStore). */
export function getOutbox(): OutboxEntry[] {
  if (typeof window === "undefined") return EMPTY;
  const raw = readRaw();
  if (raw === cache.raw) return cache.list;
  let list = EMPTY;
  try { list = raw ? parseOutbox(JSON.parse(raw)) : EMPTY; } catch { list = EMPTY; }
  cache = { raw, list };
  return list;
}

export function setOutbox(list: OutboxEntry[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list)); else localStorage.removeItem(KEY);
  } catch { /* storage full or blocked: the action is lost, as without this feature */ }
  listeners.forEach((fn) => fn());
}

export function enqueue(entry: NewEntry) {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  setOutbox(addEntry(getOutbox(), entry, id, Date.now()));
}

/** Forgets everything waiting (sign-out: it belongs to the person leaving). */
export function clearOutbox() {
  setOutbox([]);
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) fn(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(fn); window.removeEventListener("storage", onStorage); };
}

export function useOutbox() {
  return useSyncExternalStore(subscribe, getOutbox, () => EMPTY);
}

function subscribeOnline(fn: () => void) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => { window.removeEventListener("online", fn); window.removeEventListener("offline", fn); };
}

/** What the browser thinks of the network; true on the server. */
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/** The phone's own date, "YYYY-MM-DD". */
export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type Queued = { error: null; queued: true };

/** A failed request with no answer from the server: no network, or it dropped on the way. */
export function isNetworkFailure(error: unknown) {
  return (typeof navigator !== "undefined" && !navigator.onLine) || error instanceof TypeError;
}

/**
 * Runs a quick action, or keeps it for later when there is no network. The screen treats a
 * queued action as done; the outbox sends it when the network is back.
 */
export function queueable<T>(entry: NewEntry, call: () => Promise<T>): () => Promise<T | Queued> {
  // Usage statistics (with consent): the kind of action only, never what was logged.
  const event = { habit: "habit_toggled", water: "water_added", mood: "mood_logged", sleep: "sleep_logged", note: "note_saved", evening: "evening_saved", moment: "moment_added", strength: "strength_session_saved" }[entry.kind];
  return async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) { enqueue(entry); track(event, { offline: true }); return { error: null, queued: true }; }
    try {
      const result = await call();
      if (!(result && typeof result === "object" && "error" in result && result.error)) track(event, { offline: false });
      return result;
    } catch (error) {
      if (!isNetworkFailure(error)) throw error;
      enqueue(entry);
      track(event, { offline: true });
      return { error: null, queued: true };
    }
  };
}

const noop = () => () => {};
/** The phone's date, read outside render (it changes at midnight, the next render picks it up). */
export function useLocalToday() {
  return useSyncExternalStore(noop, localToday, () => "");
}
