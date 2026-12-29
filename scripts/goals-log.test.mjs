import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const log = load("src/lib/goals-log.ts"), film = load("src/lib/goals-film.ts"), sky = load("src/lib/goals-sky.ts"), { ICON_NAMES } = load("src/lib/icon-names.ts");
const TODAY = "2027-06-30", UID = "11111111-1111-4111-8111-111111111111", GID = "22222222-2222-4222-8222-222222222222";
const goal = (more = {}) => ({
  id: GID, name: "Lire 12 livres", icon: "books", color: "amber", why: "", kind: "count", status: "active", peak: 1, startedOn: "2027-01-01", dueOn: "2027-12-31", reachedOn: null,
  sourceId: null, sourceName: null, broken: false, tap: false, doneToday: false, from: 0, to: 12, value: 0, startShare: 0, unit: "livres", currency: null, steps: [], weekOn: null, weekShare: null, ...more,
});
const row = (camp, on, more = {}) => ({ camp, on, note: "", photo: null, ...more });
const steps = (...done) => done.map((on, i) => ({ id: `s${i}`, text: `Étape ${i + 1}`, done: on }));
const brief = (pages) => pages.map(({ key, on, share }) => [key, on, Math.round(share * 100) / 100]);

test("the logbook has a page for the start and one per camp reached, on the day it was", () => {
  assert.deepEqual(brief(log.logbook(goal(), [], {}, TODAY)), [["start", "2027-01-01", 0]]);
  assert.deepEqual(brief(log.logbook(goal({ value: 7 }), [row("3", "2027-02-10")], {}, TODAY)), [["start", "2027-01-01", 0], ["3", "2027-02-10", .25], ["6", TODAY, .5]], "a camp just reached is dated today");
  assert.deepEqual(brief(log.logbook(goal({ value: 12 }), [row("3", "2027-02-10"), row("6", "2027-03-10"), row("9", "2027-04-10"), row("top", "2027-05-02")], {}, TODAY)).at(-1), ["top", "2027-05-02", 1]);
  assert.deepEqual(brief(log.logbook(goal({ kind: "habit", value: 6 }), [row("3", "2027-03-01")], { 3: "2027-01-20", 6: "2027-02-20" }, TODAY)).slice(1), [["3", "2027-01-20", .25], ["6", "2027-02-20", .5]], "the habit knows better than what was stored");
});

test("camps already behind on the first day have no page, and the start stands where it was", () => {
  const pages = log.logbook(goal({ kind: "savings", to: 1000, value: 600, startShare: .3 }), [], {}, TODAY);
  assert.deepEqual(brief(pages), [["start", "2027-01-01", .3], ["500", TODAY, .5]]);
});

test("steps follow the day they were ticked, whatever their order in the list", () => {
  const half = goal({ kind: "steps", steps: steps(true, false, true, false) });
  assert.deepEqual(brief(log.logbook(half, [row("s0", "2027-03-01"), row("s2", "2027-02-01")], {}, TODAY)).slice(1), [["s2", "2027-02-01", .25], ["s0", "2027-03-01", .5]]);
  const all = goal({ kind: "steps", steps: steps(true, true, true) }), pages = log.logbook(all, [row("s1", "2027-02-01"), row("s2", "2027-03-01")], {}, TODAY);
  assert.deepEqual(pages.map((page) => page.key), ["start", "s1", "s2", "top"]);
  assert.equal(pages.at(-1).camp.text, "Étape 1", "the last step ticked is the summit");
});

test("the days never go backwards nor past today, even with odd rows", () => {
  const pages = log.logbook(goal({ value: 10 }), [row("3", "2027-05-01"), row("6", "2027-02-01"), row("9", "2099-01-01")], {}, TODAY), days = pages.map((page) => page.on);
  assert.deepEqual(days, [...days].sort()); assert.equal(days.at(-1), TODAY);
});

test("a souvenir kept before the logbook spreads its camps over the climb and is not written to", () => {
  const kept = goal({ status: "reached", reachedOn: "2027-05-01", value: 12 }), pages = log.logbook(kept, [], {}, TODAY);
  assert.equal(pages.at(-1).on, "2027-05-01"); assert.equal(pages[2].on, "2027-03-02");
  assert.deepEqual(log.logChanges(kept, [], pages), { save: [], drop: [] });
});

test("a page with a sentence stays when the number to reach changes; an empty one does not", () => {
  const rows = [row("3", "2027-02-10", { note: "Premier" }), row("6", "2027-03-10")], moved = goal({ to: 20, value: 7 }), pages = log.logbook(moved, rows, {}, TODAY);
  assert.deepEqual(pages.map((page) => page.key), ["start", "3", "5"]);
  assert.deepEqual(log.logChanges(moved, rows, pages), { save: [{ camp: "5", on: TODAY }], drop: ["6"] });
});

test("going back under a camp forgets an empty page, never a written one; a broken link changes nothing", () => {
  const back = goal({ value: 1 }), rows = [row("3", "2027-02-10"), row("6", "2027-03-10", { photo: `${UID}/${GID}/a.jpg` })];
  assert.deepEqual(log.logChanges(back, rows, log.logbook(back, rows, {}, TODAY)), { save: [], drop: ["3"] });
  assert.deepEqual(log.logChanges(goal({ broken: true }), rows, []), { save: [], drop: [] });
  const same = goal({ value: 7 }), stored = [row("3", "2027-02-10"), row("6", "2027-03-10")];
  assert.deepEqual(log.logChanges(same, stored, log.logbook(same, stored, {}, TODAY)), { save: [], drop: [] }, "nothing to write twice");
});

test("the first day each value was reached", () => {
  assert.deepEqual(log.firstDays([5, 8, 10], [{ date: "2027-03-01", value: 8.2 }, { date: "2027-02-01", value: 5 }, { date: "2027-04-01", value: 6 }]), { 5: "2027-02-01", 8: "2027-03-01" });
});

test("a sentence is short and on one line; a photo is in the folder of its goal", () => {
  assert.equal(log.readNote("  Il a\nplu  toute la nuit "), "Il a plu toute la nuit");
  assert.equal(log.readNote("x".repeat(201)), null); assert.equal(log.readNote(3), null);
  assert.ok(log.isPhotoOf(`${UID}/${GID}/abc-1.jpg`, UID, GID));
  for (const path of [`${GID}/${GID}/a.jpg`, `${UID}/${UID}/a.jpg`, `${UID}/${GID}/../x.jpg`, `${UID}/${GID}/a.svg`, `${UID}/${GID}/b/a.jpg`, null]) assert.ok(!log.isPhotoOf(path, UID, GID), String(path));
});

test("the sky follows the pace, the season and the hour", () => {
  const early = goal({ value: 11 }), late = goal({ value: 1 }), at = (list, day = TODAY, hour = 12) => sky.weatherNow(list, day, hour);
  assert.ok(at([early]).cover < .1 && at([early]).aurora === 1); assert.ok(at([late]).cover > .9 && at([late]).aurora === 0);
  assert.ok(at([early, late]).cover > .4 && at([early, late]).cover < .6, "the range shares one sky");
  assert.equal(at([goal({ value: 12 })]).cover, 0, "clear at the summit"); assert.ok(at([]).cover < .2);
  assert.ok(sky.seasonOn("2027-01-15").snow > .9 && sky.seasonOn("2027-07-20").snow === 0 && sky.seasonOn("2027-10-15").autumn === 1);
  for (let day = "2027-01-01", before = sky.seasonOn("2026-12-31"); day < "2028-01-02";) {
    const now = sky.seasonOn(day); assert.ok(Math.abs(now.snow - before.snow) < .06 && Math.abs(now.autumn - before.autumn) < .06 && now.snow >= 0 && now.snow <= 1, `no jump on ${day}`);
    before = now; day = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  }
  const word = (cover, hour, snow = 0) => sky.skyWord({ hour: 12, cover, snow, autumn: 0, aurora: 0 }, hour);
  assert.deepEqual([word(0, 12), word(0, 23), word(0, 8), word(0, null), word(.4, 12), word(.4, 2), word(.95, 12), word(.95, 12, 1)].map((s) => s.word), ["blue", "night", "clear", "clear", "clouds", "clouds", "covered", "snowing"]);
  for (const [cover, hour, snow] of [[0, 12], [0, 23], [.4, 12], [.4, 2], [.9, 12], [.9, 1, 1]]) assert.ok(ICON_NAMES.includes(word(cover, hour, snow).icon));
});

test("the film goes from the start to the summit without a break, its hours only forward", () => {
  const twelve = goal({ kind: "steps", steps: steps(...Array(12).fill(true)) });
  for (const [one, ends] of [[goal(), "so far"], [goal({ value: 7 }), "so far"], [goal({ value: 12 }), "summit"], [twelve, "summit"]]) {
    const pages = log.logbook(one, [], {}, TODAY), scenes = film.filmOf(pages, { share: one.value / 12, on: TODAY, weather: sky.weatherNow([one], TODAY, 12) });
    const total = scenes.reduce((sum, scene) => sum + scene.seconds, 0);
    assert.ok(total >= 10 && total < 75, `${total} s`); assert.equal(scenes[0].caption.kind, "title"); assert.equal(scenes.at(-1).caption.kind, "end");
    scenes.forEach((scene, i) => {
      assert.ok(scene.to.weather.hour >= scene.from.weather.hour - .02, "forward"); assert.ok(scene.to.share >= scene.from.share - 1e-9, "never down");
      if (i) assert.equal(scene.from, scenes[i - 1].to);
      for (const u of [0, .5, 1]) for (const value of Object.values(film.shotAt(scene, u)).filter((v) => typeof v === "number")) assert.ok(Number.isFinite(value));
      assert.ok(film.shotAt(scene, .7).weather.hour < 24);
    });
    assert.equal(scenes.some((scene) => scene.caption.kind === "page" && log.isTop(scene.caption.page)), ends === "summit");
    const lengths = film.chapterSeconds(scenes); assert.equal(lengths.length, pages.length + (ends === "summit" ? 0 : 1)); assert.ok(lengths.every((seconds) => seconds > 0));
    assert.deepEqual(film.chapterSeen(scenes, lengths, scenes.length - 1, 99).map((seen) => Math.round(seen * 1e6) / 1e6), lengths.map(() => 1));
  }
  assert.deepEqual(film.walkAt({ share: 0, on: "2027-01-01" }, { share: .5, on: "2027-01-31" }, 1), { share: .5, on: "2027-01-31" });
});

test("sentences are sealed for their page alone, and stay readable without a key", () => {
  const before = process.env.NOTES_ENCRYPTION_KEY, server = sourceLoader()("src/lib/goals-log-data.ts");
  try {
    process.env.NOTES_ENCRYPTION_KEY = ""; assert.deepEqual(server.sealGoalNote("Bonjour", UID, GID, "3"), { note: "Bonjour", secret: null });
    process.env.NOTES_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const sealed = server.sealGoalNote("Bonjour", UID, GID, "3"); assert.equal(sealed.note, ""); assert.ok(!sealed.secret.includes("Bonjour"));
    assert.ok(server.sealGoalNote("é".repeat(200), UID, GID, "3").secret.length <= 2000, "fits the column"); assert.deepEqual(server.sealGoalNote("", UID, GID, "3"), { note: "", secret: null });
  } finally { if (before === undefined) delete process.env.NOTES_ENCRYPTION_KEY; else process.env.NOTES_ENCRYPTION_KEY = before; }
});

test("the database keeps pages and photos to their owner", () => {
  const sql = readFileSync("supabase/migrations/0046_goal_pages.sql", "utf8");
  assert.match(sql, /goal_pages enable row level security/); assert.match(sql, /as restrictive for all/); assert.match(sql, /on delete cascade/);
  assert.match(sql, /'goal-photos', 'goal-photos', false/); assert.match(sql, /storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/g);
  assert.ok(sql.includes(`char_length(note) <= ${log.MAX_NOTE}`));
});
