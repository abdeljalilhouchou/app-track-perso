"use server";

import { format } from "date-fns";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { freshStartOf } from "@/lib/new-year";

async function saveOnProfile(patch: { new_year_seen?: number; fresh_start_on?: string | null }): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) {
    const missing = error.code === "42703" || error.code === "PGRST204" || error.message.toLowerCase().includes("schema cache");
    return fail(missing ? "schema" : "generic");
  }
  revalidatePath("/", "layout");
  return ok;
}

/** The New Year message's answer. A fresh start only moves the day streaks count from: no check-in is touched. */
export async function answerNewYear(choice: unknown): Promise<ActionResult> {
  if (choice !== "continue" && choice !== "fresh") return fail("validation");
  const year = Number(format(new Date(), "yyyy"));
  return saveOnProfile({ new_year_seen: year, ...(choice === "fresh" ? { fresh_start_on: freshStartOf(year) } : {}) });
}

/** Profile > Settings: count streaks from 1 January of this year, or over the whole history again. */
export async function setFreshStart(on: unknown): Promise<ActionResult> {
  if (typeof on !== "boolean") return fail("validation");
  return saveOnProfile({ fresh_start_on: on ? freshStartOf(format(new Date(), "yyyy")) : null });
}
