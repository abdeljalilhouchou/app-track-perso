import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const ev = load("src/lib/evening.ts");
const core = load("src/lib/offline/outbox-core.ts");

const TODAY = "2026-12-05";
const entry = (entry_date, extra = {}) => ev.toEntry({ entry_date, rating: 4, prompt: "good", body: "", intention: "", intention_done: false, facts: {}, updated_at: `${entry_date}T21:00:00Z`, ...extra });

test("an entry needs a rating or a sentence, within the last 7 days", () => {
  assert.deepEqual(ev.validateEveningInput({ entry_date: TODAY, rating: 4, body: "  Bonne séance  ", intention: " Courir   demain " }, TODAY),
    { entry_date: TODAY, rating: 4, prompt: "good", body: "Bonne séance", intention: "Courir demain" });
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: null, body: "   " }, TODAY), null, "empty");
  assert.ok(ev.validateEveningInput({ entry_date: TODAY, body: "Juste une phrase" }, TODAY), "a sentence alone");
  assert.equal(ev.validateEveningInput({ entry_date: "2026-12-06", rating: 3 }, TODAY), null, "not tomorrow");
  assert.equal(ev.validateEveningInput({ entry_date: "2026-11-27", rating: 3 }, TODAY), null, "8 days ago is too old");
  assert.ok(ev.validateEveningInput({ entry_date: "2026-11-28", rating: 3 }, TODAY), "7 days ago is fine");
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 6 }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 2.5 }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 3, prompt: "nope" }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 3, body: "x".repeat(281) }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 3, intention: "x".repeat(121) }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: "2026-02-30", rating: 3 }, "2026-03-01"), null, "not a real day");
});

test("stored figures are cleaned", () => {
  const facts = ev.sanitizeFacts({ water: { ml: 1600, goal: 2000 }, habits: { done: 3, total: 0 }, mood: { score: 9 }, sport: { name: "Course", minutes: 30, at: "2026-12-05T17:20:00Z" }, spent: { amount: 180, currency: "MAD", categories: ["restaurant", 4, "cafe", "x", "y"] }, nope: { a: 1 } });
  assert.deepEqual(facts.water, { ml: 1600, goal: 2000 });
  assert.equal(facts.habits, undefined, "no habit due that day");
  assert.equal(facts.mood, undefined, "a mood out of range");
  assert.deepEqual(facts.sport, { name: "Course", minutes: 30, count: 1, at: "2026-12-05T17:20:00Z" });
  assert.deepEqual(facts.spent.categories, ["restaurant", "cafe", "x"]);
  assert.equal("nope" in facts, false);
  assert.deepEqual(ev.sanitizeFacts(null), {});
  assert.equal(ev.toEntry({ entry_date: TODAY, rating: 0, prompt: "bad" }).rating, null);
  assert.equal(ev.toEntry({ entry_date: TODAY, prompt: "bad" }).prompt, "good");
});

test("streaks count evenings in a row, today or still open from yesterday", () => {
  assert.equal(ev.currentStreak(["2026-12-05", "2026-12-04", "2026-12-03", "2026-12-01"], TODAY), 3);
  assert.equal(ev.currentStreak(["2026-12-04", "2026-12-03"], TODAY), 2, "today not written yet");
  assert.equal(ev.currentStreak(["2026-12-03"], TODAY), 0, "broken");
  assert.equal(ev.currentStreak([], TODAY), 0);
  assert.equal(ev.longestStreak(["2026-12-01", "2026-11-30", "2026-12-02", "2026-11-20", "2026-12-02"]), 3);
  assert.equal(ev.longestStreak(["2026-02-28", "2026-03-01"]), 2, "across months");
});

test("the day in order: no hour first, then by time", () => {
  const facts = { spent: { amount: 1, currency: "MAD", categories: [], at: "2026-12-05T19:15:00Z" }, water: { ml: 1, goal: 2 }, mood: { score: 4, at: "2026-12-05T12:05:00Z" }, habits: { done: 1, total: 2 }, sport: { name: "x", minutes: 3, count: 1, at: "2026-12-05T17:20:00Z" } };
  assert.deepEqual(ev.timelineOf(facts).map((item) => item.kind), ["water", "habits", "mood", "sport", "spent"]);
  assert.deepEqual(ev.dayFill(facts, false), { filled: 5, total: 6, share: 5 / 6 });
  assert.deepEqual(ev.dayFill({}, true), { filled: 1, total: 1, share: 1 });
});

test("a month starts on Monday; months move across years", () => {
  const grid = ev.monthGrid("2026-12");
  assert.equal(grid.blanks, 1, "1 December 2026 is a Tuesday");
  assert.equal(grid.days.length, 31);
  assert.equal(ev.monthGrid("2026-02").days.length, 28);
  assert.equal(ev.shiftMonth("2026-12", 1), "2027-01");
  assert.equal(ev.shiftMonth("2026-01", -1), "2025-12");
  assert.equal(ev.yearAgo("2028-02-29"), "2027-02-28");
  assert.equal(ev.yearAgo(TODAY), "2025-12-05");
});

test("the year: written, longest run, average and best month", () => {
  const entries = [
    ...Array.from({ length: 6 }, (_, i) => entry(`2026-07-0${i + 1}`, { rating: 5 })),
    ...Array.from({ length: 5 }, (_, i) => entry(`2026-03-1${i}`, { rating: 3 })),
    entry("2026-03-20", { rating: null, body: "Sans note" }),
    entry("2025-12-31", { rating: 1 }),
  ];
  const stats = ev.yearStats(entries, "2026");
  assert.equal(stats.written, 12);
  assert.equal(stats.longest, 6);
  assert.equal(stats.average, 4.1);
  assert.equal(stats.bestMonth, 7);
  assert.equal(ev.yearStats([entry("2026-01-01")], "2026").bestMonth, null, "fewer than 5 rated evenings");
});

test("words of the good evenings, accents and small words ignored", () => {
  const entries = [
    entry("2026-12-01", { rating: 5, body: "Déjeuner avec les collègues, très sympa" }),
    entry("2026-12-02", { rating: 4, body: "Séance au top, puis les collègues" }),
    entry("2026-12-03", { rating: 4, body: "Une séance courte" }),
    entry("2026-12-04", { rating: 2, body: "Collègues pénibles, collègues partout" }),
  ];
  assert.deepEqual(ev.topWords(entries), [{ word: "collegues", count: 2 }, { word: "seance", count: 2 }]);
});

test("sport and the evening rating, only with enough evenings", () => {
  const sport = { sport: { name: "Course", minutes: 30, count: 1, at: null } };
  const withSport = [5, 4, 4].map((rating, i) => entry(`2026-12-0${i + 1}`, { rating, facts: sport }));
  const without = [3, 3, 4].map((rating, i) => entry(`2026-11-2${i + 1}`, { rating }));
  assert.deepEqual(ev.sportEffect([...withSport, ...without]), { with: 4.3, without: 3.3 });
  assert.equal(ev.sportEffect([...withSport, ...without.slice(1)]), null);
});

test("the morning intention: yesterday's, until it is done", () => {
  assert.equal(ev.morningIntention(entry("2026-12-04", { intention: "Courir" })), "Courir");
  assert.equal(ev.morningIntention(entry("2026-12-04", { intention: "Courir", intention_done: true })), null);
  assert.equal(ev.morningIntention(entry("2026-12-04")), null);
  assert.equal(ev.morningIntention(null), null);
});

test("offline: one waiting entry per day, the last version wins", () => {
  let list = core.addEntry([], { kind: "evening", input: { entry_date: TODAY, rating: 3 } }, "a", 1);
  list = core.addEntry(list, { kind: "evening", input: { entry_date: TODAY, rating: 5, body: "Mieux" } }, "b", 2);
  list = core.addEntry(list, { kind: "evening", input: { entry_date: "2026-12-04", rating: 2 } }, "c", 3);
  assert.equal(list.length, 2);
  assert.deepEqual(core.pendingEvening(list, TODAY), { entry_date: TODAY, rating: 5, body: "Mieux" });
  assert.equal(core.pendingEvening(list, "2026-12-03"), null);
  assert.equal(core.parseOutbox([...list, { id: "x", at: 1, kind: "evening", input: { entry_date: "bad" } }]).length, 2);
});
