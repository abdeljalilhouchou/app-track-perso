"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { addDays, isEditable, validateEveningInput } from "@/lib/evening";
import { loadDayFacts } from "@/lib/evening-data";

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

/**
 * Closes a day: its rating, its sentence and the intention for tomorrow. One entry per day, so
 * sending it twice (a retry, the offline outbox) keeps one. The day's figures are read here, on
 * the server, and kept with the entry. A new intention starts as not done.
 */
export async function saveEvening(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = validateEveningInput(raw ?? {}, latestDay());
  if (!input) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const [facts, existing] = await Promise.all([
    loadDayFacts(supabase, user.id, input.entry_date),
    supabase.from("evening_entries").select("intention, intention_done").eq("user_id", user.id).eq("entry_date", input.entry_date).maybeSingle(),
  ]);
  if (existing.error) return eveningFail(existing.error);
  const done = existing.data?.intention === input.intention ? existing.data.intention_done : false;
  const { error } = await supabase.from("evening_entries").upsert(
    { ...input, facts, intention_done: done, user_id: user.id, updated_at: new Date().toISOString() },
    { onConflict: "user_id,entry_date" },
  );
  if (error) return eveningFail(error);
  revalidatePath("/journal", "layout");
  revalidatePath("/dashboard");
  return ok;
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
