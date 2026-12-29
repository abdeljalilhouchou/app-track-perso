import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { logbook, logChanges, type CampDates, type LogPage, type LogRow } from "@/lib/goals-log";
import type { Goal } from "@/lib/goals";
import { decryptJson, encryptJson, notesKey } from "@/lib/notes-crypto";

type Client = Awaited<ReturnType<typeof createClient>>;
export const GOAL_PHOTOS = "goal-photos";
/** How long a link to a photo works: the time of a visit. */
const LINK_SECONDS = 6 * 3600;

const boundTo = (userId: string, goalId: string, camp: string) => `goal:${userId}:${goalId}:${camp}`;
/** The columns to write for a page's sentence: encrypted like the notes when the key is set. */
export function sealGoalNote(note: string, userId: string, goalId: string, camp: string): { note: string; secret: string | null } {
  const key = note ? notesKey() : null;
  return key ? { note: "", secret: encryptJson(note, boundTo(userId, goalId, camp), key) } : { note, secret: null };
}

export type LogRows = { state: "schema" | "locked" } | { state: "ok"; rows: LogRow[] };
/** What is stored for a goal. "schema" before migration 0046; "locked" when the sentences cannot be opened: they must not be written over. */
export async function loadLogRows(supabase: Client, userId: string, goalId: string): Promise<LogRows> {
  const { data, error } = await supabase.from("goal_pages").select("*").eq("goal_id", goalId).eq("user_id", userId);
  if (error) return { state: "schema" };
  try {
    return {
      state: "ok",
      rows: (data ?? []).map((row) => {
        if (!row.secret) return { camp: row.camp, on: row.reached_on, note: row.note, photo: row.photo };
        const key = notesKey();
        if (!key) throw new Error("NOTES_ENCRYPTION_KEY is missing");
        return { camp: row.camp, on: row.reached_on, note: String(decryptJson(row.secret, boundTo(userId, goalId, row.camp), key)), photo: row.photo };
      }),
    };
  } catch {
    console.error("[goals] encrypted pages cannot be read: check NOTES_ENCRYPTION_KEY");
    return { state: "locked" };
  }
}

/** `url`: a link to the photo that expires, for this visit only. */
export type LogbookPage = LogPage & { url: string | null };
/** `behind`: some days are not stored yet. */
export type Logbook = { state: "schema" | "locked" | "ok"; pages: LogbookPage[]; behind: boolean };

/** The logbook as the page of a goal shows it. Without its table, the pages are there but cannot be written on. */
export async function loadLogbook(supabase: Client, userId: string, goal: Goal, dates: CampDates, today: string): Promise<Logbook> {
  const stored = await loadLogRows(supabase, userId, goal.id), rows = stored.state === "ok" ? stored.rows : [];
  const pages = logbook(goal, rows, dates, today), paths = pages.flatMap((page) => (page.photo ? [page.photo] : [])), links = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from(GOAL_PHOTOS).createSignedUrls(paths, LINK_SECONDS);
    for (const link of data ?? []) if (link.path && link.signedUrl) links.set(link.path, link.signedUrl);
  }
  const { save, drop } = logChanges(goal, rows, pages);
  return { state: stored.state, pages: pages.map((page) => ({ ...page, url: (page.photo && links.get(page.photo)) || null })), behind: stored.state === "ok" && save.length + drop.length > 0 };
}

/** Stores the day of each camp reached, so that the logbook keeps it whatever comes next. */
export async function keepLogDates(supabase: Client, userId: string, goal: Goal, dates: CampDates, today: string): Promise<{ message: string; code?: string } | null> {
  const stored = await loadLogRows(supabase, userId, goal.id);
  if (stored.state !== "ok") return null;
  const { save, drop } = logChanges(goal, stored.rows, logbook(goal, stored.rows, dates, today));
  if (drop.length) {
    const { error } = await supabase.from("goal_pages").delete().eq("goal_id", goal.id).eq("user_id", userId).in("camp", drop);
    if (error) return error;
  }
  if (!save.length) return null;
  const { error } = await supabase.from("goal_pages").upsert(save.map(({ camp, on }) => ({ goal_id: goal.id, user_id: userId, camp, reached_on: on })), { onConflict: "goal_id,camp" });
  return error;
}
