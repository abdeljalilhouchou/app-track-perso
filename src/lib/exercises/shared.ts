import { DEFAULT_EXERCISES, exerciseKey } from "@/lib/strength";
import { builtinKey } from "./catalog";
import type { CalisthenicsSet } from "@/types/database";
import type { RawSet } from "@/lib/strength-stats";

/**
 * Exercises found in both Strength and Calisthenics: one exercise, one history. Each module keeps
 * writing its own sets; they are only read together, so nothing is ever moved or counted twice in
 * the figures of a session or a week. Built-in calisthenics key → name on the strength side.
 */
const SHARED: Record<string, string> = {
  "push-up": "Pompes",
  "incline-push-up": "Pompes inclinées",
  "diamond-push-up": "Pompes diamant",
  "pike-push-up": "Pompes piquées",
  "dips": "Dips (triceps)",
  "bench-dips": "Dips sur banc",
  "pull-up": "Tractions",
  "chin-up": "Tractions supination",
  "australian-row": "Rowing inversé",
  "dead-hang": "Suspension à la barre",
  "bodyweight-squat": "Squat au poids du corps",
  "split-squat": "Fentes statiques",
  "walking-lunge": "Fentes marchées",
  "bulgarian-split-squat": "Squat bulgare",
  "pistol-squat": "Squat pistol",
  "plank": "Gainage (planche)",
  "hollow-body-hold": "Hollow hold",
  "hanging-knee-raise": "Relevé de genoux suspendu",
  "hanging-leg-raise": "Relevé de jambes suspendu",
  "lying-leg-raise": "Relevé de jambes allongé",
  "l-sit": "Équerre",
  // Added with 0047.
  "decline-push-up": "Pompes déclinées",
  "wide-push-up": "Pompes prise large",
  "handstand-push-up": "Pompes en équilibre",
  "chest-dips": "Dips (pectoraux)",
  "neutral-grip-pull-up": "Tractions prise neutre",
  "wide-grip-pull-up": "Tractions prise large",
  "superman": "Superman",
  "reverse-lunge": "Fentes arrière",
  "lateral-lunge": "Fentes latérales",
  "sissy-squat": "Sissy squat",
  "wall-sit": "Chaise au mur",
  "nordic-curl": "Nordic curl",
  "glute-bridge": "Pont fessier",
  "single-leg-hip-thrust": "Hip thrust une jambe",
  "high-plank": "Planche bras tendus",
  "bear-plank": "Planche de l’ours",
  "crunch": "Crunch",
  "reverse-crunch": "Crunch inversé",
  "bicycle-crunch": "Crunch bicyclette",
  "sit-up": "Sit-up",
  "v-up": "V-up",
  "flutter-kicks": "Ciseaux",
  "mountain-climber": "Mountain climber",
  "dead-bug": "Dead bug",
  "bird-dog": "Bird dog",
  "toes-to-bar": "Pieds à la barre",
};
/** Held for a time: Strength has no field for it, the seconds are typed as repetitions there. */
const HELD = new Set(["dead-hang", "plank", "hollow-body-hold", "l-sit", "wall-sit", "high-plank", "bear-plank"]);

export const SHARED_KEYS = Object.keys(SHARED);
const muscles = new Map(DEFAULT_EXERCISES.map((exercise) => [exercise.name, exercise.muscle]));
const byName = new Map(Object.entries(SHARED).map(([key, name]) => [exerciseKey(name), key]));

/** The strength name of a built-in calisthenics exercise, when it exists there too. */
export const strengthNameOf = (caliKey: string): string | null => (Object.hasOwn(SHARED, caliKey) ? SHARED[caliKey] : null);
/** The built-in calisthenics key of a strength name, when it exists there too. */
export const caliKeyOf = (strengthName: string): string | null => byName.get(exerciseKey(strengthName)) ?? null;
/** The 3D demonstration of a built-in calisthenics exercise: the strength one when they are the same. */
export const caliDemonstration = (caliKey: string) => { const name = strengthNameOf(caliKey); return !name ? `calisthenics-${caliKey}` : muscles.has(name) ? builtinKey(name) : caliKey; };
export const isHeld = (caliKey: string) => HELD.has(caliKey);

type CaliRow = Pick<CalisthenicsSet, "workout_id" | "exercise_id" | "reps" | "hold_seconds" | "assistance_kg" | "added_weight_kg"> & Partial<Pick<CalisthenicsSet, "exercise_position" | "set_number">>;
export type CaliExercise = { id: string; exercise_key: string; user_id: string | null };

/**
 * Calisthenics sets as Strength reads them. Helped repetitions (band, machine) are left out: they
 * would pass for full ones in the last performance and the records.
 */
export function asStrengthSets(sets: CaliRow[], exercises: CaliExercise[]): RawSet[] {
  const names = new Map(exercises.flatMap((exercise) => { const name = exercise.user_id === null ? strengthNameOf(exercise.exercise_key) : null; return name ? [[exercise.id, name] as const] : []; }));
  return sets.flatMap((set) => {
    const name = set.exercise_id ? names.get(set.exercise_id) : undefined, value = set.reps ?? set.hold_seconds;
    if (!name || !value || Number(set.assistance_kg) > 0) return [];
    return [{ workout_id: set.workout_id, exercise_name: name, muscle_group: muscles.get(name) ?? "Quadriceps", exercise_position: set.exercise_position ?? 0, set_number: set.set_number ?? 1, reps: value, weight_kg: Number(set.added_weight_kg) || 0 }];
  });
}

/** Strength sets as Calisthenics reads them: the weight is an added load. */
export function asCaliSets<T extends Omit<RawSet, "muscle_group">>(sets: T[], exercises: (CaliExercise & Pick<CalisthenicsSet, "category" | "measurement_type">)[]): CalisthenicsSet[] {
  const byKey = new Map(exercises.filter((exercise) => exercise.user_id === null).map((exercise) => [exercise.exercise_key, exercise]));
  return sets.flatMap((set, index) => {
    const key = caliKeyOf(set.exercise_name), exercise = key ? byKey.get(key) : undefined;
    if (!key || !exercise || !(set.reps > 0)) return [];
    const held = isHeld(key);
    return [{ id: `strength-${index}`, user_id: "", workout_id: set.workout_id, exercise_id: exercise.id, exercise_name: set.exercise_name, category: exercise.category, measurement_type: exercise.measurement_type,
      exercise_position: set.exercise_position, set_number: set.set_number, reps: held ? null : set.reps, hold_seconds: held ? set.reps : null, assistance_kg: null, added_weight_kg: Number(set.weight_kg) || null, variation: "", notes: "", created_at: "" }];
  });
}
