/**
 * The identifier sent to the analytics service instead of the account: a hash of the account
 * id, the same in the browser and on the server (to erase someone's statistics), never the
 * name or email.
 */
export const ANALYTICS_ID_PREFIX = "track-perso:analytics:";

export function toHex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Pages without the ids and dates they may hold: "/habits/3f2…" → "/habits/:id". */
export function cleanPath(path: string) {
  return path
    .split("?")[0]
    .split("#")[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
    // The token of a friend's invitation opens it: it never leaves the app.
    .replace(/[0-9a-f]{32}/gi, ":token")
    .replace(/\d{4}-\d{2}-\d{2}/g, ":date");
}
