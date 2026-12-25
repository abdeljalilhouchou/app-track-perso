import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const H = load("src/lib/habits-v2.ts");
const D = load("src/lib/days-off.ts");
const { habitSummary } = load("src/lib/habit-detail.ts");
const { successRate } = load("src/lib/habit-insights.ts");
const { daysOffFr, daysOffEn, daysOffAr } = load("src/lib/i18n/modules/days-off.ts");

const A = "a1a1a1a1-0000-4000-8000-000000000001", B = "a1a1a1a1-0000-4000-8000-000000000002";
const TODAY = "2026-12-25"; // a Friday
const habit = (over = {}) => ({ id: A, name: "MIAGE", kind: "check", goal_value: null, scheduled_days: [1, 2, 3, 4, 5], target_per_week: 5, created_at: "2026-11-02T08:00:00Z", joker_enabled: true, ...over });
const vacation = { id: "c1c1c1c1-0000-4000-8000-000000000001", name: "Vacances de Noël", from: "2026-12-21", to: "2027-01-03", on: true };
const settings = (over = {}) => ({ ...D.NO_DAYS_OFF, rest: [A], ...over });
const logs = (from, to, days = [1, 2, 3, 4, 5]) => {
  const map = new Map();
  for (let d = from; d <= to; d = H.addDays(d, 1)) if (days.includes(H.isoWeekday(d))) map.set(d, { habit_id: A, log_date: d, value: null, is_joker: false });
  return map;
};
const apply = (over, set, today = TODAY) => D.withDaysOff([habit(over)], set, today)[0];

test("public holidays of France, with Easter", () => {
  assert.equal(D.easter(2027), "2027-03-28"); assert.equal(D.easter(2024), "2024-03-31"); assert.equal(D.easter(2025), "2025-04-20"); assert.equal(D.easter(2038), "2038-04-25");
  const days = D.holidaysOf("FR", 2027);
  assert.equal(days.length, 11);
  assert.deepEqual(days.filter((day) => ["easterMonday", "ascension", "whitMonday"].includes(day.key)).map((day) => day.from), ["2027-03-29", "2027-05-06", "2027-05-17"]);
});

test("public holidays of Morocco: fixed ones, and feasts of the moon that can be moved", () => {
  const days = D.holidaysOf("MA", 2027);
  const fitr = days.find((day) => day.key === "fitr"), adha = days.find((day) => day.key === "adha");
  assert.deepEqual([fitr.from, fitr.to, fitr.moon], ["2027-03-10", "2027-03-11", true]);
  assert.deepEqual([adha.from, adha.to], ["2027-05-17", "2027-05-18"]);
  assert.equal(D.holidaysOf("MA", 2027, { [fitr.id]: -1 }).find((day) => day.key === "fitr").from, "2027-03-09");
  assert.ok(days.some((day) => day.from === "2027-01-11") && days.some((day) => day.from === "2027-11-18"));
  // Announced dates of past years: at most a day away.
  const near = (year, key, real) => assert.ok(Math.abs(Date.parse(D.holidaysOf("MA", year).find((day) => day.key === key).from) - Date.parse(real)) <= 86_400_000, `${key} ${year}`);
  near(2024, "fitr", "2024-04-10"); near(2025, "fitr", "2025-03-31"); near(2024, "adha", "2024-06-17"); near(2025, "adha", "2025-06-07");
  // Two feasts of the same kind in one year keep their own id.
  const twice = D.holidaysOf("MA", 2033).filter((day) => day.key === "fitr");
  assert.equal(new Set(twice.map((day) => day.id)).size, twice.length);
  assert.deepEqual(D.holidaysOf(null, 2027), []);
});

test("every holiday has a name in the three languages", () => {
  const keys = new Set(["FR", "MA"].flatMap((country) => D.holidaysOf(country, 2027)).map((day) => day.key));
  for (const words of [daysOffFr, daysOffEn, daysOffAr]) for (const key of keys) assert.ok(words.holidays[key], key);
});

test("a vacation keeps the streak: neither done nor missed", () => {
  const done = logs("2026-11-23", "2026-12-18");
  assert.equal(H.currentStreak(apply({}, null), done, TODAY), 0, "missed since Monday");
  const resting = apply({}, settings({ breaks: [vacation] }));
  assert.equal(H.currentStreak(resting, done, TODAY), 20);
  assert.equal(H.longestStreak(resting, done, TODAY), 20);
  assert.equal(habitSummary(resting, done, TODAY).streak, 20);
  assert.deepEqual(H.tally(resting, done, "2026-12-14", TODAY, TODAY), { done: 5, expected: 5 });
  assert.equal(H.dayState(resting, undefined, "2026-12-22", TODAY), "off");
  assert.ok(!H.canUseJoker(resting, done, "2026-12-22", TODAY), "no joker to spend");
  assert.equal(D.nextDueDay(resting, TODAY), "2027-01-04");
  assert.equal(H.currentStreak(apply({}, settings({ breaks: [{ ...vacation, on: false }] })), done, TODAY), 0, "turned off");
});

test("done anyway on a day off: it counts", () => {
  const done = logs("2026-11-23", "2026-12-18"); done.set(TODAY, { habit_id: A, log_date: TODAY, value: null, is_joker: false });
  const resting = apply({}, settings({ breaks: [vacation] }));
  assert.equal(H.currentStreak(resting, done, TODAY), 21);
  assert.ok(!H.isResting(resting, done.get(TODAY), TODAY) && H.isResting(resting, undefined, TODAY));
  const water = apply({ kind: "count", goal_value: 8 }, settings({ breaks: [vacation] }));
  assert.equal(H.dayState(water, { habit_id: A, log_date: TODAY, value: 3 }, TODAY, TODAY), "off", "a started counter is not a failure");
  assert.equal(H.dayState(water, { habit_id: A, log_date: TODAY, value: 8 }, TODAY, TODAY), "done");
});

test("holidays, the ones worked, and why a day is off", () => {
  const france = apply({}, settings({ country: "FR", breaks: [vacation] }));
  assert.deepEqual(D.dayOffReason(france, TODAY), { holiday: "christmas" }, "the holiday says more than the vacation");
  assert.deepEqual(D.dayOffReason(france, "2026-12-22"), { name: "Vacances de Noël" });
  assert.equal(D.dayOffReason(france, "2026-12-18"), null);
  assert.equal(H.isDayOff(apply({}, settings({ country: "FR", skipped: ["christmas-2026"] })), TODAY), false);
  assert.equal(H.isDayOff(apply({}, settings({ country: "MA" })), TODAY), false, "no Christmas in Morocco");
  assert.ok(H.isDayOff(apply({}, settings({ country: "FR" })), "2026-11-11"), "the past counts too");
  assert.equal(D.nextHolidays(settings({ country: "FR" }), TODAY)[0].key, "christmas");
  assert.equal(D.nextHolidays(settings({ country: "FR" }), TODAY).length, 12, "a full year, both Christmases");
});

test("only the chosen habits rest, never one to avoid", () => {
  const [a, b, c] = D.withDaysOff([habit(), habit({ id: B }), habit({ kind: "avoid" })], settings({ country: "FR" }), TODAY);
  assert.ok(a.days_off && !b.days_off && !c.days_off);
  assert.ok(D.withDaysOff([habit()], null, TODAY)[0].days_off === null, "before migration 0043");
});

test("3 times a week: the target follows the days left, a week off is skipped", () => {
  const over = { scheduled_days: [1, 2, 3, 4, 5, 6, 7], target_per_week: 3 };
  const done = logs("2026-11-30", "2026-12-13", [1, 3, 5]);
  const week = { ...vacation, from: "2026-12-14", to: "2026-12-20" };
  const resting = apply(over, settings({ breaks: [week] }));
  assert.equal(H.weekTarget(resting, "2026-12-14"), 0);
  assert.equal(H.currentStreak(apply(over, null), done, TODAY), 0);
  assert.equal(H.currentStreak(resting, done, TODAY), 2);
  assert.equal(habitSummary(resting, done, TODAY).streak, 2);
  assert.equal(H.tally(resting, done, "2026-11-30", "2026-12-20", TODAY).expected, 6, "nothing owed for the week off");
  assert.equal(H.weekTarget(apply(over, settings({ breaks: [{ ...week, to: "2026-12-18" }] })), "2026-12-14"), 2, "two days left");
});

test("a day off is left out of the report, unless done", () => {
  const off = (date) => date === "2026-12-25";
  const range = [new Date(2026, 11, 24), new Date(2026, 11, 25)];
  assert.deepEqual(successRate(new Set(["2026-12-24"]), [1, 2, 3, 4, 5], ...range, off), { rate: 100, completed: 1, expected: 1 });
  assert.equal(successRate(new Set(["2026-12-24", "2026-12-25"]), [1, 2, 3, 4, 5], ...range, off).completed, 2);
});

test("changes: each one checked, nothing kept that undoes itself", () => {
  const ids = [A, B];
  const change = (set, value) => D.changeDaysOff(set, value, ids);
  const start = change(D.NO_DAYS_OFF, { type: "habit", id: A, rests: true, country: "MA" });
  assert.deepEqual([start.rest, start.country], [[A], "MA"], "the first habit brings the country");
  assert.equal(change({ ...start, country: null }, { type: "habit", id: B, rests: true, country: "MA" }).country, null, "a choice made is kept");
  assert.equal(change(start, { type: "country", country: "ES" }), null);
  assert.equal(change(start, { type: "habit", id: "c1c1c1c1-0000-4000-8000-000000000009", rests: true }), null, "someone else's habit");
  const away = change(start, { type: "break", item: vacation });
  assert.equal(away.breaks.length, 1);
  assert.equal(change(away, { type: "break", item: { ...vacation, name: "Ski" } }).breaks[0].name, "Ski");
  for (const bad of [{ ...vacation, to: "2026-12-01" }, { ...vacation, to: "2028-12-01" }, { ...vacation, name: " " }, { ...vacation, from: "2026-02-30" }, { ...vacation, id: "x" }]) assert.equal(change(start, { type: "break", item: bad }), null);
  assert.deepEqual(change(away, { type: "removeBreak", id: vacation.id }).breaks, []);
  // A single day: off, then back; inside a vacation the other way round.
  const day = change(start, { type: "day", habitId: B, date: "2026-12-10", off: true });
  assert.deepEqual(day.days, { [B]: { off: ["2026-12-10"], on: [] } });
  assert.deepEqual(change(day, { type: "day", habitId: B, date: "2026-12-10", off: false }).days, {});
  const worked = change(away, { type: "day", habitId: A, date: "2026-12-22", off: false });
  assert.deepEqual(worked.days, { [A]: { off: [], on: ["2026-12-22"] } });
  assert.equal(H.dayState(apply({}, worked), undefined, "2026-12-22", TODAY), "missed");
  assert.deepEqual(change(worked, { type: "day", habitId: A, date: "2026-12-22", off: true }).days, {});
  assert.deepEqual(change(start, { type: "move", id: "fitr-1448", by: 1 }).moved, { "fitr-1448": 1 });
  assert.equal(change(start, { type: "move", id: "fitr-1448", by: 9 }), null);
  assert.deepEqual(D.changeDaysOff(worked, { type: "country", country: null }, [B]).days, {}, "a deleted habit is forgotten");
  for (const bad of [null, "x", {}, { type: "other" }]) assert.equal(change(start, bad), null);
});

test("what is stored is read back whatever is in it", () => {
  assert.equal(D.readDaysOff({ id: "p" }), null, "before migration 0043");
  assert.deepEqual(D.readDaysOff({ days_off: {} }), D.NO_DAYS_OFF);
  const full = { country: "MA", skipped: ["throne-2027"], moved: { "fitr-1448": 1 }, breaks: [vacation], rest: [A], days: { [B]: { off: ["2026-12-10"], on: [] } } };
  assert.deepEqual(D.readDaysOff({ days_off: JSON.parse(JSON.stringify(full)) }), full);
  assert.deepEqual(D.readDaysOff({ days_off: { country: 3, skipped: "a", moved: { "fitr-1448": 40 }, breaks: [{}, 2], rest: ["x"], days: { x: 1 } } }), D.NO_DAYS_OFF);
});
