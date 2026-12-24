"use server";

import { format } from "date-fns";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { fetchAllRows } from "@/lib/paging";
import { FRESH_START_MODULES, freshStartOf, parseCarryOn, planFreshStart, readFreshStart } from "@/lib/new-year";
import type { FreshStart } from "@/lib/habits-v2";

type Patch = { new_year_seen?: number; fresh_start_on?: string | null; fresh_start_kept?: Record<string, string | null> };

const patchOf = (fresh: FreshStart): Patch => ({ fresh_start_on: fresh.from, fresh_start_kept: fresh.kept });

async function saveOnProfile(patch: Patch): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const save = (values: Patch) => supabase.from("profiles").update(values).eq("id", user.id);
  const isMissing = (error: { code?: string; message: string }) => error.code === "42703" || error.code === "PGRST204" || error.message.toLowerCase().includes("schema cache");
  let { error } = await save(patch);
  // Before migration 0042 there are no exceptions to clear: a fresh start for everything still works.
  if (error && isMissing(error) && patch.fresh_start_kept && !Object.keys(patch.fresh_start_kept).length) {
    const rest = { ...patch };
    delete rest.fresh_start_kept;
    ({ error } = await save(rest));
  }
  if (error) return fail(isMissing(error) ? "schema" : "generic");
  revalidatePath("/", "layout");
  return ok;
}

/** Habit by habit: `dateOf` gives the new date of what the person was asked about, the rest keeps its own. */
async function saveChoices(carryOn: Record<string, boolean>, dateOf: (carriesOn: boolean, current: string | null) => string | null, extra: Patch = {}): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (error || !data) return fail("generic");
  if (!("fresh_start_kept" in data)) return fail("schema");
  let habits: { id: string }[];
  try {
    habits = await fetchAllRows((from, to) => supabase.from("habits").select("id").eq("user_id", user.id).order("id").range(from, to));
  } catch {
    return fail("generic");
  }
  // Only the person's own habits are kept: any other key sent is ignored.
  const keys = [...habits.map((habit) => habit.id), ...FRESH_START_MODULES];
  return saveOnProfile({ ...patchOf(planFreshStart(readFreshStart(data), keys, carryOn, dateOf)), ...extra });
}

/**
 * The New Year message's answer: carry on, a fresh start, or { key: carries on } habit by habit.
 * A fresh start only moves the day streaks count from: no check-in is touched.
 */
export async function answerNewYear(answer: unknown): Promise<ActionResult> {
  const year = Number(format(new Date(), "yyyy"));
  const start = freshStartOf(year);
  if (answer === "continue") return saveOnProfile({ new_year_seen: year });
  if (answer === "fresh") return saveOnProfile({ new_year_seen: year, ...patchOf({ from: start, kept: {} }) });
  const carryOn = parseCarryOn(answer);
  if (!carryOn) return fail("validation");
  return saveChoices(carryOn, (carriesOn, current) => (carriesOn ? current : start), { new_year_seen: year });
}

/** Profile > Settings: count streaks from 1 January of this year, or over the whole history again. */
export async function setFreshStart(on: unknown): Promise<ActionResult> {
  if (typeof on !== "boolean") return fail("validation");
  return saveOnProfile(patchOf({ from: on ? freshStartOf(format(new Date(), "yyyy")) : null, kept: {} }));
}

/** Profile > Settings, habit by habit: carrying on is the whole history again; a fresh start already made keeps its date. */
export async function chooseFreshStart(choices: unknown): Promise<ActionResult> {
  const carryOn = parseCarryOn(choices);
  if (!carryOn) return fail("validation");
  const start = freshStartOf(format(new Date(), "yyyy"));
  return saveChoices(carryOn, (carriesOn, current) => (carriesOn ? null : current ?? start));
}
