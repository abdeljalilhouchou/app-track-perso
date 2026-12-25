import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { dayProgress, homeTasks, momentOf, mealOf, usualMeals } = load("src/lib/home.ts");

test("the day counts habits, mood, water and the goals that are set", () => {
  const base = { habitsDone: 3, habitsTotal: 6, moodLogged: false, waterMl: 1200, waterGoal: 2000, kcal: 1118, kcalGoal: 2200, protein: 77, proteinGoal: 100 };
  assert.deepEqual(dayProgress(base), { done: 3, total: 10, pct: 30 });
  assert.deepEqual(dayProgress({ ...base, kcalGoal: null, proteinGoal: null }), { done: 3, total: 8, pct: 38 });
  assert.deepEqual(dayProgress({ ...base, moodLogged: true, waterMl: 2000, kcal: 1980, protein: 100, habitsDone: 6 }), { done: 10, total: 10, pct: 100 });
});

test("moments follow the hour", () => {
  assert.equal(momentOf(8), "morning");
  assert.equal(momentOf(14), "afternoon");
  assert.equal(momentOf(21), "evening");
});

const habit = (id, moment, streak = 0, kind = "check") => ({ id, name: id, icon: "x", color: "#000", kind, moment, streak });
const base = { hour: 20, isoWeekday: 3, habits: [], moodLogged: true, waterMl: 2000, waterGoal: 2000, meals: ["dejeuner", "diner"], usualMeals: ["dejeuner", "diner"], sportDone: 2, sportGoal: 3, journal: null };
const keys = (tasks) => tasks.map((task) => (task.type === "habit" ? task.habit.id : task.type));

test("habits of the current moment come first, habits to avoid never", () => {
  const tasks = homeTasks({ ...base, habits: [habit("m", "morning"), habit("p", "afternoon"), habit("e", "evening"), habit("a", "any", 5), habit("x", "evening", 0, "avoid")] });
  assert.deepEqual(keys(tasks), ["e", "a", "p", "m"], "then anytime, then the closest moment gone by");
  assert.ok(tasks.every((task) => task.now));
  assert.deepEqual(tasks.map((task) => task.late), [false, false, true, true]);
});

test("a later moment waits, in the order of the day", () => {
  const tasks = homeTasks({ ...base, hour: 9, meals: ["petit-dejeuner"], habits: [habit("e", "evening", 9), habit("p", "afternoon"), habit("m", "morning")] });
  assert.deepEqual(tasks.map((task) => [task.habit.id, task.now]), [["m", true], ["p", false], ["e", false]]);
});

test("a habit ticked by the water or the mood is not asked twice", () => {
  const habits = [{ ...habit("w", "any"), auto: "water" }, { ...habit("f", "any"), auto: "mood" }, { ...habit("r", "any"), auto: "sport" }];
  assert.deepEqual(keys(homeTasks({ ...base, habits, moodLogged: false, waterMl: 0 })), ["r", "mood", "water"]);
  assert.deepEqual(keys(homeTasks({ ...base, habits })), ["w", "f", "r"]);
  assert.deepEqual(keys(homeTasks({ ...base, habits, moodLogged: false, waterMl: 0, off: ["nutrition", "humeur"] })), ["w", "f", "r"], "alone when their module is off");
});

test("the meal of the hour for who logs it, otherwise only an empty day past lunch", () => {
  assert.deepEqual([8, 13, 17, 19].map(mealOf), ["petit-dejeuner", "dejeuner", "dejeuner", "diner"]);
  const meal = (input) => homeTasks({ ...base, ...input }).find((task) => task.type === "meal")?.meal;
  assert.equal(meal({ hour: 8, meals: [] }), undefined, "never logs breakfast");
  assert.equal(meal({ hour: 8, meals: [], usualMeals: ["petit-dejeuner"] }), "petit-dejeuner");
  assert.equal(meal({ hour: 12, meals: ["petit-dejeuner"] }), "dejeuner");
  assert.equal(meal({ hour: 14, meals: ["dejeuner"] }), undefined);
  assert.equal(meal({ hour: 11, meals: [], usualMeals: [] }), undefined);
  assert.equal(meal({ hour: 14, meals: [], usualMeals: [] }), "dejeuner");
  assert.equal(meal({ hour: 2, meals: [], usualMeals: ["petit-dejeuner"] }), undefined, "not in the middle of the night");
});

test("water until the goal, and sport only when the week gets tight", () => {
  assert.deepEqual(homeTasks({ ...base, waterMl: 500 }).map((task) => [task.type, task.missingMl]), [["water", 1500]]);
  assert.deepEqual(keys(homeTasks({ ...base, isoWeekday: 6, sportDone: 1 })), ["sport"], "2 sessions left, 2 days left");
  assert.deepEqual(homeTasks({ ...base, isoWeekday: 2, sportDone: 1 }), [], "plenty of days left");
  assert.deepEqual(homeTasks({ ...base, isoWeekday: 6, sportDone: 1, hour: 22 }), [], "too late tonight");
});

test("the journal: yesterday's intention first in the morning, a line in the day, the day to close last", () => {
  const input = { ...base, moodLogged: false, meals: ["petit-dejeuner", "dejeuner", "diner"], journal: { intention: "Appeler" }, habits: [habit("a", "any"), habit("e", "evening")] };
  const morning = homeTasks({ ...input, hour: 9 });
  assert.deepEqual(keys(morning), ["intention", "a", "mood", "e", "journal"]);
  assert.deepEqual([morning.at(-1).now, morning.at(-1).closing], [false, false]);
  const evening = homeTasks({ ...input, hour: 18 });
  assert.deepEqual(keys(evening), ["e", "a", "mood", "journal"]);
  assert.deepEqual([evening.at(-1).now, evening.at(-1).closing], [true, true]);
  assert.ok(!keys(homeTasks({ ...input, hour: 18, journal: null })).includes("journal"), "closed, or off");
});

test("usual meals: the same plate counts once, the most frequent first, never today's", () => {
  const row = (entry_date, meal_type, food_name, calories) => ({ entry_date, meal_type, food_name, calories });
  const rows = [
    row("2026-12-20", "dejeuner", "Riz", 300), row("2026-12-20", "dejeuner", "Poulet", 300.4),
    row("2026-12-22", "dejeuner", "Poulet", 350), row("2026-12-22", "dejeuner", "Riz", 320),
    row("2026-12-23", "dejeuner", "Pizza", 900), row("2026-12-24", "dejeuner", "Soupe", 200),
    row("2026-12-21", "diner", "Soupe", 180), row("2026-12-21", "collation", "Pomme", 80), row("2026-12-25", "diner", "Tajine", 600),
  ];
  assert.deepEqual(usualMeals(rows, "2026-12-25"), [
    { date: "2026-12-22", meal: "dejeuner", name: "Poulet, Riz", kcal: 670 },
    { date: "2026-12-24", meal: "dejeuner", name: "Soupe", kcal: 200 },
    { date: "2026-12-21", meal: "diner", name: "Soupe", kcal: 180 },
  ]);
  assert.deepEqual(usualMeals([], "2026-12-25"), []);
});
