import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const stats = sourceLoader()("src/lib/strength-stats.ts");
// Wednesday 16 December 2026.
const now = new Date(2026, 11, 16, 12);
const groups = { push: ["Pectoraux", "Triceps"], pull: ["Dos", "Biceps"], legs: ["Quadriceps", "Ischio-jambiers"] };

test("next session follows the rotation", () => {
  const workouts = [{ template_id: "pull", workout_date: "2026-12-10", muscle_groups: ["Dos", "Biceps"] }];
  assert.equal(stats.suggestNextTemplate(["push", "pull", "legs"], workouts, groups, now), "legs");
});

test("next session skips one whose muscles were worked yesterday", () => {
  // Legs then push in rotation order, but chest was trained yesterday in a free session.
  const workouts = [
    { template_id: "legs", workout_date: "2026-12-08", muscle_groups: [] },
    { template_id: null, workout_date: "2026-12-15", muscle_groups: ["Pectoraux"] },
  ];
  assert.equal(stats.suggestNextTemplate(["push", "pull", "legs"], workouts, groups, now), "pull");
});

test("when every session is recovering, the rotation still answers", () => {
  const workouts = [{ template_id: null, workout_date: "2026-12-16", muscle_groups: ["Pectoraux", "Dos", "Quadriceps"] }];
  assert.equal(stats.suggestNextTemplate(["push", "pull", "legs"], workouts, groups, now), "push");
});
