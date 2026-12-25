import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const progress = sourceLoader()("src/lib/strength-progress.ts");
// Saturday 21 November 2026.
const now = new Date(2026, 10, 21, 12);

test("records are sessions that beat every earlier top load, never the first one", () => {
  const sessions = [["2026-10-01", 60], ["2026-10-08", 60], ["2026-10-15", 62.5], ["2026-10-22", 62.5], ["2026-11-05", 65]].map(([date, topWeight]) => ({ date, topWeight, est1RM: 0 }));
  assert.deepEqual(progress.recordDates(sessions), ["2026-10-15", "2026-11-05"]);
  assert.deepEqual(progress.recordDates([{ date: "2026-11-01", topWeight: 0, est1RM: 0 }, { date: "2026-11-02", topWeight: 10, est1RM: 0 }]), [], "bodyweight then a first load is not a record");
});

test("regularity covers twelve weeks ending this week and counts goal weeks", () => {
  const result = progress.regularity(["2026-11-16", "2026-11-18", "2026-11-20", "2026-11-10", "2026-08-31"], 3, now);
  assert.equal(result.weeks.length, 12);
  assert.equal(result.weeks[11].start, "2026-11-16");
  assert.equal(result.weeks[0].start, "2026-08-31");
  assert.equal(result.total, 5);
  assert.equal(result.goalWeeks, 1);
  assert.ok(result.weeks[11].days[6].future);
  assert.equal(result.streak, 1, "this week reached the goal");
  const steady = progress.regularity(["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-17"], 3, now);
  assert.equal(steady.streak, 2, "this week not reached yet: the streak ends last week");
  assert.equal(steady.average, 0.5);
});
