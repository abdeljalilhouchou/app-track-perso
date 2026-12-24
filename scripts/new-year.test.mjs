import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const H = load("src/lib/habits-v2.ts");
const { freshStartItems, newYearToShow, parseCarryOn, parseFreshStart, planFreshStart, readFreshStart, windowSince, yearRecap } = load("src/lib/new-year.ts");
const { newYearFr, newYearEn, newYearAr } = load("src/lib/i18n/modules/new-year.ts");

const habit = (over = {}) => ({ id: "h", name: "Lire", kind: "check", goal_value: null, scheduled_days: [1, 2, 3, 4, 5, 6, 7], target_per_week: 7, created_at: "2026-11-01T08:00:00Z", joker_enabled: true, ...over });
const days = (from, to, keep = () => true, id = "h") => {
  const list = [];
  for (let d = from; d <= to; d = H.addDays(d, 1)) if (keep(d)) list.push({ habit_id: id, log_date: d, value: null, is_joker: false });
  return list;
};
const fresh = (h) => H.withCountsFrom([h], { from: "2027-01-01", kept: {} })[0];

test("the message shows from 1 to 15 January, once a year", () => {
  for (const day of ["2027-01-01", "2027-01-15"]) assert.equal(newYearToShow(day, null), 2027);
  for (const day of ["2026-12-31", "2027-01-16", "2027-02-01"]) assert.equal(newYearToShow(day, null), null);
  assert.equal(newYearToShow("2027-01-02", 2027), null, "already answered");
  assert.equal(newYearToShow("2028-01-01", 2027), 2028, "back the year after");
});

test("only a real date is a fresh start", () => {
  for (const raw of [undefined, null, "", "2027", 3]) assert.equal(parseFreshStart(raw), null);
  assert.equal(parseFreshStart("2027-01-01"), "2027-01-01");
});

test("carrying on: the streak crosses the year; fresh start: it counts from 1 January", () => {
  const logs = H.indexLogs(days("2026-11-01", "2027-01-03")).get("h");
  assert.equal(H.currentStreak(habit(), logs, "2027-01-03"), 64);
  assert.equal(H.currentStreak(fresh(habit()), logs, "2027-01-03"), 3);
  assert.equal(H.currentStreak(fresh(habit()), H.indexLogs(days("2026-11-01", "2026-12-31")).get("h"), "2027-01-01"), 0, "nothing done yet this year");
  assert.equal(H.currentStreak(fresh(habit({ kind: "avoid" })), undefined, "2027-01-03"), 3);
  assert.equal(H.currentStreak(fresh(habit({ created_at: "2027-02-01T08:00:00Z" })), H.indexLogs(days("2027-02-01", "2027-02-04")).get("h"), "2027-02-04"), 4, "a later habit is unaffected");
});

test("fresh start on a weekly habit: December's days do not fill January's week", () => {
  const weekly = habit({ target_per_week: 3 });
  const logs = H.indexLogs(days("2026-11-02", "2027-01-10", (d) => [1, 2, 3].includes(H.isoWeekday(d)))).get("h");
  assert.equal(H.currentStreak(weekly, logs, "2027-01-02"), 9);
  assert.equal(H.currentStreak(fresh(weekly), logs, "2027-01-02"), 0);
  assert.equal(H.currentStreak(fresh(weekly), logs, "2027-01-10"), 1, "the first full week counts");
});

test("fresh start: percentages count from 1 January, the record, calendar and badges stay", () => {
  // Every day until 20 December, nothing until New Year, then every day.
  const logs = [...days("2026-11-01", "2026-12-20"), ...days("2027-01-01", "2027-01-05")];
  const index = H.indexLogs(logs);
  const before = H.periodStats([habit()], index, "2027-01-05", 30);
  const after = H.periodStats([fresh(habit())], index, "2027-01-05", 30);
  assert.ok(before.rate < 100);
  assert.deepEqual([after.rate, after.done, after.expected, after.perfectDays, after.delta], [100, 5, 5, 5, null]);
  assert.equal(H.longestStreak(fresh(habit()), index.get("h"), "2027-01-05"), 50);
  assert.deepEqual(H.monthShares([fresh(habit())], index, "2027-01-05", "2026-12"), H.monthShares([habit()], index, "2027-01-05", "2026-12"));
  assert.deepEqual(H.habitBadges([fresh(habit())], index, "2027-01-05"), H.habitBadges([habit()], index, "2027-01-05"));
});

test("the calendar opens on any month", () => {
  const month = H.monthShares([habit()], H.indexLogs(days("2026-11-01", "2027-01-05")), "2027-01-05", "2026-12");
  assert.deepEqual([month.first, month.days.length, month.offset], ["2026-12-01", 31, 1]);
  assert.ok(month.days.every((day) => day.share === 1));
});

test("a perfect week and month stay earned years later", () => {
  const index = H.indexLogs(days("2026-11-01", "2027-01-05"));
  const earned = H.habitBadges([habit()], index, "2029-06-10").filter((badge) => badge.earned).map((badge) => badge.id);
  assert.ok(earned.includes("perfectWeek") && earned.includes("perfectMonth"));
  assert.ok(!H.habitBadges([habit()], H.indexLogs([]), "2029-06-10").some((badge) => badge.earned), "and are never given for nothing");
});

test("last year in two figures", () => {
  const logs = [...days("2026-11-01", "2026-11-10"), ...days("2026-12-25", "2027-01-08")];
  const recap = (over) => yearRecap({ habits: [], logs: [], meals: [], moods: [], year: 2026, ...over });
  const none = { year: 2026, checks: 0, bestStreak: 0, mealDays: 0, moodAverage: null };
  assert.deepEqual(recap({ habits: [habit()], logs }), { ...none, checks: 17, bestStreak: 10 }, "January is not last year");
  assert.equal(recap({ habits: [habit({ created_at: "2027-01-01T08:00:00Z" })] }), null, "nothing to say to a new account");
  assert.deepEqual(recap({ habits: [habit({ kind: "avoid", paused_at: "2026-11-11T08:00:00Z" })] }), { ...none, bestStreak: 10 }, "a paused habit stops there");
  const meals = ["2026-12-30", "2026-12-30", "2026-12-31", "2027-01-01"].map((entry_date) => ({ entry_date }));
  const moods = [["2026-12-30", 4], ["2026-12-31", 5], ["2027-01-01", 1]].map(([entry_date, mood_score]) => ({ entry_date, mood_score }));
  assert.deepEqual(recap({ meals, moods }), { ...none, mealDays: 2, moodAverage: 4.5 }, "meals and mood are enough, days counted once");
});

test("fresh start on meals and mood: the window starts on 1 January, then is whole again", () => {
  assert.deepEqual([windowSince("2027-01-01", 30, "2027-01-01"), windowSince("2027-01-05", 7, "2027-01-01"), windowSince("2027-03-01", 30, "2027-01-01"), windowSince("2027-01-05", 30, null)], [1, 5, 30, 30]);
  const { comparePeriods } = load("src/lib/mood-tags.ts");
  const { reviewPeriod } = load("src/lib/nutrition-week.ts");
  const since = (rows) => rows.filter((row) => row.entry_date >= "2027-01-01");
  const moods = [["2026-12-20", 1], ["2026-12-30", 1], ["2027-01-01", 5], ["2027-01-02", 4]].map(([entry_date, mood_score]) => ({ entry_date, mood_score, energy_level: 3, notes: null }));
  assert.deepEqual(comparePeriods(since(moods), "2027-01-02", 30), { current: { mood: 4.5, energy: 3, days: 2 }, previous: { mood: null, energy: null, days: 0 } });
  const meals = [["2026-12-31", 4000], ["2027-01-01", 2000], ["2027-01-02", 1800]].map(([entry_date, calories]) => ({ entry_date, calories, protein: 100, carbs: 0, fat: 0, meal_type: "diner", food_name: "Riz", icon: "🍚" }));
  const review = reviewPeriod(since(meals), "2027-01-02", windowSince("2027-01-02", 7, "2027-01-01"), { calories: 2000, protein: null, carbs: null, fat: null });
  assert.deepEqual([review.days, review.loggedDays, review.averages.calories, review.previousAverages.calories], [2, 2, 1900, null]);
});

const START = "2027-01-01";
const inMessage = (carriesOn, current) => (carriesOn ? current : START);

test("habit by habit: one streak crosses the year, the others count from 1 January", () => {
  const keys = ["smoke", "read", "archived", "nutrition", "humeur"];
  const plan = planFreshStart({ from: null, kept: {} }, keys, { smoke: true, read: false, nutrition: false, humeur: true }, inMessage);
  assert.deepEqual(plan, { from: START, kept: { smoke: null, archived: null, humeur: null } }, "what was not asked about does not change");
  const habits = H.withCountsFrom([habit({ id: "smoke", name: "Sans tabac", kind: "avoid" }), habit({ id: "read" })], plan);
  const index = H.indexLogs(days("2026-11-01", "2027-01-03", () => true, "read"));
  assert.deepEqual(habits.map((h) => H.currentStreak(h, index.get(h.id), "2027-01-03")), [64, 3]);
  assert.deepEqual(H.countedSince(habits), { names: ["Lire"] });
  assert.equal(H.periodStats(habits, index, "2027-01-03", 30).perfectDays, 3, "a day is perfect with every habit, not only the one that carries on");
  assert.deepEqual([H.freshStartFor(plan, "nutrition"), H.freshStartFor(plan, "humeur"), H.freshStartFor(plan, "created later")], [START, null, START]);
  assert.deepEqual(H.countedSince(H.withCountsFrom([habit(), habit({ id: "new", created_at: "2027-01-05T08:00:00Z" })], { from: START, kept: { new: null } })), { date: START }, "a habit created since does not make it partial");
  assert.equal(H.countedSince(H.withCountsFrom([habit()], null)), null);
});

test("habit by habit: everything one way is the same as the two big buttons", () => {
  const none = { from: null, kept: {} };
  assert.deepEqual(planFreshStart(none, ["a", "b"], { a: false, b: false }, inMessage), { from: START, kept: {} });
  assert.deepEqual(planFreshStart(none, ["a", "b"], { a: true, b: true }, inMessage), none);
});

test("habit by habit a year later: carrying on keeps last year's fresh start, not the whole history", () => {
  const last = { from: "2027-01-01", kept: { a: null } };
  const plan = planFreshStart(last, ["a", "b", "c"], { a: true, b: true, c: false }, (on, current) => (on ? current : "2028-01-01"));
  assert.deepEqual(plan, { from: "2028-01-01", kept: { a: null, b: "2027-01-01" } });
  // In the settings, carrying on means the whole history again.
  assert.deepEqual(planFreshStart(plan, ["a", "b", "c"], { a: false, b: true, c: false }, (on, current) => (on ? null : current ?? "2028-01-01")), { from: "2028-01-01", kept: { b: null } });
});

test("the stored exceptions and the choices sent are checked", () => {
  assert.deepEqual(readFreshStart({ fresh_start_on: START, fresh_start_kept: { a: null, b: "2026-01-01", c: 3 } }), { from: START, kept: { a: null, b: "2026-01-01", c: null } });
  for (const row of [null, undefined, {}, { fresh_start_on: null, fresh_start_kept: [] }]) assert.deepEqual(readFreshStart(row), { from: null, kept: {} });
  assert.deepEqual(readFreshStart({ fresh_start_on: START }), { from: START, kept: {} }, "before migration 0042");
  for (const raw of [null, "x", [], {}, { a: "yes" }, Object.fromEntries(Array.from({ length: 501 }, (_, i) => [i, true]))]) assert.equal(parseCarryOn(raw), null);
  assert.deepEqual(parseCarryOn({ a: true, b: false }), { a: true, b: false });
});

test("the list: active habits from before the year in their order, then the modules that are on", () => {
  const row = (over) => habit({ icon: "📚", archived: false, position: 0, ...over });
  const habits = [row({ id: "b", position: 2 }), row({ id: "a", position: 1, target_per_week: 3 }), row({ id: "off", archived: true }), row({ id: "new", created_at: "2027-01-01T08:00:00Z" })];
  const items = freshStartItems({ habits, fresh: { from: START, kept: { a: null } }, start: START, off: ["humeur"], streaks: { logs: days("2026-11-01", "2027-01-02", () => true, "b"), today: "2027-01-02" } });
  assert.deepEqual(items.map((item) => [item.key, item.since, item.streak, item.weekly]), [["a", null, 0, true], ["b", START, 2, false], ["nutrition", START, undefined, undefined]]);
});

test("the three languages hold the same texts and placeholders", () => {
  const flat = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${at}${k}`, (v.match(/\{\w+\}/g) ?? []).sort().join()]] : flat(v, `${at}${k}.`)));
  assert.deepEqual(flat(newYearEn), flat(newYearFr));
  assert.deepEqual(flat(newYearAr), flat(newYearFr));
});
