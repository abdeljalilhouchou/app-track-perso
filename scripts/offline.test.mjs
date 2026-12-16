import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const o = sourceLoader()("src/lib/offline/outbox-core.ts");
let n = 0;
const add = (list, entry) => o.addEntry(list, entry, `e${++n}`, 1000 + n);

test("a habit ticked twice offline cancels out", () => {
  let list = add([], { kind: "habit", habitId: "h1", date: "2026-11-28" });
  list = add(list, { kind: "habit", habitId: "h2", date: "2026-11-28" });
  assert.equal(list.length, 2);
  assert.deepEqual([...o.pendingHabits(list)], ["h1:2026-11-28", "h2:2026-11-28"]);
  list = add(list, { kind: "habit", habitId: "h1", date: "2026-11-28" });
  assert.deepEqual([...o.pendingHabits(list)], ["h2:2026-11-28"]);
  list = add(list, { kind: "habit", habitId: "h1", date: "2026-11-27" });
  assert.equal(list.length, 2, "another day is another entry");
});

test("water adds up per day, and disappears at zero", () => {
  let list = add([], { kind: "water", date: "2026-11-28", ml: 250 });
  list = add(list, { kind: "water", date: "2026-11-28", ml: 250 });
  assert.equal(list.length, 1);
  assert.equal(o.pendingWater(list, "2026-11-28"), 500);
  list = add(list, { kind: "water", date: "2026-11-29", ml: 250 });
  assert.equal(o.pendingWater(list, "2026-11-28"), 500);
  list = add(list, { kind: "water", date: "2026-11-28", ml: -500 });
  assert.equal(o.pendingWater(list, "2026-11-28"), 0);
  assert.equal(list.length, 1);
});

test("the last mood and the last night of a day replace the earlier ones", () => {
  let list = add([], { kind: "mood", date: "2026-11-28", fields: { mood_score: "2" } });
  list = add(list, { kind: "mood", date: "2026-11-28", fields: { mood_score: "4" } });
  assert.equal(list.length, 1);
  assert.equal(list[0].fields.mood_score, "4");
  const night = { wakeDate: "2026-11-28", bedtime: "23:30", wakeTime: "07:00", quality: 3, tags: [] };
  list = add(list, { kind: "sleep", input: night });
  list = add(list, { kind: "sleep", input: { ...night, quality: 5 } });
  assert.equal(list.length, 2);
  assert.equal(list[1].input.quality, 5);
});

test("only well-formed entries are read back", () => {
  const good = { id: "a", at: 1, kind: "habit", habitId: "h", date: "2026-11-28" };
  assert.deepEqual(o.parseOutbox([good, { id: "b", at: 2, kind: "habit", date: "nope" }, { kind: "rocket" }, null, "x"]), [good]);
  assert.deepEqual(o.parseOutbox("not a list"), []);
});

test("sending: in order, stops when the network drops, drops what the server refuses", async () => {
  let list = add([], { kind: "habit", habitId: "h1", date: "2026-11-28" });
  list = add(list, { kind: "water", date: "2026-11-28", ml: 250 });
  list = add(list, { kind: "mood", date: "2026-11-28", fields: {} });
  list = add(list, { kind: "habit", habitId: "h2", date: "2026-11-28" });
  const seen = [];
  const answers = { habit: "sent", water: "rejected", mood: "offline" };
  const result = await o.flushEntries(list, async (entry) => { seen.push(entry.kind); return answers[entry.kind]; });
  assert.deepEqual(seen, ["habit", "water", "mood"]);
  assert.deepEqual([result.sent, result.rejected, result.offline], [1, 1, true]);
  assert.deepEqual(result.left.map((e) => e.kind), ["mood", "habit"], "the rest waits");
  const thrown = await o.flushEntries(result.left, async () => { throw new TypeError("Failed to fetch"); });
  assert.equal(thrown.offline, true);
  assert.equal(thrown.left.length, 2);
  const all = await o.flushEntries(result.left, async () => "sent");
  assert.deepEqual([all.sent, all.left.length, all.offline], [2, 0, false]);
});

test("a strength session finished offline is kept and survives a reload", () => {
  const input = { name: "Push", date: "2026-12-16", templateId: null, muscleGroups: [], durationMinutes: 55, intensity: 3, notes: "", exercises: [{ name: "Développé couché", muscle: "Pectoraux", sets: [{ reps: 8, weight: 60 }] }] };
  const list = add([], { kind: "strength", input });
  assert.equal(list.length, 1);
  assert.deepEqual(o.parseOutbox(JSON.parse(JSON.stringify(list))), list);
  assert.deepEqual(o.parseOutbox([{ id: "x", at: 1, kind: "strength", input: { date: "bad", exercises: [] } }]), []);
});
