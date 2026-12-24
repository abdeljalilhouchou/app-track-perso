import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const H = load("src/lib/habits-v2.ts");
const D = load("src/lib/habit-detail.ts");
const { habitsFr, habitsEn, habitsAr } = load("src/lib/i18n/modules/habits.ts");

const TODAY = "2026-12-24"; // a Thursday
const habit = (over = {}) => ({ id: "h", name: "Apprendre", kind: "check", goal_value: null, scheduled_days: [1, 2, 3, 4, 5, 6, 7], target_per_week: 7, created_at: "2026-11-30T08:00:00Z", joker_enabled: true, ...over });
const logs = (dates, extra = {}) => new Map(dates.map((date) => [date, { habit_id: "h", log_date: date, value: null, is_joker: false, ...extra }]));
const dec = (...days) => days.map((day) => `2026-12-${String(day).padStart(2, "0")}`);
const range = (from, to) => { const list = []; for (let d = from; d <= to; d = H.addDays(d, 1)) list.push(d); return list; };
// The approved mockup: 15 days, a streak of 3 that equals the record.
const mockup = ["2026-11-30", ...dec(1, 2, 4, 5, 7, 10, 12, 13, 15, 16, 18, 21, 22, 23)];

test("the mockup's habit: one more day today beats the record", () => {
  const before = D.habitSummary(habit(), logs(mockup), TODAY);
  assert.deepEqual([before.streak, before.best, before.total, before.done, before.expected, before.rate], [3, 3, 15, 15, 24, 63], "today is still open: neither done nor missed");
  assert.deepEqual(before.news, { key: "beatToday", record: 3 });
  const after = D.habitSummary(habit(), logs([...mockup, TODAY]), TODAY);
  assert.deepEqual([after.streak, after.best, after.total, after.rate], [4, 4, 16, 64]);
  assert.deepEqual(after.news, { key: "newRecord", record: 3 });
});

test("what is said about the streak", () => {
  const news = (h, l) => D.habitSummary(h, l, TODAY).news;
  assert.deepEqual(news(habit(), logs([])), { key: "first" });
  assert.deepEqual(news(habit(), logs(dec(1, 2, 3))), { key: "restart" });
  assert.deepEqual(news(habit(), logs(dec(1, 2, 3, 4, 5, 23))), { key: "behind", record: 5, left: 5 });
  assert.deepEqual(news(habit(), logs(dec(1, 2, 23, 24))), { key: "behind", record: 2, left: 1 }, "equal to the record, today done");
  assert.deepEqual(news(habit(), logs(dec(1, 20, 21, 22, 23))), { key: "keepLongest" });
  assert.deepEqual(news(habit(), logs(dec(1, 21, 22, 23, 24))), { key: "longest" });
  assert.deepEqual(news(habit(), logs([TODAY])), { key: "longest" }, "the first run ever is not a broken record");
});

test("a habit to avoid counts its days without, and a slip starts again", () => {
  const smoke = habit({ kind: "avoid", created_at: "2026-11-01T08:00:00Z" });
  const row = D.habitSummary(smoke, logs(dec(10)), TODAY);
  assert.deepEqual([row.streak, row.best, row.total, row.expected], [14, 39, 53, 54]);
  assert.deepEqual(row.news, { key: "behind", record: 39, left: 26 });
  assert.deepEqual(D.habitSummary(smoke, logs(dec(10, 24)), TODAY).news, { key: "restart" });
});

test("after a fresh start the streak restarts, the record and the total stay", () => {
  const fresh = habit({ counts_from: "2026-12-22" });
  const row = D.habitSummary(fresh, logs(range("2026-12-01", "2026-12-24")), TODAY);
  assert.deepEqual([row.streak, row.best, row.total, row.done, row.expected], [3, 24, 24, 3, 3]);
  assert.deepEqual(row.news, { key: "behind", record: 24, left: 22 });
});

test("three times a week: streak and record in weeks, the open week does not break them", () => {
  const run = habit({ target_per_week: 3 });
  const weeks = logs([...dec(1, 3, 5), ...dec(7, 9, 11), ...dec(21)]);
  assert.deepEqual(D.runs(run, weeks, TODAY), [2, 0]);
  assert.deepEqual(D.runs(run, logs([...dec(7, 9, 11), ...dec(14, 15, 16), ...dec(21)]), TODAY), [2]);
  const reached = D.habitSummary(run, logs([...dec(14, 15, 16), ...dec(21, 22, 23)]), TODAY);
  assert.deepEqual([reached.streak, reached.best], [2, 2]);
});

test("unplanned days, jokers and unfinished counters", () => {
  const weekdays = habit({ scheduled_days: [1, 2, 3, 4, 5], target_per_week: 5 });
  assert.deepEqual(D.runs(weekdays, logs(dec(17, 18, 21, 22, 23)), TODAY), [5], "the weekend is skipped");
  const joker = new Map([...logs(dec(20, 21, 23)), ...logs(dec(22), { is_joker: true })]);
  assert.equal(D.habitSummary(habit(), joker, TODAY).streak, 4);
  const water = habit({ kind: "count", goal_value: 8 });
  const drinks = new Map([...logs(dec(22), { value: 8 }), ...logs(dec(23), { value: 3 })]);
  assert.deepEqual(D.lastDays(water, drinks, TODAY).slice(-4).map((day) => day.state), ["missed", "done", "partial", "pending"]);
});

test("the dial: 30 days, nothing before the habit existed", () => {
  const days = D.lastDays(habit(), logs(mockup), TODAY);
  assert.deepEqual([days.length, days[0].date, days.at(-1).date], [30, "2026-11-25", TODAY]);
  assert.equal(days.filter((day) => day.state === null).length, 5);
  assert.equal(days.filter((day) => day.state === "done").length, 15);
});

test("badges: the bar follows the streak, a badge won stays won", () => {
  assert.deepEqual(D.badgeTrack(3, 3), { progress: 3 / 7 / 3, next: 7, left: 4 });
  assert.deepEqual(D.badgeTrack(7, 7), { progress: 1 / 3, next: 30, left: 23 });
  assert.deepEqual(D.badgeTrack(14, 39), { progress: (1 + 7 / 23) / 3, next: 100, left: 86 });
  assert.deepEqual(D.badgeTrack(0, 0).progress, 0);
  assert.deepEqual(D.badgeTrack(120, 120), { progress: 1, next: null, left: 0 });
});

test("the month joins days kept in a row, within a row of the calendar", () => {
  const month = D.habitMonth(habit(), logs(range("2026-12-04", "2026-12-08")), TODAY, "2026-12");
  const day = (n) => month.days[n - 1];
  assert.deepEqual([month.offset, month.days.length, month.done, month.expected], [1, 31, 5, 23]);
  assert.deepEqual([4, 5, 6, 7, 8].map((n) => [day(n).joinsBefore, day(n).joinsAfter]), [[false, true], [true, true], [true, false], [false, true], [true, false]], "Sunday the 6th and Monday the 7th are on two rows");
  assert.deepEqual([day(3).state, day(24).state, day(25).state], ["missed", "pending", null]);
  assert.equal(D.habitMonth(habit(), logs([]), TODAY, "2026-11").days[28].state, null, "before the habit existed");
});

test("which days can be opened", () => {
  const weekdays = habit({ scheduled_days: [1, 2, 3, 4, 5], target_per_week: 5 });
  const open = (h, date, l = logs([])) => D.canOpenDay(h, l, date, TODAY);
  assert.deepEqual([open(habit(), "2026-12-25"), open(habit(), TODAY), open(habit(), "2026-11-10"), open(weekdays, "2026-12-20"), open(weekdays, "2026-12-20", logs(dec(20)))], [false, true, true, false, true]);
  assert.equal(open(habit({ kind: "avoid" }), "2026-11-10"), false, "a slip cannot come before the habit");
});

test("the strong days of the week", () => {
  const week = D.weekdayProfile(habit(), logs(mockup), TODAY);
  assert.deepEqual(week.rows.map((row) => row.value), [75, 75, 75, 33, 67, 67, 33]);
  assert.deepEqual([week.unit, week.high, week.low, week.strong, week.weak], ["rate", 75, 33, [1, 2, 3], [4, 7]]);
  assert.equal(D.weekdayProfile(habit({ created_at: "2026-12-20T08:00:00Z" }), logs(dec(20, 21)), TODAY), null, "too early to say");
  const same = D.weekdayProfile(habit(), logs(range("2026-11-30", TODAY)), TODAY);
  assert.deepEqual([same.strong, same.weak], [[], []]);
  const flexible = D.weekdayProfile(habit({ target_per_week: 3 }), logs(dec(1, 3, 7, 8, 10, 15, 21, 22)), TODAY);
  assert.deepEqual([flexible.unit, flexible.rows[1].value, flexible.rows[1].share, flexible.strong], ["times", 4, 1, [2]]);
});

test("the three languages hold the same texts and placeholders", () => {
  const flat = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[`${at}${k}`, (v.match(/\{\w+\}/g) ?? []).sort().join()]] : flat(v, `${at}${k}.`)));
  assert.deepEqual(flat(habitsEn.detail), flat(habitsFr.detail));
  assert.deepEqual(flat(habitsAr.detail), flat(habitsFr.detail));
});
