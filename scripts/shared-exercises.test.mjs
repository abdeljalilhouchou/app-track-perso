import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { SHARED_KEYS, asCaliSets, asStrengthSets, caliDemonstration, caliKeyOf, isHeld, strengthNameOf } = load("src/lib/exercises/shared.ts");
const { DEFAULT_EXERCISES } = load("src/lib/strength.ts");
const { guides } = load("src/lib/exercises/guides.ts");
const { demonstrationFor } = load("src/lib/exercises/motion/catalog.ts");
const { shortSet } = load("src/lib/calisthenics/focus.ts");
const { buildSportOverview } = load("src/lib/sport-overview.ts");
const seed = ["0019_calisthenics", "0047_calisthenics_catalogue"].map((name) => readFileSync(`supabase/migrations/${name}.sql`, "utf8")).join("\n");
const pull = { id: "pull", exercise_key: "pull-up", user_id: null, category: "pull", measurement_type: "reps" }, plank = { id: "plank", exercise_key: "plank", user_id: null, category: "core", measurement_type: "hold" };
const cali = (exercise_id, values) => ({ workout_id: "c", exercise_id, exercise_position: 0, set_number: 1, reps: null, hold_seconds: null, assistance_kg: null, added_weight_kg: null, ...values });

test("every shared exercise exists on both sides, once, measured the same way and with its demonstration", () => {
  const names = new Set([...DEFAULT_EXERCISES.map((item) => item.name), guides.find((guide) => guide.id === "bodyweight-squat").names.fr]);
  for (const key of SHARED_KEYS) {
    const row = seed.split("\n").find((line) => line.includes(`'${key}', '`));
    assert.ok(row, key); assert.equal(row.includes("'hold'"), isHeld(key), key);
    assert.ok(names.has(strengthNameOf(key)), key); assert.equal(caliKeyOf(`  ${strengthNameOf(key).toUpperCase()} `), key);
    assert.ok(demonstrationFor(caliDemonstration(key)), key);
  }
  assert.equal(new Set(SHARED_KEYS.map(strengthNameOf)).size, SHARED_KEYS.length);
  assert.equal(strengthNameOf("calf-raise"), null, "on a machine or on the floor: not the same exercise");
  assert.equal(strengthNameOf("constructor"), null);
});

test("sets are read from one module in the other: added load, seconds, and never the helped repetitions", () => {
  const read = asStrengthSets([cali("pull", { reps: 6, added_weight_kg: 10 }), cali("pull", { reps: 12, assistance_kg: 20 }), cali("plank", { hold_seconds: 45 }), cali("mine", { reps: 9 }), cali(null, { reps: 9 }), cali("pull", {})], [pull, plank, { id: "mine", exercise_key: "pull-up", user_id: "me" }]);
  assert.deepEqual(read.map((set) => [set.exercise_name, set.muscle_group, set.reps, set.weight_kg]), [["Tractions", "Dos", 6, 10], ["Gainage (planche)", "Abdominaux", 45, 0]]);
  const back = asCaliSets([["tractions", 8, 0], ["Tractions", 5, 15], ["Gainage (planche)", 60, 0], ["Squat", 5, 100], ["Tractions", 0, 0]].map(([exercise_name, reps, weight_kg]) => ({ workout_id: "s", exercise_name, exercise_position: 0, set_number: 1, reps, weight_kg })), [pull, plank]);
  assert.deepEqual(back.map((set) => [set.exercise_id, set.reps, set.hold_seconds, set.added_weight_kg]), [["pull", 8, null, null], ["pull", 5, null, 15], ["plank", null, 60, null]]);
  assert.deepEqual(back.map(shortSet), ["8", "5 +15 kg", "60 s"]);
});

test("the page of an exercise shows one history: the latest session, the best set, and how many come from each module", async () => {
  const mine = { user_id: "me", created_at: "2026-11-01" }, rows = {
    exercises: [], calisthenics_exercises: [{ ...pull, primary_muscle: "back", level: "intermediate", name_fr: "Traction", name_en: "Pull-up", name_ar: "عقلة" }],
    workouts: [["s1", "2026-11-02", "strength"], ["c1", "2026-11-05", "calisthenics"], ["c2", "2026-11-08", "calisthenics"]].map(([id, workout_date, discipline]) => ({ ...mine, id, workout_date, discipline })),
    workout_sets: [{ ...mine, workout_id: "s1", exercise_name: "Tractions", muscle_group: "Dos", exercise_position: 0, set_number: 1, reps: 8, weight_kg: 10 }],
    calisthenics_sets: [["c1", { reps: 11 }], ["c2", { reps: 9, added_weight_kg: 5 }], ["c2", { reps: 20, assistance_kg: 30, set_number: 2 }]].map(([workout_id, values]) => ({ ...mine, ...cali("pull", values), workout_id })),
  };
  const from = (table) => { let found = rows[table]; const query = { select: () => query, order: () => query, or: () => query, ilike: () => query,
    eq: (key, value) => { found = found.filter((row) => row[key] === value); return query; }, in: (key, values) => { found = found.filter((row) => values.includes(row[key])); return query; },
    lte: (key, value) => { found = found.filter((row) => row[key] <= value); return query; }, range: async (a, b) => ({ data: found.slice(a, b + 1), error: null }) }; return query; };
  const data = sourceLoader({
    "@/lib/supabase/server": { createClient: async () => ({ from }) },
    "@/lib/supabase/read-context": { getCurrentUser: async () => ({ id: "me" }), getProfilePreferences: async () => ({ data: { language: "fr" }, error: null }) },
    "@/lib/calisthenics/config": { isCalisthenicsSchemaReady: () => true },
  })("src/lib/exercises/data.ts");
  for (const request of [{ name: "Tractions", discipline: "musculation" }, { exerciseId: "pull", discipline: "calisthenics" }]) {
    const { exercise, performance } = await data.loadExerciseDetail(request);
    assert.equal(exercise.key, "strength-tractions");
    assert.deepEqual([performance.latest.workoutId, performance.latest.discipline, performance.latest.sets.length], ["c2", "calisthenics", 2]);
    assert.deepEqual(performance.bestSet, { value: 11, held: false, date: "2026-11-05" }, "the helped set of 20 is not a record");
    assert.equal(performance.maxWeight.weight, 10); assert.deepEqual(performance.sessions, { strength: 1, calisthenics: 2 });
  }
});

test("the hub reads both histories: aim from the latest session, one best wherever it was done, figures unchanged", () => {
  const now = new Date(2026, 10, 21, 12), workout = (id, date, discipline) => ({ id, activity: id, duration_minutes: 40, muscle_groups: [], template_id: null, workout_date: date, discipline });
  const input = { workouts: [workout("s", "2026-11-17", "strength"), workout("c", "2026-11-19", "calisthenics")], setWorkoutIds: new Set(["s"]), runs: [], weeklyGoal: 3,
    sets: [{ workout_id: "s", exercise_name: "Tractions", muscle_group: "Dos", reps: 12, weight_kg: 5 }], caliSets: [cali("pull", { exercise_name: "Traction", reps: 8, added_weight_kg: 20 })],
    nextTemplate: { id: "t", name: "Dos", muscle_groups: ["Dos"] }, templateExercises: [{ template_id: "t", exercise_name: "Tractions", target_sets: 3, target_reps: 10, position: 0 }] };
  const together = buildSportOverview({ ...input, sharedExercises: [pull] }, now), apart = buildSportOverview(input, now);
  assert.equal(together.next.exercises[0].weightKg, 20); assert.equal(apart.next.exercises[0].weightKg, 6, "12 repetitions for 10 asked: one kilo more");
  assert.deepEqual(together.records.map((record) => [record.discipline, record.weightKg ?? record.value, record.date]), [["strength", 20, "2026-11-19"], ["calisthenics", 12, "2026-11-17"]]);
  assert.deepEqual(buildSportOverview({ ...input, caliSets: [], sharedExercises: [pull] }, now).records.map((record) => record.discipline), ["strength"], "nothing shown for a module that is not used");
  assert.equal(together.week.volume, apart.week.volume); assert.deepEqual(together.recovery, apart.recovery);
});
