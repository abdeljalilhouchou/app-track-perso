import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { baseCatalog } = load("src/lib/exercises/catalog.ts");
const { twinOf, mergeTargets, nameLikeness } = load("src/lib/exercises/twins.ts");
const library = baseCatalog("fr"), twin = (name) => twinOf(name, library)?.storedName ?? null;

test("an exercise created by hand is recognised whatever the accents, the plural, the order or a typing slip", () => {
  for (const name of ["elevation lateral poulie", "Élévation latérale à la poulie", "ELEVATIONS LATERALES POULIE", "poulie élévations latérales", "élévasions latérales poulie", "Cable lateral raise"]) assert.equal(twin(name), "Élévations latérales poulie", name);
  assert.equal(twin("developpe couche avec barre"), "Développé couché barre");
  for (const name of ["Développé couché", "Curl", "Mon exercice", "", "   ", "Élévations", "QA tirage élastique"]) assert.equal(twin(name), null, name);
});

test("two exercises of the app are never taken for one another", () => {
  for (const language of ["fr", "en", "ar"]) for (const item of baseCatalog(language)) assert.equal(twinOf(item.name, baseCatalog(language))?.key, item.key, `${language}: ${item.name}`);
  for (const [i, a] of library.entries()) for (const b of library.slice(i + 1)) assert.ok(nameLikeness(a.storedName, b.storedName) < 1, `${a.storedName} / ${b.storedName}`);
});

test("the exercises to merge into: close names first, then any search", () => {
  const names = (...args) => mergeTargets(...args).map((item) => item.storedName);
  assert.equal(names("elevation lateral poulie", "Épaules", library, "")[0], "Élévations latérales poulie");
  assert.ok(names("Développé couché", "Pectoraux", library, "").includes("Développé couché barre"));
  assert.deepEqual(names("Zzz", "Dos", library, ""), []); assert.ok(names("Zzz", "Dos", library, "tirage").length === 5);
  assert.ok(names("Zzz", "Dos", library, "bulgarian").length > 0, "searched in every language");
});

const uid = "11111111-1111-4111-8111-111111111111", A = "22222222-2222-4222-8222-222222222222", B = "33333333-3333-4333-8333-333333333333";
/** The merge action against a small database in memory. */
function database(exercises, { broken = null } = {}) {
  const mine = { user_id: uid }, tables = {
    exercises: exercises.map((row) => ({ ...mine, ...row })),
    workout_sets: ["elevation lateral poulie", "elevation lateral poulie", "Squat", "Élévations latérales poulie"].map((exercise_name, id) => ({ ...mine, id, exercise_name, muscle_group: "Bras", weight_kg: 5 + id })).concat({ id: 9, user_id: "someone-else", exercise_name: "elevation lateral poulie", muscle_group: "Bras", weight_kg: 1 }),
    workout_template_exercises: [{ ...mine, id: 1, exercise_name: "elevation lateral poulie", muscle_group: "Bras" }],
  };
  const from = (table) => {
    let verb = "select", values = null; const filters = [];
    const answer = () => { if (broken === `${verb} ${table}`) return { data: null, error: { message: "broken" } }; const rows = tables[table].filter((row) => filters.every((f) => f(row))); if (verb === "update") rows.forEach((row) => Object.assign(row, values)); if (verb === "delete") tables[table] = tables[table].filter((row) => !rows.includes(row)); return { data: rows, error: null }; };
    const query = { select: () => query, order: () => query, update: (v) => { verb = "update"; values = v; return query; }, delete: () => { verb = "delete"; return query; }, eq: (key, value) => { filters.push((row) => row[key] === value); return query; }, range: async (a, b) => { const { data, error } = answer(); return { data: data?.slice(a, b + 1) ?? null, error }; }, then: (done, fail) => Promise.resolve(answer()).then(done, fail) };
    return query;
  };
  const { mergeExercises } = sourceLoader({ "next/cache": { revalidatePath() {} }, "@/lib/supabase/server": { createClient: async () => ({ from, auth: { getUser: async () => ({ data: { user: { id: uid } } }) } }) }, "@/lib/sport-habit-sync": { checkSportHabits: async () => [], syncNotice: () => undefined } })("src/lib/actions/strength.ts");
  return { tables, mergeExercises };
}
const own = { id: A, name: "elevation lateral poulie", muscle_group: "Dos" }, KEY = "strength-elevations-laterales-poulie";

test("merging into an exercise of the app never used so far: the history follows and nothing is lost", async () => {
  const { tables, mergeExercises } = database([own]);
  assert.deepEqual(await mergeExercises(A, KEY), { error: null });
  assert.deepEqual(tables.exercises.map(({ id, name, muscle_group }) => [id, name, muscle_group]), [[A, "Élévations latérales poulie", "Épaules"]]);
  const sets = tables.workout_sets.filter((row) => row.exercise_name === "Élévations latérales poulie");
  assert.deepEqual(sets.map((row) => row.weight_kg), [5, 6, 8]); assert.equal(tables.workout_sets.length, 5);
  assert.equal(tables.workout_template_exercises[0].exercise_name, "Élévations latérales poulie"); assert.equal(tables.workout_template_exercises[0].muscle_group, "Épaules");
  assert.equal(tables.workout_sets.at(-1).exercise_name, "elevation lateral poulie", "another person's sets are untouched");
});

test("merging into one already in the list, of the app or of the person: only the duplicate leaves", async () => {
  for (const target of [KEY, B]) {
    const { tables, mergeExercises } = database([own, { id: B, name: "Élévations latérales poulie", muscle_group: "Épaules" }]);
    assert.deepEqual(await mergeExercises(A, target), { error: null });
    assert.deepEqual(tables.exercises.map((row) => row.id), [B]);
    assert.equal(tables.workout_sets.filter((row) => row.user_id === uid && row.exercise_name === "Élévations latérales poulie").length, 3);
  }
});

test("a merge that cannot be done changes nothing in the list", async () => {
  for (const target of [A, B, "strength-inconnu", "bodyweight-squat", ""]) { const { tables, mergeExercises } = database([own]); assert.ok((await mergeExercises(A, target)).error, target); assert.deepEqual(tables.exercises.map((row) => row.name), [own.name]); assert.equal(tables.workout_sets[0].exercise_name, own.name); }
  const { tables, mergeExercises } = database([own], { broken: "update workout_sets" });
  assert.ok((await mergeExercises(A, KEY)).error); assert.deepEqual(tables.exercises.map((row) => row.name), [own.name], "the duplicate stays while its history could not follow");
});
