import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { CORE_MODULES, MENU_MODULES, parseModulesOff, readModulesOrder, withModule, withVisibleOrder } = load("src/lib/modules.ts");
const { dayProgress, homeTasks } = load("src/lib/home.ts");
const n = load("src/lib/notifications.ts");
const { buildWeeklyReview, goalIsOff } = load("src/lib/weekly-review.ts");
const { coreModulesFr, coreModulesEn, coreModulesAr } = load("src/lib/i18n/modules/core-modules.ts");

test("everything is on unless a known module was turned off", () => {
  for (const raw of [undefined, null, "humeur", {}, []]) assert.deepEqual(parseModulesOff(raw), []);
  assert.deepEqual(parseModulesOff(["sommeil", "sport", "humeur", "humeur", 3]), ["humeur", "sommeil"]);
});

test("turning one module on or off leaves the others alone", () => {
  assert.deepEqual(withModule([], "bilan", false), ["bilan"]);
  assert.deepEqual(withModule(["bilan"], "humeur", false), ["humeur", "bilan"]);
  assert.deepEqual(withModule(["humeur", "bilan"], "humeur", true), ["bilan"]);
  assert.deepEqual(withModule(["bilan"], "bilan", false), ["bilan"], "twice is the same as once");
});

test("the database accepts exactly the app's modules", () => {
  const sql = readFileSync("supabase/migrations/0048_friends.sql", "utf8");
  const names = (column) => sql.match(new RegExp(column + " <@ array\\[([^\\]]+)\\]"))[1].split(",").map((name) => name.trim().replaceAll("'", ""));
  assert.deepEqual(names("modules_off"), [...CORE_MODULES]);
  assert.deepEqual(names("modules_order"), [...MENU_MODULES]);
});

test("a stored order is always complete, without strangers or repeats", () => {
  for (const raw of [undefined, null, "notes", {}, []]) assert.deepEqual(readModulesOrder(raw), [...MENU_MODULES]);
  assert.deepEqual(readModulesOrder(["journal", "sport", "budget", "journal", 4]), ["journal", "budget", "nutrition", "humeur", "sommeil", "bilan", "objectifs", "amis", "notes"]);
});

test("moving the modules on screen leaves the hidden ones in their place", () => {
  const order = readModulesOrder([]);
  assert.deepEqual(withVisibleOrder(order, ["objectifs", "nutrition", "bilan"]), ["objectifs", "humeur", "sommeil", "nutrition", "bilan", "amis", "budget", "notes", "journal"]);
  assert.deepEqual(withVisibleOrder(order, ["profil/modules"]), order);
  assert.deepEqual([...withVisibleOrder(order, [...order].reverse())], [...order].reverse());
});

test("every module has its text in the three languages", () => {
  for (const dict of [coreModulesFr, coreModulesEn, coreModulesAr]) {
    for (const key of CORE_MODULES) assert.ok(dict[key].name && dict[key].desc, key);
    assert.deepEqual(Object.keys(dict.order), Object.keys(coreModulesFr.order));
    for (const key of ["enabled", "disabled", "disableConfirm"]) assert.ok(dict[key].includes("{name}"), key);
  }
});

test("the day can be complete without the modules turned off", () => {
  const day = { habitsDone: 2, habitsTotal: 2, moodLogged: false, waterMl: 0, waterGoal: 2000, kcal: 0, kcalGoal: 2200, protein: 0, proteinGoal: 100 };
  assert.equal(dayProgress(day).total, 6);
  assert.deepEqual(dayProgress({ ...day, off: ["humeur", "nutrition"] }), { done: 2, total: 2, pct: 100 });
  assert.equal(dayProgress({ ...day, off: ["sommeil", "bilan"] }).total, 6, "Sleep and Review are not in the day");
});

test("nothing is asked for a module turned off", () => {
  const input = { hour: 15, isoWeekday: 2, habits: [], moodLogged: false, waterMl: 0, waterGoal: 2000, meals: [], usualMeals: [], sportDone: 3, sportGoal: 3, journal: null };
  assert.deepEqual(homeTasks(input).map((a) => a.type), ["mood", "meal", "water"]);
  assert.deepEqual(homeTasks({ ...input, off: ["humeur"] }).map((a) => a.type), ["meal", "water"]);
  assert.deepEqual(homeTasks({ ...input, off: ["nutrition"] }).map((a) => a.type), ["mood"]);
});

test("their reminders stop, and take no place under the daily cap", () => {
  assert.deepEqual(n.kindsOfModules([]), []);
  assert.deepEqual(n.kindsOfModules(CORE_MODULES).sort(), ["mood", "review", "sleep", "water"]);
  const settings = n.parseSettings({});
  const others = [...n.BUDGET_KINDS, ...n.EVENING_KINDS];
  assert.ok(n.dueKinds(settings, "2026-12-22", "21:05", [], others).includes("mood"));
  assert.ok(!n.dueKinds(settings, "2026-12-22", "21:05", [], [...others, ...n.kindsOfModules(["humeur"])]).includes("mood"));
});

test("the review suggests no goal for a module turned off", () => {
  const input = { start: "2026-12-14", today: "2026-12-23", habits: [], habitLogs: [], workouts: [{ id: "a", workout_date: "2026-12-15", duration_minutes: 30, discipline: null }], runs: [], moods: [], meals: [], sleep: [], goals: { calories: null, protein: 100, sportWeekly: 3 } };
  const all = buildWeeklyReview(input).suggestions.map((g) => g.key);
  assert.ok(all.some((key) => goalIsOff(key, CORE_MODULES)));
  assert.deepEqual(buildWeeklyReview({ ...input, off: ["nutrition", "humeur", "sommeil"] }).suggestions.map((g) => g.key), ["sport"]);
});
