import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const m = load("src/lib/goals.ts");
const { goalsFr, goalsEn, goalsAr } = load("src/lib/i18n/modules/goals.ts");
const TODAY = "2027-04-18";
const UUID = "11111111-1111-4111-8111-111111111111";
const goal = (more = {}) => ({
  id: UUID, name: "Lire 12 livres", icon: "books", color: "amber", why: "", kind: "count", status: "active", peak: 1, startedOn: "2027-01-01", dueOn: "2027-12-31", reachedOn: null,
  sourceId: null, sourceName: null, broken: false, tap: false, doneToday: false, from: 0, to: 12, value: 0, startShare: 0, unit: "livres", currency: null, steps: [], weekOn: null, weekShare: null, ...more,
});
const steps = (count, done) => Array.from({ length: count }, (_, i) => ({ id: `s${i}`, text: `Étape ${i + 1}`, done: i < done }));

test("a goal's share follows its number, its steps, or stays at the top once kept", () => {
  assert.equal(m.progress(goal({ value: 3 })), .25);
  assert.equal(m.progress(goal({ value: 40 })), 1);
  assert.equal(m.progress(goal({ kind: "run", from: 3, to: 10, value: 6.5 })), .5);
  assert.equal(m.progress(goal({ kind: "steps", steps: steps(4, 1) })), .25);
  assert.equal(m.progress(goal({ kind: "steps" })), 0, "no step, no division by zero");
  assert.equal(m.progress(goal({ status: "reached" })), 1);
});

test("camps fall on round values, end at the goal, and never repeat", () => {
  assert.deepEqual(m.campValues(0, 12), [3, 6, 9, 12]);
  assert.deepEqual(m.campValues(0, 3000), [750, 1500, 2250, 3000]);
  assert.deepEqual(m.campValues(0, 2), [1, 2]);
  assert.deepEqual(m.campValues(5, 5), [5]);
  for (const [from, to, halves] of [[0, 1], [0, 7], [3, 10, true], [5.2, 10, true], [0, .5], [0, 99999], [9.8, 10, true]]) {
    const values = m.campValues(from, to, halves);
    assert.equal(values.at(-1), to);
    assert.deepEqual(values, [...new Set(values)].sort((a, b) => a - b));
    assert.ok(values[0] > from, `${from} → ${to}`);
  }
});

test("the next camp is the first one not reached, steps being counted in any order", () => {
  assert.equal(m.nextCamp(goal({ value: 3 })).value, 6);
  assert.equal(m.nextCamp(goal({ value: 12 })), null);
  const jumbled = goal({ kind: "steps", steps: steps(3, 0).map((step, i) => ({ ...step, done: i === 1 })) });
  assert.equal(m.nextCamp(jumbled).key, "s0");
  assert.deepEqual(m.camps(jumbled).map((camp) => camp.done), [true, false, false]);
});

test("the pace is judged against the calendar, from where the goal started", () => {
  const at = (value, more) => m.pace(goal({ value, ...more }), TODAY).key;
  assert.equal(at(0, { startedOn: "2027-04-14" }), "starting");
  assert.equal(at(3.5), "onTime");
  assert.equal(at(8), "ahead");
  assert.equal(at(1), "late");
  assert.equal(at(12), "reached");
  assert.equal(at(5, { dueOn: "2027-04-17" }), "overdue");
  // Half was already there on the first day: that half does not count as progress.
  assert.equal(at(6, { startShare: .5 }), "late");
});

test("advice gives an effort one can keep, or says plainly that the date is too near", () => {
  assert.deepEqual(m.effort("count", 10, 257), { key: "everyDays", n: 25 });
  assert.deepEqual(m.effort("count", 100, 70), { key: "perWeek", n: 10 });
  assert.deepEqual(m.effort("savings", 1200, 122), { key: "perMonth", n: 300 });
  assert.deepEqual(m.effort("savings", 100, 14), { key: "perWeek", n: 50 });
  assert.equal(m.effort("habit", 40, 30).key, "tooMany");
  assert.equal(m.effort("habit", 30, 31).key, "everyDay");
  assert.equal(m.effort("run", 3, 0).key, "overdue");
  assert.equal(m.advice(goal({ value: 8 }), TODAY).key, "eta");
  assert.ok(m.advice(goal({ value: 8 }), TODAY).date > TODAY);
});

test("the home page shows a summit just reached, then the goal furthest behind", () => {
  const late = goal({ id: "late", value: 1 }), ahead = goal({ id: "ahead", value: 9 }), top = goal({ id: "top", value: 12 }), past = goal({ id: "past", dueOn: "2027-04-01" });
  assert.equal(m.mostPressing([ahead, late], TODAY).id, "late");
  assert.equal(m.mostPressing([ahead, late, past], TODAY).id, "past");
  assert.equal(m.mostPressing([ahead, late, past, top], TODAY).id, "top");
  assert.equal(m.mostPressing([goal({ status: "paused" }), goal({ broken: true })], TODAY), null);
});

test("a week's camp belongs to its week and is reached with it", () => {
  const aimed = goal({ weekOn: "2027-04-12", weekShare: .5, value: 5 });
  assert.equal(m.weekCamp(aimed, "2027-04-19"), null);
  assert.deepEqual([m.weekCamp(aimed, "2027-04-12").value, m.weekCamp(aimed, "2027-04-12").done], [6, false]);
  assert.equal(m.weekCamp({ ...aimed, value: 7 }, "2027-04-12").done, true);
});

test("dates proposed for a goal exist, even at the end of a month or a year", () => {
  assert.deepEqual(m.deadlines("2027-11-30").map((item) => item.date), ["2028-02-29", "2028-05-30", "2028-12-31"]);
  assert.deepEqual(m.deadlines(TODAY).map((item) => item.date), ["2027-07-18", "2027-10-18", "2027-12-31"]);
});

test("a new goal takes a free mountain and a free colour, five at most", () => {
  const taken = [];
  for (let i = 0; i < 5; i++) taken.push(m.freePeak(taken));
  assert.deepEqual([...taken].sort(), [0, 1, 2, 3, 4]);
  assert.equal(m.freePeak(taken), null);
  assert.equal(m.freeColor(["amber", "green"]), "rose");
});

test("what the form sends is checked before anything is written", () => {
  const raw = { name: " Lire  12 livres ", icon: "books", kind: "count", why: "", due: "2027-12-31", target: "12", unit: "livres", current: "" };
  assert.equal(m.validateGoal(raw, TODAY).value.name, "Lire 12 livres");
  assert.equal(m.validateGoal({ ...raw, target: "1 200,50" }, TODAY).value.target, 1200.5);
  for (const [change, error] of [
    [{ name: "  " }, "name"], [{ name: "x".repeat(61) }, "name"], [{ target: "0" }, "target"], [{ target: "-3" }, "target"], [{ target: "1e5" }, "target"], [{ current: "abc" }, "target"],
    [{ due: TODAY }, "due"], [{ due: "2027-02-30" }, "due"], [{ due: "2099-01-01" }, "due"], [{ kind: "habit" }, "source"], [{ kind: "steps", steps: [{ text: " " }] }, "steps"],
    [{ kind: "steps", steps: [{ id: "a", text: "A" }, { id: "a", text: "B" }] }, "steps"], [{ kind: "nope" }, "generic"], [{ icon: "nope" }, "generic"], [{ why: "x".repeat(121) }, "generic"],
  ]) assert.deepEqual(m.validateGoal({ ...raw, ...change }, TODAY), { error }, JSON.stringify(change).slice(0, 60));
  assert.ok("value" in m.validateGoal({ ...raw, due: "2027-01-05" }, TODAY, "2027-01-05"), "a goal already late can still be edited");
});

test("the three languages say the same things, with the same figures", () => {
  const flat = (node, at = "") => Object.entries(node).flatMap(([key, value]) => (typeof value === "string" ? [[`${at}${key}`, value]] : flat(value, `${at}${key}.`)));
  const vars = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join();
  const fr = new Map(flat(goalsFr));
  for (const dict of [goalsEn, goalsAr]) {
    const other = flat(dict);
    assert.deepEqual(other.map(([key]) => key), [...fr.keys()]);
    // A plural form may spell its number out ("one day"): the "other" form carries every figure.
    for (const [key, value] of other) { assert.ok(value.trim(), key); if (!/\.(one|two|few|many)$/.test(key)) assert.equal(vars(value), vars(fr.get(key)), key); }
  }
  for (const icon of m.GOAL_ICONS) assert.ok(goalsFr.form.icons[icon], icon);
  for (const kind of m.GOAL_KINDS) assert.ok(goalsFr.form.kinds[kind], kind);
});

test("the database accepts exactly the kinds, colours and limits the app knows", () => {
  const sql = readFileSync("supabase/migrations/0045_goals.sql", "utf8");
  for (const word of [...m.GOAL_KINDS, ...m.GOAL_COLORS]) assert.ok(sql.includes(`'${word}'`), word);
  assert.match(sql, /unique index[^;]+\(user_id, peak\)[^;]+where status = 'active'/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /mfa_required/);
});

test("the mountains' file matches what the scene expects", () => {
  const { RELIEF } = load("src/lib/relief/data.ts");
  const file = readFileSync(`public${RELIEF.url.split("?")[0]}`);
  assert.ok(file.length < 700_000, "light enough for a phone");
  assert.ok(gunzipSync(file).length >= RELIEF.W * RELIEF.H * 2);
  assert.equal(RELIEF.peaks.length, m.MAX_GOALS, "one mountain per goal");
});
