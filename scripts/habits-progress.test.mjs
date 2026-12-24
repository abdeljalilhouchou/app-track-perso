import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const H = load("src/lib/habits-v2.ts");
const P = load("src/lib/habits-progress.ts");

const TODAY = "2026-12-24"; // a Thursday
const habit = (over = {}) => ({ id: "h", name: "Lire", kind: "check", goal_value: null, scheduled_days: [1, 2, 3, 4, 5, 6, 7], created_at: "2026-10-01T08:00:00Z", joker_enabled: true, ...over });
const days = (from, to, keep = () => true, id = "h") => {
  const logs = [];
  for (let date = from; date <= to; date = H.addDays(date, 1)) if (keep(date)) logs.push({ habit_id: id, log_date: date, value: null, is_joker: false });
  return logs;
};

test("marks: one per day, one per month over the year, today last", () => {
  assert.deepEqual([P.periodLength(7, TODAY), P.periodLength(30, TODAY), P.periodLength(365, TODAY)], [7, 30, 358], "1 January to 24 December");
  assert.equal(P.periodLength(365, "2027-02-28"), 365, "1 March to 28 February");
  const week = P.periodSteps(7, TODAY);
  assert.deepEqual([week.length, week[0], week[6]], [7, { from: "2026-12-18", to: "2026-12-18" }, { from: TODAY, to: TODAY }]);
  const year = P.periodSteps(365, TODAY);
  assert.deepEqual([year.length, year[0], year[1], year[11]], [12, { from: "2026-01-01", to: "2026-01-31" }, { from: "2026-02-01", to: "2026-02-28" }, { from: "2026-12-01", to: TODAY }]);
  assert.deepEqual(P.periodSteps(365, "2027-01-01")[11], { from: "2027-01-01", to: "2027-01-01" }, "the month that starts today");
});

test("marks add up to the rate shown above them", () => {
  const habits = [habit(), habit({ id: "b", kind: "avoid" }), habit({ id: "c", scheduled_days: [1, 3, 5] })];
  const index = H.indexLogs([...days("2026-10-01", "2026-12-23", (d) => d.endsWith("1") === false), ...days("2026-12-05", "2026-12-06", undefined, "b"), ...days("2026-11-01", "2026-12-20", undefined, "c")]);
  for (const period of [7, 30, 365]) {
    const marks = P.progressMarks(habits, index, TODAY, period);
    const stats = H.periodStats(habits, index, TODAY, P.periodLength(period, TODAY));
    const sum = marks.reduce((total, mark) => [total[0] + mark.done, total[1] + mark.expected], [0, 0]);
    // Day by day, the habit still open today counts as due; the rate waits for the end of the day.
    assert.deepEqual(sum, [stats.done, stats.expected + (period === 365 ? 0 : 1)], `period ${period}`);
  }
  assert.deepEqual(P.progressMarks(habits, index, TODAY, 7)[6], { from: TODAY, to: TODAY, done: 1, expected: 2 });
});

test("nothing is counted before the habit, on days off, under a joker or before the fresh start", () => {
  const index = H.indexLogs([...days("2026-12-18", TODAY, (d) => d !== "2026-12-20"), { habit_id: "h", log_date: "2026-12-20", value: null, is_joker: true }]);
  const expected = (over) => P.progressMarks([habit(over)], index, TODAY, 7).map((mark) => mark.expected);
  assert.deepEqual(expected({}), [1, 1, 0, 1, 1, 1, 1]);
  assert.deepEqual(expected({ created_at: "2026-12-22T08:00:00Z" }), [0, 0, 0, 0, 1, 1, 1]);
  assert.deepEqual(expected({ counts_from: "2026-12-22" }), [0, 0, 0, 0, 1, 1, 1]);
  assert.deepEqual(expected({ scheduled_days: [1] }), [0, 0, 0, 1, 0, 0, 0]);
});

test("a habit's strip: its state each day, its rate each month", () => {
  const logs = H.indexLogs(days("2026-12-19", "2026-12-23", (d) => d !== "2026-12-21")).get("h");
  assert.deepEqual(P.habitStrip(habit(), logs, TODAY, 7).map((mark) => mark.state), ["missed", "done", "done", "missed", "done", "done", "pending"]);
  assert.deepEqual(P.habitStrip(habit({ counts_from: "2026-12-22" }), logs, TODAY, 7).map((mark) => mark.state), ["off", "off", "off", "off", "done", "done", "pending"]);
  const year = P.habitStrip(habit(), logs, TODAY, 365);
  assert.deepEqual([year[0].share, year[9].share, year[11].share], [null, 0, 4 / 23], "before the habit, October, December");
});

test("a day of the month: what was due, done first; a fresh start doesn't hide it", () => {
  const habits = [habit({ id: "a", counts_from: "2026-12-20" }), habit({ id: "b" }), habit({ id: "c", scheduled_days: [7] }), habit({ id: "d", scheduled_days: [1, 2, 3, 4, 5, 6, 7], target_per_week: 3 })];
  const index = H.indexLogs(days("2026-12-10", "2026-12-10", undefined, "b"));
  assert.deepEqual(P.habitsOfDay(habits, index, "2026-12-10", TODAY).map((row) => [row.habit.id, row.state]), [["b", "done"], ["a", "missed"]]);
  assert.deepEqual(P.habitsOfDay(habits, index, "2026-12-25", TODAY), [], "tomorrow stays closed");
  assert.deepEqual(P.habitsOfDay(habits, index, "2026-09-10", TODAY), [], "before the first habit");
});

test("habits a day are averaged over the days that count", () => {
  assert.equal(P.daysCounted([habit()], TODAY, 30), 30);
  assert.equal(P.daysCounted([habit({ created_at: "2026-12-20T08:00:00Z" })], TODAY, 30), 5);
  assert.equal(P.daysCounted([habit({ counts_from: "2026-12-23" }), habit({ created_at: "2026-12-22T08:00:00Z" })], TODAY, 30), 3);
});

test("advice: the weekday missed most, only when it is clear", () => {
  const friday = H.indexLogs(days("2026-10-01", "2026-12-23", (d) => H.isoWeekday(d) !== 5));
  assert.equal(P.weakestWeekday(habit(), friday, TODAY), 5);
  assert.equal(P.weakestWeekday(habit({ created_at: "2026-12-15T08:00:00Z" }), friday, TODAY), null, "too young");
  assert.equal(P.weakestWeekday(habit(), H.indexLogs([]), TODAY), null, "every day the same");
  assert.equal(P.weakestWeekday(habit({ target_per_week: 3 }), friday, TODAY), null, "judged by the week");
});

test("the next badge counts down from the streak running now, not from an old record", () => {
  const next = (habits, logs) => { const index = H.indexLogs(logs); return P.nextBadge(H.habitBadges(habits, index, TODAY), habits, index, TODAY); };
  // 20 days in October, then 9 in a row until yesterday.
  const broken = next([habit()], [...days("2026-10-01", "2026-10-20"), ...days("2026-12-15", "2026-12-23")]);
  assert.deepEqual([broken.id, broken.left, broken.streak], ["streak30", 21, { name: "Lire", value: 9 }]);
  assert.deepEqual(next([habit({ counts_from: "2026-12-22" })], [...days("2026-10-01", "2026-10-20"), ...days("2026-12-15", "2026-12-23")]), broken, "badges ignore a fresh start");
  const first = next([habit()], []);
  assert.deepEqual([first.id, first.left, first.streak], ["streak7", 7, null]);
  const checks = next([habit({ created_at: "2026-06-01T08:00:00Z" })], days("2026-06-01", "2026-12-20", (d) => Number(d.slice(8)) % 2 === 0).slice(0, 97));
  assert.deepEqual([checks.id, checks.left, checks.unit], ["checks100", 3, "checks"]);
});

test("every badge earned: nothing left to aim for", () => {
  const badges = H.habitBadges([habit()], H.indexLogs([]), TODAY).map((badge) => ({ ...badge, earned: true }));
  assert.equal(P.nextBadge(badges, [habit()], H.indexLogs([]), TODAY), null);
  assert.deepEqual(P.nextBadge(badges.map((badge) => ({ ...badge, earned: badge.id !== "perfectMonth" })), [habit()], H.indexLogs([]), TODAY), { id: "perfectMonth", unit: null, left: null, progress: 0, streak: null });
});
