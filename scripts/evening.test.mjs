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
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, body: "Un\n\ndeux " + "x".repeat(2900), prompt: "sport" }, TODAY).body.slice(0, 8), "Un\n\ndeux", "a long page keeps its lines");
  assert.equal(ev.validateEveningInput({ entry_date: "2026-12-06", rating: 3 }, TODAY), null, "not tomorrow");
  assert.equal(ev.validateEveningInput({ entry_date: "2026-11-27", rating: 3 }, TODAY), null, "8 days ago is too old");
  assert.ok(ev.validateEveningInput({ entry_date: "2026-11-28", rating: 3 }, TODAY), "7 days ago is fine");
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 6 }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 2.5 }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 3, prompt: "nope" }, TODAY), null);
  assert.equal(ev.validateEveningInput({ entry_date: TODAY, rating: 3, body: "x".repeat(3001) }, TODAY), null);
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
  const before = ev.toEntry({ entry_date: TODAY, rating: 4 });
  assert.deepEqual([before.closed, before.starred, before.moments], [true, false, []], "a page from before migration 0044");
});

test("streaks count evenings in a row, today or still open from yesterday", () => {
  assert.equal(ev.currentStreak(["2026-12-05", "2026-12-04", "2026-12-03", "2026-12-01"], TODAY), 3);
  assert.equal(ev.currentStreak(["2026-12-04", "2026-12-03"], TODAY), 2, "today not written yet");
  assert.equal(ev.currentStreak(["2026-12-03"], TODAY), 0, "broken");
  assert.equal(ev.currentStreak([], TODAY), 0);
  assert.equal(ev.longestStreak(["2026-12-01", "2026-11-30", "2026-12-02", "2026-11-20", "2026-12-02"]), 3);
  assert.equal(ev.longestStreak(["2026-02-28", "2026-03-01"]), 2, "across months");
});

const at = (hour, minute = 0) => `${TODAY}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
const moment = (id, hour, text = "Un moment") => ({ id, at: at(hour), text });

test("a moment is cleaned, kept once and put in the order of the day", () => {
  assert.deepEqual(ev.toMoment({ id: "a-1", at: at(9), text: "  Café   avec Nora ", more: 1 }), { id: "a-1", at: at(9), text: "Café avec Nora" });
  for (const bad of [null, {}, { id: "a", at: "hier", text: "x" }, { id: "a b", at: at(9), text: "x" }, { id: "a", at: at(9), text: "  " }, { id: "a", at: at(9), text: "x".repeat(141) }]) assert.equal(ev.toMoment(bad), null);
  assert.deepEqual(ev.sortMoments([moment("b", 18), moment("a", 9), moment("b", 18, "Corrigé")]).map((m) => [m.id, m.text]), [["a", "Un moment"], ["b", "Corrigé"]]);
  assert.equal(ev.sortMoments(Array.from({ length: 30 }, (_, i) => moment(`m${i}`, i % 24))).length, 20);
  assert.deepEqual(ev.toEntry({ entry_date: TODAY, closed: false, moments: [moment("b", 18), { id: "x" }, moment("a", 9)] }).moments.map((m) => m.id), ["a", "b"], "a broken moment is left out");
});

test("the day's sky: what has an hour, in order, moments included", () => {
  const facts = { spent: { amount: 1, currency: "MAD", categories: [], at: at(19, 15) }, water: { ml: 1, goal: 2 }, mood: { score: 4, at: at(12, 5) }, habits: { done: 1, total: 2 }, sport: { name: "x", minutes: 3, count: 1, at: at(17, 20) }, meals: { count: 1, at: null } };
  assert.deepEqual(ev.skyEvents(facts, [moment("m", 15)]).map((event) => event.key), ["mood", "m", "sport", "spent"]);
  assert.deepEqual(ev.skyEvents({}, []), []);
});

test("dots stay on the arc, in order, apart and inside, by day and by night", () => {
  assert.equal(ev.skyStart([8.5, 12]), 7);
  assert.equal(ev.skyStart([5.2, 12]), 5, "an early day starts earlier");
  assert.equal(ev.hourX(7, 7), ev.SKY.left);
  assert.equal(ev.hourX(24, 7), ev.SKY.right);
  assert.equal(ev.hourX(3, 7), ev.SKY.left, "never before the arc");
  for (const hours of [[], [12], [12, 12, 12.1], [23.9, 24, 24, 24], [7, 7, 24, 24], Array.from({ length: 25 }, (_, i) => 20 + i / 10)]) {
    const points = ev.skyPoints(hours, 7);
    assert.equal(points.length, hours.length);
    const gap = Math.min(ev.SKY.gap, (ev.SKY.right - ev.SKY.left) / Math.max(1, hours.length - 1));
    points.forEach((point, i) => {
      assert.ok(point.x >= ev.SKY.left - 0.01 && point.x <= ev.SKY.right + 0.01, "inside");
      if (i) assert.ok(point.x - points[i - 1].x >= gap - 0.01, "apart");
      assert.ok(point.y >= 20 && point.y <= 120 && point.night >= 14 && point.night <= 126, "in the frame");
    });
  }
});

test("the questions start from the day when there is something to ask", () => {
  assert.deepEqual(ev.questionsFor({}), ["good", "win", "thanks", "stuck"]);
  assert.deepEqual(ev.questionsFor({ sport: { name: "Course", minutes: 42, count: 1, at: null }, habits: { done: 1, total: 2 } }).slice(0, 3), ["sport", "habits", "good"]);
  assert.equal(ev.questionsFor({ sport: { name: "Course", minutes: 0, count: 1, at: null } })[0], "good");
  assert.equal(ev.wordCount("  un  deux\ntrois "), 3);
  assert.equal(ev.wordCount("   "), 0);
});

test("one year ago, even on 29 February", () => {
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

test("the words that come back: one count per page, written as the person writes them", () => {
  const entries = [
    entry("2026-12-01", { body: "Déjeuner avec les collègues, collègues très sympas" }),
    entry("2026-12-02", { body: "Séance au top, puis les Collègues" }),
    entry("2026-12-03", { rating: 2, moments: [moment("a", 9, "Une séance courte")] }),
    entry("2026-12-04", { body: "Mots rares" }),
  ];
  assert.deepEqual(ev.topWords(entries), [{ word: "collègues", count: 2 }, { word: "séance", count: 2 }]);
});

test("the notebook finds a page by a word, a face or the star", () => {
  const entries = [
    entry("2026-12-03", { rating: 5, body: "Course sous la pluie", starred: true }),
    entry("2026-12-02", { rating: 2, moments: [moment("a", 9, "Réunion à l’école")] }),
    entry("2026-12-01", { rating: 5, intention: "Appeler l'école" }),
  ];
  const find = (filter) => ev.filterPages(entries, { query: "", rating: 0, starred: false, ...filter }).map((page) => page.entry_date.slice(8));
  assert.deepEqual(find({}), ["03", "02", "01"]);
  assert.deepEqual(find({ query: "ECOLE" }), ["02", "01"], "accents and capitals do not matter");
  assert.deepEqual(find({ rating: 5 }), ["03", "01"]);
  assert.deepEqual(find({ rating: 5, starred: true }), ["03"]);
  assert.deepEqual(find({ query: "rien" }), []);
  assert.deepEqual(ev.markParts("À l'École, école", "ecole"), [{ text: "À l'", hit: false }, { text: "École", hit: true }, { text: ", ", hit: false }, { text: "école", hit: true }]);
  assert.deepEqual(ev.markParts("Rien", "xyz"), [{ text: "Rien", hit: false }]);
  assert.deepEqual(ev.markParts("ذهبت إلى المدرسة", "الى"), [{ text: "ذهبت ", hit: false }, { text: "إلى", hit: true }, { text: " المدرسة", hit: false }], "a hamza left out");
});

test("what changes the evenings: sport, sleep and habits, only with enough evenings", () => {
  const sport = { sport: { name: "Course", minutes: 30, count: 1, at: null } };
  const withSport = [5, 4, 4].map((rating, i) => entry(`2026-12-0${i + 1}`, { rating, facts: { ...sport, habits: { done: 2, total: 2 } } }));
  const without = [3, 3, 4].map((rating, i) => entry(`2026-11-2${i + 1}`, { rating, facts: { habits: { done: i % 2, total: 2 } } }));
  assert.deepEqual(ev.eveningEffects([...withSport, ...without.slice(1)]), []);
  const sleep = new Map([["2026-12-01", 420], ["2026-12-02", 480], ["2026-11-21", 500], ["2026-11-22", 419], ["2026-11-23", 300], ["2026-12-03", 360]]);
  const effects = ev.eveningEffects([...withSport, ...without], sleep);
  assert.deepEqual(effects.find((effect) => effect.kind === "sport"), { kind: "sport", with: 4.3, without: 3.3 });
  assert.deepEqual(effects.find((effect) => effect.kind === "sleep"), { kind: "sleep", with: 4, without: 3.7 }, "7 hours exactly count");
  assert.equal(effects.at(-1).kind, "sleep", "biggest difference first");
  assert.equal(effects.length, 3);
});

test("the last intentions, kept or not, never tonight's", () => {
  const entries = [entry(TODAY, { intention: "Demain" }), entry("2026-12-04", { intention: "Courir", intention_done: true }), entry("2026-12-03"), entry("2026-12-02", { intention: "Lire" })];
  assert.deepEqual(ev.intentionsKept(entries, TODAY), [false, true]);
  assert.equal(ev.intentionsKept(Array.from({ length: 20 }, (_, i) => entry(`2026-11-${String(i + 1).padStart(2, "0")}`, { intention: "x" })), TODAY).length, 14);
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

test("offline: a moment waits once, with its day", () => {
  const item = { kind: "moment", date: TODAY, moment: moment("m-1", 9) };
  let list = core.addEntry([], item, "a", 1);
  list = core.addEntry(list, item, "b", 2);
  list = core.addEntry(list, { ...item, moment: moment("m-2", 10) }, "c", 3);
  assert.deepEqual(core.pendingMoments(list, TODAY).map((m) => m.id), ["m-1", "m-2"]);
  assert.deepEqual(core.pendingMoments(list, "2026-12-04"), []);
  assert.equal(core.parseOutbox([...list, { id: "x", at: 1, kind: "moment", date: TODAY, moment: { id: "z" } }]).length, 2);
});
