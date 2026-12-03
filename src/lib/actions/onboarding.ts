"use server";

import { createClient } from "@/lib/supabase/server";
import { dbFail, fail, ok, type ActionResult } from "@/lib/actions/result";
import { sanitizeOnboarding } from "@/lib/onboarding";

/** Saves what the person has seen of the guide on their profile. */
export async function saveOnboarding(state: unknown): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const { error } = await supabase.from("profiles").update({ onboarding: sanitizeOnboarding(state) }).eq("id", user.id);
  return error ? dbFail(error) : ok;
}
