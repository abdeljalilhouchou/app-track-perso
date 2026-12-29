import { fetchAllRows } from "@/lib/paging";
import type { createClient } from "@/lib/supabase/server";
import { isCalisthenicsSchemaReady } from "@/lib/calisthenics/config";
import { asStrengthSets, SHARED_KEYS } from "./shared";

type Client = Awaited<ReturnType<typeof createClient>>;

/** The app's calisthenics exercises that also exist in Strength. */
export const loadSharedExercises = (supabase: Client) => fetchAllRows((from, to) => supabase.from("calisthenics_exercises")
  .select("id, exercise_key, user_id, category, measurement_type").is("user_id", null).in("exercise_key", SHARED_KEYS).order("id").range(from, to));

/** What was done in Calisthenics on the exercises shared with Strength, as strength sets. */
export async function loadSharedStrengthSets(supabase: Client, userId: string) {
  if (!isCalisthenicsSchemaReady()) return [];
  const [exercises, sets] = await Promise.all([
    loadSharedExercises(supabase),
    fetchAllRows((from, to) => supabase.from("calisthenics_sets")
      .select("workout_id, exercise_id, exercise_position, set_number, reps, hold_seconds, assistance_kg, added_weight_kg")
      .eq("user_id", userId).order("id").range(from, to)),
  ]);
  return asStrengthSets(sets, exercises);
}
