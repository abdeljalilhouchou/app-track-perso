import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { compareWeeks, exerciseRecords, weekBalance } = load("src/lib/calisthenics/insights.ts");

const now = new Date(2026, 10, 18, 12); // Wednesday; the week starts Monday 16 Nov
const workout = (id, workout_date, duration_minutes = 40) => ({ id, user_id: "u", workout_date, activity: id, duration_minutes, intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "calisthenics", created_at: `${workout_date}T18:00:00Z` });
const set = (id, workout_id, exercise_id, values) => ({ id, user_id: "u", workout_id, exercise_id, exercise_name: exercise_id, exercise_position: 0, set_number: 1, reps: null, hold_seconds: null, assistance_kg: null, added_weight_kg: null, variation: "", notes: null, created_at: "x", ...values });

test("this week is compared with the whole previous week, reps and holds apart", () => {
  const workouts = [workout("a", "2026-11-17", 45), workout("b", "2026-11-12", 30), workout("c", "2026-11-03", 99)];
  const sets = [set("1", "a", "pompes", { reps: 20 }), set("2", "a", "gainage", { hold_seconds: 60 }), set("3", "b", "pompes", { reps: 15 })];
  const { current, previous } = compareWeeks(workouts, sets, now);
  assert.deepEqual(current, { sessions: 1, minutes: 45, reps: 20, holdSeconds: 60 });
  assert.deepEqual(previous, { sessions: 1, minutes: 30, reps: 15, holdSeconds: 0 });
});

test("a record is the best single set, dated by when it was first reached", () => {
  const workouts = [workout("old", "2026-10-01"), workout("tie", "2026-11-01"), workout("new", "2026-11-17")];
  const sets = [
    set("1", "old", "tractions", { reps: 10 }), set("2", "tie", "tractions", { reps: 10 }),
    set("3", "new", "gainage", { hold_seconds: 90 }), set("4", "old", "gainage", { hold_seconds: 60 }),
  ];
  const records = exerciseRecords(workouts, sets, now);
  const pull = records.find((record) => record.key === "tractions");
  assert.equal(pull.value, 10);
  assert.equal(pull.date, "2026-10-01", "an equal later result keeps the first date");
  assert.equal(pull.isNew, false);
  const plank = records.find((record) => record.key === "gainage");
  assert.deepEqual([plank.kind, plank.value, plank.isNew], ["hold", 90, true]);
  assert.equal(records[0].key, "gainage", "newest record first");
});

test("the balance counts this week's sets per category and names an untrained one", () => {
  const workouts = [workout("a", "2026-11-17"), workout("old", "2026-11-05")];
  const category = { pompes: "push", tractions: "pull", gainage: "core", squat: "legs" };
  const sets = [set("1", "a", "pompes", { reps: 10 }), set("2", "a", "pompes", { reps: 10 }), set("3", "a", "tractions", { reps: 5 }), set("4", "a", "gainage", { hold_seconds: 30 }), set("5", "old", "squat", { reps: 20 })];
  const balance = weekBalance(workouts, sets, (row) => category[row.exercise_id], now);
  assert.deepEqual(balance.counts, { push: 2, pull: 1, legs: 0, core: 1 });
  assert.deepEqual(balance.lagging, ["legs"]);
  assert.equal(balance.max, 2);
  assert.deepEqual(weekBalance([], [], () => undefined, now).lagging, [], "nothing trained, nothing flagged");
});

const skills = load("src/lib/calisthenics/skills.ts");
const hold = (logged_on, step_index, hold_seconds) => ({ logged_on, step_index, hold_seconds, reps: null });
const skillWith = (current_step, logs, extra = {}) => ({ skill_key: "custom", current_step, progression_steps: ["a", "b", "c"], step_goals: [30, 20, 10], measurement_type: "hold", logs, ...extra });

test("a step is mastered once its goal is reached on three different days", () => {
  const three = [hold("2026-11-01", 0, 30), hold("2026-11-03", 0, 31), hold("2026-11-05", 0, 45)];
  assert.deepEqual(skills.stepProgress(skillWith(1, three), 0), { goal: 30, best: 45, days: 3, mastered: true });
  assert.equal(skills.readyForNextStep(skillWith(1, three)), true);
  const weak = [hold("2026-11-01", 0, 2), hold("2026-11-03", 0, 2), hold("2026-11-05", 0, 29)];
  assert.equal(skills.readyForNextStep(skillWith(1, weak)), false, "three results under the goal do not count");
  const sameDay = [hold("2026-11-01", 0, 30), hold("2026-11-01", 0, 32), hold("2026-11-01", 0, 33)];
  assert.equal(skills.stepProgress(skillWith(1, sameDay), 0).days, 1, "one day counts once");
  assert.equal(skills.readyForNextStep(skillWith(2, three)), false, "results on another step do not count");
  assert.equal(skills.readyForNextStep(skillWith(3, three.map((log) => ({ ...log, step_index: 2 })))), false, "the last step has no next one");
});

test("the curve keeps the best result of each day, oldest first", () => {
  const logs = [hold("2026-11-05", 0, 20), hold("2026-11-01", 0, 12), hold("2026-11-05", 0, 25), hold("2026-11-02", 1, 99)];
  assert.deepEqual(skills.dailyBest(skillWith(1, logs), 0), [{ date: "2026-11-01", value: 12 }, { date: "2026-11-05", value: 25 }]);
});

test("every proposed skill has a goal and a full guide for each step, in each language", () => {
  const { SKILL_PRESETS, stepGuide } = load("src/lib/calisthenics/skill-presets.ts");
  for (const [key, preset] of Object.entries(SKILL_PRESETS)) {
    assert.notDeepEqual(new Set(skills.proposedGoals(key, preset.measure, 4)), new Set([skills.defaultGoal(preset.measure)]), key);
    for (const language of ["fr", "en", "ar"]) {
      assert.ok(preset.name[language] && preset.needs[language], key);
      assert.equal(preset.steps[language].length, preset.guides.length, key);
      preset.steps[language].forEach((step, index) => {
        const guide = stepGuide(key, index, step, language);
        assert.ok(guide?.how && guide.avoid && guide.help, `${key} ${index} ${language}`);
      });
    }
  }
  assert.equal(stepGuide("handstand", 0, "Mon étape", "fr"), null, "a renamed step has no guide");
  assert.equal(stepGuide("custom", 0, "Tuck", "fr"), null);
  assert.equal(stepGuide("constructor", 0, "Tuck", "fr"), null);
});

test("the ring counts mastered steps only", () => {
  assert.equal(skills.masteredSteps(skillWith(0, [])), 0, "nothing on day one");
  assert.equal(skills.masteredSteps(skillWith(1, [hold("2026-11-01", 0, 30)])), 0);
  assert.equal(skills.masteredSteps(skillWith(2, [])), 1);
  const last = ["01", "02", "03"].map((day) => hold(`2026-11-${day}`, 2, 10));
  assert.equal(skills.masteredSteps(skillWith(3, last)), 3, "all done");
});

test("step goals: the person's own, else the proposed ones", () => {
  assert.deepEqual(skills.skillGoals(skillWith(1, [])), [30, 20, 10]);
  assert.deepEqual(skills.skillGoals(skillWith(1, [], { step_goals: undefined })), [20, 20, 20], "before migration 0041");
  assert.deepEqual(skills.skillGoals(skillWith(1, [], { step_goals: [30] })), [20, 20, 20], "not one per step");
  assert.deepEqual(skills.proposedGoals("handstand", "hold", 4), [30, 45, 5, 15]);
  assert.deepEqual(skills.proposedGoals("handstand", "reps", 4), [5, 5, 5, 5], "another measure");
  assert.equal(skills.isGoal(501, "reps"), false);
  assert.equal(skills.isGoal(1.5, "hold"), false);
});
