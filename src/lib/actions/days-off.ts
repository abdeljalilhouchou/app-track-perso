"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbFail, fail, NOT_SIGNED_IN, ok, type ActionResult } from "@/lib/actions/result";
import { fetchAllRows } from "@/lib/paging";
import { changeDaysOff, readDaysOff, type DaysOffChange } from "@/lib/days-off";

/** One change to the holidays, vacations or single days off. No check-in is touched. */
export async function saveDaysOff(change: DaysOffChange): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(NOT_SIGNED_IN);

  // Every column: naming one that a migration has not added yet would fail.
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error) return dbFail(error);
  const current = readDaysOff(data);
  if (!current) return fail("La base de données doit être mise à jour (une migration SQL n'a pas encore été exécutée).");

  let habits: { id: string }[];
  try {
    habits = await fetchAllRows((from, to) => supabase.from("habits").select("id").eq("user_id", user.id).order("id").range(from, to));
  } catch {
    return fail("Une erreur est survenue. Réessaie dans un instant.");
  }
  const next = changeDaysOff(current, change, habits.map((habit) => habit.id));
  if (!next) return fail("Date ou habitude invalide.");

  const { error: saveError } = await supabase.from("profiles").update({ days_off: next }).eq("id", user.id);
  if (saveError) return dbFail(saveError);
  revalidatePath("/", "layout");
  return ok;
}
