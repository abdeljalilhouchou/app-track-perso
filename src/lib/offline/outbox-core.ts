/**
 * The offline outbox: quick actions taken without network, kept on the phone and sent
 * when it comes back. Pure functions, so the rules are tested without a browser.
 */

export type SleepPayload = { wakeDate: string; bedtime: string; wakeTime: string; quality: number; tags: string[] };
/** A finished strength session, as saveStrengthSession takes it. */
export type StrengthPayload = {
  name: string; date: string; templateId: string | null; muscleGroups: string[]; durationMinutes: number; intensity: number; notes: string;
  exercises: { name: string; muscle: string; sets: { reps: number; weight: number }[] }[];
};

export type OutboxEntry =
  /** A habit ticked or unticked: the server toggles, so two toggles cancel out. */
  | { id: string; at: number; kind: "habit"; habitId: string; date: string }
  | { id: string; at: number; kind: "water"; date: string; ml: number }
  | { id: string; at: number; kind: "mood"; date: string; fields: Record<string, string> }
  | { id: string; at: number; kind: "sleep"; input: SleepPayload }
  /** A new note: its id comes from the phone, so sending it twice keeps one note. */
  | { id: string; at: number; kind: "note"; input: Record<string, unknown> & { id: string; note_date: string } }
  /** A day closed in the journal: one entry per day, the last version wins. */
  | { id: string; at: number; kind: "evening"; input: Record<string, unknown> & { entry_date: string } }
  /** A line noted during the day in the journal: its id comes from the phone, so sending it twice keeps one. */
  | { id: string; at: number; kind: "moment"; date: string; moment: { id: string; at: string; text: string } }
  /** A strength session finished at the gym without network; the server ignores a second copy. */
  | { id: string; at: number; kind: "strength"; input: StrengthPayload };

export type NewEntry = OutboxEntry extends infer E ? (E extends OutboxEntry ? Omit<E, "id" | "at"> : never) : never;

const MAX_ENTRIES = 200;

/** Adds an action, merging it with what is already waiting for the same thing. */
export function addEntry(list: readonly OutboxEntry[], entry: NewEntry, id: string, at: number): OutboxEntry[] {
  const next = [...list];
  if (entry.kind === "habit") {
    const same = next.findIndex((e) => e.kind === "habit" && e.habitId === entry.habitId && e.date === entry.date);
    if (same >= 0) { next.splice(same, 1); return next; }
  }
  if (entry.kind === "water") {
    const same = next.findIndex((e) => e.kind === "water" && e.date === entry.date);
    if (same >= 0) {
      const ml = (next[same] as Extract<OutboxEntry, { kind: "water" }>).ml + entry.ml;
      if (ml === 0) next.splice(same, 1); else next[same] = { ...(next[same] as Extract<OutboxEntry, { kind: "water" }>), ml, at };
      return next;
    }
  }
  if (entry.kind === "mood") {
    const same = next.findIndex((e) => e.kind === "mood" && e.date === entry.date);
    if (same >= 0) next.splice(same, 1);
  }
  if (entry.kind === "sleep") {
    const same = next.findIndex((e) => e.kind === "sleep" && e.input.wakeDate === entry.input.wakeDate);
    if (same >= 0) next.splice(same, 1);
  }
  if (entry.kind === "note") {
    const same = next.findIndex((e) => e.kind === "note" && e.input.id === entry.input.id);
    if (same >= 0) next.splice(same, 1);
  }
  if (entry.kind === "evening") {
    const same = next.findIndex((e) => e.kind === "evening" && e.input.entry_date === entry.input.entry_date);
    if (same >= 0) next.splice(same, 1);
  }
  if (entry.kind === "moment" && next.some((e) => e.kind === "moment" && e.moment.id === entry.moment.id)) return next;
  next.push({ ...entry, id, at } as OutboxEntry);
  return next.slice(-MAX_ENTRIES);
}

/** What the outbox changes on screen: habits ticked or unticked, water added per day. */
export function pendingHabits(list: readonly OutboxEntry[]) {
  return new Set(list.filter((e) => e.kind === "habit").map((e) => `${(e as Extract<OutboxEntry, { kind: "habit" }>).habitId}:${(e as Extract<OutboxEntry, { kind: "habit" }>).date}`));
}
export function pendingWater(list: readonly OutboxEntry[], date: string) {
  return list.reduce((sum, e) => sum + (e.kind === "water" && e.date === date ? e.ml : 0), 0);
}
/** The notes written offline, still on the phone (newest last). */
export function pendingNotes(list: readonly OutboxEntry[]) {
  return list.filter((e): e is Extract<OutboxEntry, { kind: "note" }> => e.kind === "note").map((e) => e.input);
}

/** The journal entry of a day still on the phone, if any. */
export function pendingEvening(list: readonly OutboxEntry[], date: string) {
  return list.filter((e): e is Extract<OutboxEntry, { kind: "evening" }> => e.kind === "evening" && e.input.entry_date === date).map((e) => e.input).pop() ?? null;
}

/** The moments of a day still on the phone. */
export function pendingMoments(list: readonly OutboxEntry[], date: string) {
  return list.filter((e): e is Extract<OutboxEntry, { kind: "moment" }> => e.kind === "moment" && e.date === date).map((e) => e.moment);
}

/** Only well-formed entries survive a read from storage. */
export function parseOutbox(raw: unknown): OutboxEntry[] {
  if (!Array.isArray(raw)) return [];
  const date = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  return raw.filter((e): e is OutboxEntry => {
    if (!e || typeof e !== "object" || typeof e.id !== "string" || typeof e.at !== "number") return false;
    if (e.kind === "habit") return typeof e.habitId === "string" && date(e.date);
    if (e.kind === "water") return date(e.date) && Number.isFinite(e.ml);
    if (e.kind === "mood") return date(e.date) && !!e.fields && typeof e.fields === "object";
    if (e.kind === "sleep") return !!e.input && date(e.input.wakeDate);
    if (e.kind === "note") return !!e.input && typeof e.input === "object" && typeof e.input.id === "string" && date(e.input.note_date);
    if (e.kind === "evening") return !!e.input && typeof e.input === "object" && date(e.input.entry_date);
    if (e.kind === "moment") return date(e.date) && !!e.moment && typeof e.moment === "object" && [e.moment.id, e.moment.at, e.moment.text].every((v) => typeof v === "string");
    if (e.kind === "strength") return !!e.input && typeof e.input === "object" && date(e.input.date) && Array.isArray(e.input.exercises);
    return false;
  });
}

export type SendResult = "sent" | "rejected" | "offline";

/**
 * Sends the entries in order. A network failure stops there and keeps the rest; an entry the
 * server refuses (invalid, gone) is dropped so it never blocks the others.
 */
export async function flushEntries(list: readonly OutboxEntry[], send: (entry: OutboxEntry) => Promise<SendResult>) {
  const left = [...list];
  let sent = 0, rejected = 0, offline = false;
  while (left.length) {
    const result = await send(left[0]).catch((): SendResult => "offline");
    if (result === "offline") { offline = true; break; }
    left.shift();
    if (result === "sent") sent += 1; else rejected += 1;
  }
  return { left, sent, rejected, offline };
}
