import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { lookOf, splitMessage } = load("src/lib/toast-look.ts");
const { ICON_NAMES } = load("src/lib/icon-names.ts");
const { streakLine } = load("src/components/habits/streak-line.ts");
const { waterLook } = load("src/components/toast/water-look.ts");
const { translate } = load("src/lib/i18n/translate.ts");
const fr = (key, vars) => translate("fr", key, vars);

test("a message wears the icon and colour of the page it comes from", () => {
  assert.equal(lookOf("success", "/habits").color, "var(--habit)");
  assert.equal(lookOf("success", "/habits/123").icon, "check-circle");
  assert.equal(lookOf("success", "/habitsish").icon, "check");
  assert.equal(lookOf("success", null).icon, "check");
  assert.equal(lookOf("error", "/habits").color, "var(--danger)");
  for (const page of ["habits", "nutrition", "sport", "humeur", "journal", "sommeil", "budget", "notes", "bilan", "profil", "objectifs"]) for (const kind of ["success", "error", "warning", "info"]) assert.ok(ICON_NAMES.includes(lookOf(kind, `/${page}`).icon), `${page} ${kind}`);
});

test("a message in two parts reads on two lines", () => {
  assert.deepEqual({ ...splitMessage("Enregistré · envoyé plus tard") }, { first: "Enregistré", second: "Envoyé plus tard" });
  assert.deepEqual({ ...splitMessage("Repas supprimé") }, { first: "Repas supprimé" });
});

test("the streak is said in days or in weeks", () => {
  assert.equal(streakLine(fr, 1, false), "Validée · premier jour de la série");
  assert.equal(streakLine(fr, 4, false), "Validée · 4 jours de suite");
  assert.equal(streakLine(fr, 3, true), "Validée · 3 semaines de suite");
  assert.equal(streakLine(fr, 1, true), "Validée");
});

test("a glass of water fills its ring up to the goal", () => {
  const look = waterLook(fr, "fr", 1000, 1250, 2000);
  assert.deepEqual([...look.ring], [0.5, 0.625]);
  assert.equal(look.detail, "1,25 L sur 2 L");
  assert.equal(waterLook(fr, "fr", 1900, 2150, 2000).detail, "Objectif de 2 L atteint");
  assert.equal(waterLook(fr, "fr", 0, 250, 0).ring, undefined);
});
