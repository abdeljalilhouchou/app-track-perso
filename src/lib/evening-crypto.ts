// Journal pages at rest: what the person writes (text, intention, moments) is encrypted by the
// server before it reaches the database, with the same key as the notes. Ratings and the day's
// figures stay readable. Server only: the key must never be sent to the browser.

import { decryptJson, encryptJson } from "./notes-crypto";
import type { Moment } from "./evening";

export type PageContent = { body: string; intention: string; moments: Moment[] };

/** Ties the text to its owner and its day, and tells it apart from a note. */
const boundTo = (userId: string, day: string) => `journal:${userId}:${day}`;

/** The columns to write for this page. Without a key they stay readable. */
export function sealPage({ body, intention, moments }: PageContent, userId: string, day: string, key: Buffer | null): PageContent & { secret: string | null } {
  if (!key) return { body, intention, moments, secret: null };
  return { body: "", intention: "", moments: [], secret: encryptJson({ body, intention, moments }, boundTo(userId, day), key) };
}

/** A database row with its page readable. A page never encrypted is returned as it is; throws when the key is missing or wrong. */
export function openPage<T extends Record<string, unknown>>(row: T, key: Buffer | null): T {
  if (typeof row.secret !== "string") return row;
  if (!key) throw new Error("NOTES_ENCRYPTION_KEY is missing");
  return { ...row, ...(decryptJson(row.secret, boundTo(String(row.user_id), String(row.entry_date)), key) as PageContent) };
}
