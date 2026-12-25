import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const progress = load("src/lib/sport-progress.ts");
// Wednesday 25 November 2026; its week starts on the 23rd.
const today = "2026-11-25";
const session = (date, value, extra = {}) => ({ date, name: "", value, seconds: 3600, sets: 10, hold: 0, groups: {}, ...extra });

test("one bar per week, the current one last, and the best week against the weakest finished one", () => {
  const sessions = [session("2026-11-23", 100), session("2026-11-17", 400), session("2026-11-19", 500), session("2026-11-10", 300), session("2026-11-03", 700)];
  const report = progress.periodReport(sessions, ["2026-11-19"], 4, today);
  assert.deepEqual(report.bars.map((bar) => [bar.from, bar.value, bar.current]), [["2026-11-02", 700, false], ["2026-11-09", 300, false], ["2026-11-16", 900, false], ["2026-11-23", 100, true]]);
  assert.equal(report.duel.best.from, "2026-11-16");
  assert.equal(report.duel.worst.from, "2026-11-09", "the current week, lower, is left out");
  assert.equal(report.total.value, 2000);
  assert.equal(report.total.records, 1);
  assert.equal(report.duel.best.records, 1);
  assert.equal(Math.round(report.average), 633, "the average leaves out the week in progress");
  assert.deepEqual(report.rank, { place: 4, of: 4 });
});

test("a week without a session is counted apart, never as the weakest", () => {
  const report = progress.periodReport([session("2026-11-03", 700), session("2026-11-17", 400)], [], 4, today);
  assert.equal(report.duel.worst.value, 400);
  assert.equal(report.emptyWeeks, 1);
  assert.equal(report.rank, null, "nothing done yet this week");
  // Weeks before the very first session are not empty weeks.
  assert.equal(progress.periodReport([session("2026-11-17", 400)], [], 13, today).emptyWeeks, 0);
});

test("a session logged without its sets does not make the weakest week", () => {
  const report = progress.periodReport([session("2026-11-03", 700), session("2026-11-10", 0), session("2026-11-17", 400)], [], 4, today);
  assert.equal(report.duel.worst.value, 400);
  assert.equal(report.emptyWeeks, 0);
});

test("no comparison between two weeks that are the same, or with a single one", () => {
  assert.equal(progress.periodReport([session("2026-11-10", 300), session("2026-11-17", 300)], [], 4, today).duel, null);
  assert.equal(progress.periodReport([session("2026-11-17", 300)], [], 4, today).duel, null);
  const empty = progress.periodReport([], [], 13, today);
  assert.deepEqual([empty.duel, empty.average, empty.change, empty.rank, empty.total.sessions], [null, null, null, null, 0]);
});

test("the period before stops at the same weekday, and must be covered", () => {
  // Four weeks before: from 5 October to Wednesday 28 October.
  const old = [session("2026-10-05", 500), session("2026-10-28", 500), session("2026-10-30", 9000)];
  const report = progress.periodReport([...old, session("2026-11-04", 1500)], [], 4, today);
  assert.equal(report.before.value, 1000, "Friday 30 October is not compared with a week that has not reached Friday");
  assert.equal(report.change, 50);
  const recent = progress.periodReport([session("2026-10-28", 500), session("2026-11-04", 1500)], [], 4, today);
  assert.equal(recent.change, null, "started at the end of the period before");
  assert.equal(recent.before, null);
});

test("the year is shown by month, and the month in progress is neither the best nor the weakest", () => {
  const report = progress.periodReport([session("2025-12-02", 50), session("2026-03-10", 800), session("2026-10-10", 200), session("2026-11-24", 5)], [], 52, today);
  assert.equal(report.bars.length, 12);
  assert.deepEqual([report.bars[0].from, report.bars[0].to, report.bars[11].from, report.bars[11].current], ["2025-12-01", "2025-12-31", "2026-11-01", true]);
  assert.equal(report.peaks.best.from, "2026-03-01");
  assert.equal(report.peaks.worst.from, "2025-12-01");
  assert.equal(report.duel.best.from, "2026-03-09", "the duel stays between weeks");
  assert.equal(report.total.value, 1055);
});

test("muscles the weakest week never worked", () => {
  const sessions = [session("2026-11-10", 300, { groups: { Dos: 8 } }), session("2026-11-17", 900, { groups: { Dos: 8, Épaules: 3 } }), session("2026-11-19", 500, { groups: { Jambes: 12 } })];
  const { duel } = progress.periodReport(sessions, [], 4, today);
  assert.deepEqual(progress.missingGroups(sessions, duel.best, duel.worst), ["Jambes", "Épaules"]);
  assert.deepEqual(progress.missingGroups([session("2026-11-10", 300), sessions[1]], duel.best, duel.worst), [], "no sets in the weakest week: nothing to say");
});

test("the longest streak of weeks at the goal", () => {
  const week = (monday, count) => Array.from({ length: count }, (_, i) => `2026-${monday.slice(0, 3)}${String(Number(monday.slice(3)) + i).padStart(2, "0")}`);
  const dates = [...week("09-07", 3), ...week("09-14", 3), ...week("09-21", 3), ...week("10-05", 2), ...week("11-16", 3), ...week("11-23", 1)];
  assert.deepEqual(progress.longestStreak(dates, 3, today), { weeks: 3, to: "2026-09-27", current: false });
  assert.deepEqual(progress.longestStreak(week("11-16", 1), 1, today), { weeks: 1, to: "2026-11-22", current: true }, "a week in progress never breaks a streak");
  assert.deepEqual(progress.longestStreak([...week("11-16", 1), ...week("11-23", 1)], 1, today), { weeks: 2, to: "2026-11-29", current: true });
  assert.equal(progress.longestStreak(week("11-16", 2), 3, today), null);
  assert.equal(progress.longestStreak([], 3, today), null);
});

test("the longest pause counts whole days off, up to today", () => {
  assert.deepEqual(progress.longestPause(["2026-10-01", "2026-10-13", "2026-11-20"], "2026-11-21"), { days: 37, from: "2026-10-14", current: false });
  assert.deepEqual(progress.longestPause(["2026-11-10", "2026-11-12"], today), { days: 12, from: "2026-11-13", current: true });
  assert.equal(progress.longestPause([today], today), null);
  assert.equal(progress.longestPause(["2026-11-24", today], today), null);
});

test("favourite weekday and best month", () => {
  assert.deepEqual(progress.favouriteWeekday(["2026-11-17", "2026-11-10", "2026-11-19"]), { day: 2, count: 2, total: 3 });
  assert.equal(progress.favouriteWeekday([]), null);
  assert.deepEqual(progress.bestMonth([session("2026-10-01", 5), session("2026-10-20", 6), session("2026-11-20", 9)]), { month: "2026-10", value: 11, sessions: 2 });
  assert.equal(progress.bestMonth([]), null);
});

test("an exercise rises or stalls; more repetitions at the same load is progress", () => {
  const points = (rows, every = 7) => rows.map(([value, score], i) => ({ date: `2026-10-${String(1 + i * every).padStart(2, "0")}`, value, score }));
  const rising = progress.exerciseTrend(points([[60, 70], [62.5, 72], [62.5, 72], [65, 75]]), "2026-10-02");
  assert.deepEqual([rising.first, rising.best, rising.gain, rising.stalled], [62.5, 65, 2.5, 0]);
  assert.equal(progress.exerciseTrend(points([[60, 70], [60, 70], [60, 70], [60, 70], [60, 70]]), "2026-01-01").stalled, 4);
  assert.equal(progress.exerciseTrend(points([[60, 70], [60, 70], [60, 70], [60, 70], [60, 70]], 3), "2026-01-01").stalled, 0, "five sessions in two weeks at the same load is normal");
  assert.equal(progress.exerciseTrend(points([[60, 70], [60, 72], [60, 74], [60, 76], [60, 78]]), "2026-01-01").stalled, 0);
  assert.equal(progress.exerciseTrend(points([[60, 70]]), "2026-12-01"), null);
});

test("what a record added, and the next round number", () => {
  const points = [60, 62.5, 60, 65].map((value, i) => ({ date: `2026-11-0${i + 1}`, value }));
  assert.equal(progress.recordGain(points, { value: 65 }), 2.5);
  assert.equal(progress.recordGain(points.slice(0, 1), { value: 60 }), null);
  assert.deepEqual([[12.5, "kg"], [95, "kg"], [100, "kg"], [14, "reps"], [15, "reps"], [40, "s"], [75, "s"], [14.2, "km"], [50, "km"]].map(([value, unit]) => progress.nextRound(value, unit)), [15, 100, 120, 15, 20, 45, 90, 15, null]);
});

test("the next target is the closest one among the exercises still trained", () => {
  const exercise = (name, value, date, count = 2) => ({ key: name, name, unit: "kg", record: { value, date }, points: Array.from({ length: count }, () => ({ date, value })) });
  const rows = [exercise("Squat", 95, "2026-11-20"), exercise("Couché", 72.5, "2026-11-20"), exercise("Ancien", 99, "2026-02-01"), exercise("Une fois", 99, "2026-11-20", 1)];
  const target = progress.closestTarget(rows, "2026-10-01");
  assert.deepEqual([target.exercise.name, target.target], ["Squat", 100]);
  assert.equal(progress.closestTarget([], "2026-10-01"), null);
});
