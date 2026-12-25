"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import type { Database, Json } from "@/types/database";
import { addDays, isDay, isEditable, LIMITS, sortMoments, toEntry, toMoment, validateEveningInput, type EveningEntry } from "@/lib/evening";
import { openPage, sealPage, type PageContent } from "@/lib/evening-crypto";
import { loadDayFacts } from "@/lib/evening-data";
import { notesKey } from "@/lib/notes-crypto";

function eveningFail(error: { message: string; code?: string }): ActionResult {
  const message = error.message.toLowerCase();
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204" || message.includes("schema cache")) return fail("schema");
  return fail("generic");
}

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** The server's date plus one: the phone may already be on tomorrow (a later time zone). */
const latestDay = () => addDays(new Date().toISOString().slice(0, 10), 1);

/** Profile > My modules: Journal on or off. Turning it off hides the module; the entries stay. */
export async function setEveningEnabled(enabled: unknown): Promise<ActionResult> {
  if (typeof enabled !== "boolean") return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("evening_settings").upsert({ user_id: user.id, enabled, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return eveningFail(error);
  revalidatePath("/", "layout");
  return ok;
}

type Client = Awaited<ReturnType<typeof createClient>>;
type Row = Database["public"]["Tables"]["evening_entries"]["Row"];
type Change = { content?: Partial<PageContent>; columns?: Partial<Pick<Row, "rating" | "prompt" | "facts" | "intention_done" | "closed">> };

/**
 * Changes one day's page: read, opened, changed, encrypted, written. The page is written only if
 * nobody else changed it in between (another phone, the encryption job); otherwise it is read
 * again, so a moment is never lost. `change` returns null when there is nothing to do.
 */
async function editPage(supabase: Client, userId: string, day: string, change: (page: EveningEntry | null) => Change | null): Promise<ActionResult> {
  let key: Buffer | null;
  try { key = notesKey(); } catch { return fail("locked"); }
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: row, error: unread } = await supabase.from("evening_entries").select("*").eq("user_id", userId).eq("entry_date", day).maybeSingle();
    if (unread) return eveningFail(unread);
    let page: EveningEntry | null;
    // Unreadable without the right key: refused, never written over.
    try { page = row ? toEntry(openPage(row, key)) : null; } catch { return fail("locked"); }
    const next = change(page);
    if (!next) return ok;
    const { moments, ...content } = sealPage({ body: page?.body ?? "", intention: page?.intention ?? "", moments: page?.moments ?? [], ...next.content }, userId, day, key);
    const values = { ...next.columns, ...content, moments: moments as Json, updated_at: new Date().toISOString() };
    if (row) {
      const { data: written, error } = await supabase.from("evening_entries").update(values).eq("user_id", userId).eq("entry_date", day).eq("updated_at", row.updated_at).select("entry_date");
      if (error) return eveningFail(error);
      if (written.length) return ok;
    } else {
      const { error } = await supabase.from("evening_entries").insert({ ...values, user_id: userId, entry_date: day });
      if (!error) return ok;
      if (error.code !== "23505") return eveningFail(error);
    }
  }
  return fail("generic");
}

/**
 * Closes a day: its rating, its text and the intention for tomorrow, next to the moments already
 * noted. One page per day, so sending it twice (a retry, the offline outbox) keeps one. The day's
 * figures are read here, on the server, and kept with the page. A new intention starts as not done.
 */
export async function saveEvening(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = validateEveningInput(raw ?? {}, latestDay());
  if (!input) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { entry_date, rating, prompt, body, intention } = input;
  const facts = await loadDayFacts(supabase, user.id, entry_date);
  const result = await editPage(supabase, user.id, entry_date, (page) => ({
    content: { body, intention },
    columns: { rating, prompt, facts: facts as Json, closed: true, intention_done: page?.intention === intention && page.intention_done },
  }));
  if (result.error) return result;
  revalidatePath("/journal", "layout");
  revalidatePath("/dashboard");
  return ok;
}

/** Notes a line during the day. Its id comes from the phone: sent twice, it is kept once. The pages read it when they are opened next. */
export async function addMoment(day: unknown, raw: unknown): Promise<ActionResult> {
  const moment = toMoment(raw);
  if (typeof day !== "string" || !isEditable(day, latestDay()) || !moment) return fail("validation");
  // The hour is the phone's: it must belong to that day, whatever the time zone.
  if (Math.abs(Date.parse(moment.at) - Date.parse(`${day}T12:00:00Z`)) > 36 * 3600_000) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  let full = false;
  const result = await editPage(supabase, user.id, day, (page) => {
    const moments = page?.moments ?? [];
    if (moments.some((item) => item.id === moment.id)) return null;
    full = moments.length >= LIMITS.moments;
    return full ? null : { content: { moments: sortMoments([...moments, moment]) }, columns: { closed: page?.closed ?? false } };
  });
  return full ? fail("full") : result;
}

export async function removeMoment(day: unknown, id: unknown): Promise<ActionResult> {
  if (typeof day !== "string" || !isEditable(day, latestDay()) || typeof id !== "string") return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  return editPage(supabase, user.id, day, (page) => page?.moments.some((item) => item.id === id) ? { content: { moments: page.moments.filter((item) => item.id !== id) } } : null);
}

/** A page kept with the star, however old. */
export async function setPageStarred(day: unknown, starred: unknown): Promise<ActionResult> {
  if (!isDay(day) || typeof starred !== "boolean") return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("evening_entries").update({ starred }).eq("user_id", user.id).eq("entry_date", day);
  return error ? eveningFail(error) : ok;
}

/** The morning card: yesterday's intention marked as done (or not). */
export async function setIntentionDone(day: unknown, done: unknown): Promise<ActionResult> {
  if (typeof day !== "string" || !isEditable(day, latestDay()) || typeof done !== "boolean") return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("evening_entries").update({ intention_done: done, updated_at: new Date().toISOString() }).eq("user_id", user.id).eq("entry_date", day);
  if (error) return eveningFail(error);
  revalidatePath("/dashboard");
  return ok;
}
