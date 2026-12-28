import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { MODULES, TOURS, FOCUS, moduleFor, sanitizeOnboarding, mergeOnboarding, orderedFirstSteps, FIRST_STEPS } = load("src/lib/onboarding.ts");
const { guideFr, guideEn, guideAr } = load("src/lib/i18n/modules/guide.ts");

test("a tour only on a module's own page", () => {
  assert.equal(moduleFor("/sport"), "sport");
  assert.equal(moduleFor("/humeur/"), "humeur");
  assert.equal(moduleFor("/sport/exercises"), null, "not on sub-pages");
  assert.equal(moduleFor("/profil/guide"), null);
  assert.equal(moduleFor("/login"), null);
});

test("every tour step and every module has its text in the three languages", () => {
  for (const [name, dict] of [["fr", guideFr], ["en", guideEn], ["ar", guideAr]]) {
    for (const mod of MODULES) {
      for (const step of TOURS[mod].steps) {
        assert.ok(dict.tours[mod]?.[step.key]?.title && dict.tours[mod][step.key].body, `${name} ${mod}.${step.key}`);
      }
      assert.ok(dict.page.modules[mod].name && dict.page.modules[mod].tip3, `${name} tips ${mod}`);
    }
    for (const key of FOCUS) assert.ok(dict.welcome.focus[key].title, `${name} focus ${key}`);
    for (const step of FIRST_STEPS) assert.ok(dict.steps.items[step.key], `${name} step ${step.key}`);
  }
});

test("tour targets exist in the code", () => {
  const sources = ["src/components/dashboard/home-view.tsx", "src/components/dashboard/home-week.tsx", "src/components/dashboard/sky-hero.tsx", "src/components/quick-add-menu.tsx", "src/components/onboarding/first-steps.tsx", "src/components/mood/mood-checkin.tsx", "src/components/nutrition-tabs.tsx", "src/components/nutrition/nutrition-today.tsx", "src/app/(app)/profil/page.tsx", "src/components/goals/mountains.tsx", "src/components/goals/goals-view.tsx"].map((file) => readFileSync(file, "utf8")).join("\n");
  for (const attr of ["data-home-sky", "data-quick-add", "data-home-now", "data-home-week", "data-first-steps", "data-mood-levels", "data-mood-tags", "data-nutrition-tabs", "data-meal-add", "data-calorie-hero", "data-profile-links", "data-profile-guide", "data-goals-stage", "data-goal-new", "data-goals-list", "data-goals-empty"]) {
    assert.ok(sources.includes(attr), attr);
  }
});

test("stored values are cleaned, and merging keeps anything seen", () => {
  assert.deepEqual(sanitizeOnboarding(null), {});
  assert.deepEqual(sanitizeOnboarding("x"), {});
  assert.deepEqual(sanitizeOnboarding({ welcome: "nope", tours: { sport: "2026-12-01", hack: "2026-12-01", habits: 3 }, focus: ["sport", "evil"], stepsHidden: "yes" }), { tours: { sport: "2026-12-01" }, focus: ["sport"] });
  const merged = mergeOnboarding({ tours: { sport: "2026-12-02" } }, { welcome: "2026-12-01", tours: { habits: "2026-12-01" }, stepsHidden: true });
  assert.deepEqual(merged, { welcome: "2026-12-01", tours: { habits: "2026-12-01", sport: "2026-12-02" }, stepsHidden: true });
});

test("chosen modules come first", () => {
  assert.deepEqual(orderedFirstSteps(["sommeil", "sport"]).map((s) => s.key).slice(0, 2), ["sleep", "workout"]);
  assert.equal(orderedFirstSteps().length, 6);
});
