// Notes at rest: what the person writes (title, text, tags, checklist) is encrypted by the server
// before it reaches the database. The key lives only in the host's environment
// (NOTES_ENCRYPTION_KEY), so a copy of the database alone does not reveal the notes.
// Server only: the key must never be sent to the browser.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type NoteContent = { title: string; body: string; tags: string[]; items: unknown[] };

const VERSION = "v1";
/** What the readable columns hold once a note is encrypted. */
const BLANK = { title: "", body: "", tags: [] as string[], items: [] as unknown[] };

/** The key (32 bytes in base64), or null when encryption is not set up. A malformed key is an error, never "no key". */
export function notesKey(raw: string | undefined = process.env.NOTES_ENCRYPTION_KEY): Buffer | null {
  const value = raw?.trim();
  if (!value) return null;
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("NOTES_ENCRYPTION_KEY must be 32 bytes in base64");
  return key;
}

/** Ties the text to its note and its owner: copied to another row, it can no longer be opened. */
const boundTo = (userId: string, noteId: string) => `${userId}:${noteId}`;

/** Encrypts a value for one place only (`boundTo`): it can be opened nowhere else. Also used by the journal. */
export function encryptJson(value: unknown, boundTo: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(boundTo.toLowerCase()));
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** Throws when the key or the place is wrong, or the text was changed. */
export function decryptJson(secret: string, boundTo: string, key: Buffer): unknown {
  const [version, iv, tag, data] = secret.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("unknown encrypted format");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(boundTo.toLowerCase()));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8"));
}

export function encryptNote({ title, body, tags, items }: NoteContent, userId: string, noteId: string, key: Buffer): string {
  return encryptJson({ title, body, tags, items }, boundTo(userId, noteId), key);
}

export function decryptNote(secret: string, userId: string, noteId: string, key: Buffer): NoteContent {
  return decryptJson(secret, boundTo(userId, noteId), key) as NoteContent;
}

/** The columns to write for this content. Without a key they stay readable, as before migration 0040. */
export function sealNote(content: NoteContent, userId: string, noteId: string, key: Buffer | null): NoteContent & { secret?: string } {
  if (!key) return content;
  return { ...BLANK, secret: encryptNote(content, userId, noteId, key) };
}

/** A database row with its content readable. A note never encrypted is returned as it is. */
export function openNote<T extends Record<string, unknown>>(row: T, key: Buffer | null): T {
  if (typeof row.secret !== "string") return row;
  if (!key) throw new Error("NOTES_ENCRYPTION_KEY is missing");
  return { ...row, ...decryptNote(row.secret, String(row.user_id), String(row.id), key) };
}
