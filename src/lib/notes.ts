// Notes: pure rules (shape, validation, grouping, search), tested without a browser.

import { fold } from "./budget-more";

export const NOTE_COLORS = ["none", "yellow", "green", "pink", "sky", "violet"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];
/** The tags offered first; the person can type their own. */
export const SUGGESTED_TAGS = ["idee", "travail", "a-faire", "perso"] as const;

export const LIMITS = { title: 120, body: 5000, tags: 8, tag: 24, items: 60, item: 200 } as const;

export type NoteItem = { id: string; text: string; done: boolean };
export type Note = {
  id: string; title: string; body: string; color: NoteColor; tags: string[]; pinned: boolean;
  items: NoteItem[]; note_date: string; created_at: string; updated_at: string;
  /** When to send the reminder (ISO time), null without one. Needs migration 0035. */
  remind_at: string | null;
};
/** remind_at is sent only when the note has or had a reminder, so notes keep saving before migration 0035. */
export type NoteInput = Pick<Note, "id" | "title" | "body" | "color" | "tags" | "pinned" | "items" | "note_date"> & { remind_at?: string | null };

/** A reminder time as stored (ISO, UTC), or null when the value is not a real time within ±2 years. */
export function parseRemindAt(value: unknown, now = Date.now()): string | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time) || Math.abs(time - now) > 2 * 366 * 86400000) return null;
  return new Date(time).toISOString();
}

const isColor = (value: unknown): value is NoteColor => typeof value === "string" && (NOTE_COLORS as readonly string[]).includes(value);
export const isNoteId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A tag as stored: lower case, no "#", no accents, words joined by "-". */
export function normalizeTag(raw: string): string {
  return fold(raw.replace(/^#+/, "")).trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, LIMITS.tag);
}

/** The checklist from the database, cleaned: known fields only, no empty lines. */
function toItems(raw: unknown): NoteItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index) => item && typeof item === "object" && typeof (item as NoteItem).text === "string" && (item as NoteItem).text.trim()
    ? [{ id: typeof (item as NoteItem).id === "string" && (item as NoteItem).id ? (item as NoteItem).id : `i${index}`, text: (item as NoteItem).text.slice(0, LIMITS.item), done: (item as NoteItem).done === true }]
    : []).slice(0, LIMITS.items);
}

export function toNote(row: Record<string, unknown>): Note {
  return {
    id: String(row.id), title: typeof row.title === "string" ? row.title : "", body: typeof row.body === "string" ? row.body : "",
    color: isColor(row.color) ? row.color : "none",
    tags: Array.isArray(row.tags) ? [...new Set(row.tags.filter((tag): tag is string => typeof tag === "string").map(normalizeTag).filter(Boolean))].slice(0, LIMITS.tags) : [],
    pinned: row.pinned === true, items: toItems(row.items), note_date: String(row.note_date ?? ""),
    created_at: String(row.created_at ?? ""), updated_at: String(row.updated_at ?? row.created_at ?? ""),
    remind_at: typeof row.remind_at === "string" ? row.remind_at : null,
  };
}

/** Checks what the page sends; null when it cannot be saved. Text is kept as typed (trimmed at the ends). */
export function validateNoteInput(raw: Record<string, unknown>): NoteInput | null {
  if (!isNoteId(raw.id) || !isDay(raw.note_date)) return null;
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const body = typeof raw.body === "string" ? raw.body.replace(/\s+$/, "") : "";
  if (title.length > LIMITS.title || body.length > LIMITS.body) return null;
  if (raw.color !== undefined && !isColor(raw.color)) return null;
  if (!Array.isArray(raw.tags ?? []) || !Array.isArray(raw.items ?? [])) return null;
  const tags = [...new Set(((raw.tags ?? []) as unknown[]).filter((tag): tag is string => typeof tag === "string").map(normalizeTag).filter(Boolean))];
  if (tags.length > LIMITS.tags) return null;
  const items = ((raw.items ?? []) as unknown[]).flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const text = typeof (item as NoteItem).text === "string" ? (item as NoteItem).text.trim() : "";
    if (!text) return [];
    const id = typeof (item as NoteItem).id === "string" && /^[\w-]{1,40}$/.test((item as NoteItem).id) ? (item as NoteItem).id : `i${index}`;
    return [{ id, text, done: (item as NoteItem).done === true }];
  });
  if (items.length > LIMITS.items || items.some((item) => item.text.length > LIMITS.item)) return null;
  if (!title && !body.trim() && !items.length) return null;
  const input: NoteInput = { id: raw.id, title, body, color: isColor(raw.color) ? raw.color : "none", tags, pinned: raw.pinned === true, items, note_date: raw.note_date };
  if (raw.remind_at !== undefined) {
    const remindAt = raw.remind_at === null || raw.remind_at === "" ? null : parseRemindAt(raw.remind_at);
    if (remindAt === null && raw.remind_at !== null && raw.remind_at !== "") return null;
    input.remind_at = remindAt;
  }
  return input;
}

/** How far the checklist is: done, total and share (0 to 1); null without a checklist. */
export function checklistProgress(items: NoteItem[]): { done: number; total: number; share: number } | null {
  if (!items.length) return null;
  const done = items.filter((item) => item.done).length;
  return { done, total: items.length, share: done / items.length };
}

/** Undone items first, done ones at the bottom, each group in its own order. */
export function sortItems(items: NoteItem[]): NoteItem[] {
  return [...items.filter((item) => !item.done), ...items.filter((item) => item.done)];
}

/** What the card shows when the note has no title: its first words. */
export function noteHeading(note: Pick<Note, "title" | "body" | "items">): string {
  if (note.title.trim()) return note.title.trim();
  const line = note.body.split("\n").map((part) => part.trim()).find(Boolean) ?? note.items[0]?.text ?? "";
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}

/** Newest first: by day, then by the last change. */
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => b.note_date.localeCompare(a.note_date) || b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id));
}

export type NoteGroups = { pinned: Note[]; days: { day: string; notes: Note[] }[] };

/** Pinned notes on top, then the others day by day, newest first. */
export function groupNotes(notes: Note[]): NoteGroups {
  const sorted = sortNotes(notes);
  const days: { day: string; notes: Note[] }[] = [];
  for (const note of sorted) {
    if (note.pinned) continue;
    const last = days[days.length - 1];
    if (last?.day === note.note_date) last.notes.push(note); else days.push({ day: note.note_date, notes: [note] });
  }
  return { pinned: sorted.filter((note) => note.pinned), days };
}

/** Every tag used, the most used first (then alphabetical). */
export function tagCounts(notes: Note[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const note of notes) for (const tag of note.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export const NOTE_SCOPES = ["all", "month", "lists", "pinned"] as const;
export type NoteScope = (typeof NOTE_SCOPES)[number];

/** Notes whose title, text, checklist or tags hold every word typed (accents and case ignored). */
export function searchNotes(notes: Note[], query: string, scope: NoteScope = "all", today = ""): Note[] {
  const words = fold(query).trim().split(/\s+/).filter(Boolean);
  return sortNotes(notes).filter((note) => {
    if (scope === "month" && note.note_date.slice(0, 7) !== today.slice(0, 7)) return false;
    if (scope === "lists" && !note.items.length) return false;
    if (scope === "pinned" && !note.pinned) return false;
    if (!words.length) return true;
    const text = fold([note.title, note.body, ...note.items.map((item) => item.text), ...note.tags.map((tag) => `#${tag}`)].join(" "));
    return words.every((word) => text.includes(word));
  });
}

/** The line of the body that holds the first word searched, for the result card. */
export function matchingLine(note: Note, query: string): string {
  const word = fold(query).trim().split(/\s+/)[0] ?? "";
  const lines = [...note.body.split("\n"), ...note.items.map((item) => item.text)].map((line) => line.trim()).filter(Boolean);
  const line = (word && lines.find((part) => fold(part).includes(word))) || lines[0] || "";
  return line.length > 140 ? `${line.slice(0, 137).trimEnd()}…` : line;
}

/**
 * Whether a note seems to hold a secret: a password, PIN, card or IBAN number, or a recovery
 * key. Notes are stored as plain text, so the editor warns instead of keeping it silently.
 */
export function looksLikeSecret(text: string): boolean {
  // A keyword followed by ":" or "=" and a value, e.g. "mdp : Soleil42" or "code PIN = 1234".
  const labelled = /(?:^|[^\p{L}])(mot de passe|mdp|password|passwd|pwd|code pin|pin|code secret|كلمة السر|كلمة المرور|cvv|cvc|seed phrase|clé de récupération|recovery key)\s*[:=]\s*\S{3,}/iu;
  if (labelled.test(text)) return true;
  if (/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/.test(text)) return true; // IBAN
  const digits = text.replace(/[\s-]/g, "").match(/\d{13,19}/g) ?? [];
  return digits.some((run) => luhn(run)); // card number
}

function luhn(number: string) {
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let d = Number(number[number.length - 1 - i]);
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}
