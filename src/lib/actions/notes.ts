"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { isNoteId, validateNoteInput } from "@/lib/notes";

function notesFail(error: { message: string; code?: string }): ActionResult {
  const message = error.message.toLowerCase();
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204" || message.includes("schema cache")) return fail("schema");
  return fail("generic");
}

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Profile > My modules: Notes on or off. Turning it off hides the module; the notes stay. */
export async function setNotesEnabled(enabled: unknown): Promise<ActionResult> {
  if (typeof enabled !== "boolean") return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("notes_settings").upsert({ user_id: user.id, enabled, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return notesFail(error);
  revalidatePath("/", "layout");
  return ok;
}

/**
 * Creates or updates a note. The id comes from the phone, so the same note sent twice (a retry,
 * the offline outbox) stays one note. Saving does not refresh the pages: the editor keeps what
 * is typed, and the list reads again when it is opened.
 */
export async function saveNote(raw: Record<string, unknown>): Promise<ActionResult> {
  const input = validateNoteInput(raw ?? {});
  if (!input) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  // A reminder set or moved is sent again (reminded_at cleared); without one, nothing is touched.
  const reminder = input.remind_at === undefined ? {} : { reminded_at: null };
  const { error } = await supabase.from("notes").upsert({ ...input, ...reminder, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) return notesFail(error);
  return ok;
}

export async function deleteNote(id: unknown): Promise<ActionResult> {
  if (!isNoteId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("notes").delete().eq("id", id).eq("user_id", user.id);
  if (error) return notesFail(error);
  return ok;
}
