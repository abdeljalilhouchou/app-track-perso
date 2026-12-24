import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { sourceLoader } from "./test-source-loader.mjs";
import { upToDate } from "./build-icons.mjs";

const load = sourceLoader();
const { ICON_NAMES } = load("src/lib/icon-names.ts");
const { EMOJIS_WITH_ICON, iconOfEmoji, splitEmojis } = load("src/lib/emoji-icons.ts");

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const emojisOf = (text) => text.match(/\p{Extended_Pictographic}\u{FE0F}?/gu) ?? [];

test("the icon file and the list of names match the script that writes them", () => {
  assert.ok(upToDate(), "run node scripts/build-icons.mjs");
});

test("every emoji of the map leads to an icon that exists", () => {
  for (const emoji of EMOJIS_WITH_ICON) assert.ok(ICON_NAMES.includes(iconOfEmoji(emoji)), emoji);
});

test("every icon offered for a habit, a category, a badge, a moment and a mood is drawn", () => {
  const sources = ["src/lib/habit-categories.ts", "src/lib/gamification.ts", "src/lib/new-year.ts", "src/lib/dashboard.ts", "src/components/mood/mood-scale.ts",
    "src/components/habits/habit-sheet.tsx", "src/components/habits/habits-view.tsx", "src/components/habits/habits-progress.tsx", "src/components/ui/callout.tsx"];
  for (const file of sources) for (const emoji of emojisOf(readFileSync(file, "utf8"))) assert.ok(iconOfEmoji(emoji), `${file}: ${emoji}`);
});

test("an emoji is found with or without its colour mark or skin tone, and an unknown one is left alone", () => {
  assert.equal(iconOfEmoji("✍️"), "pencil-line");
  assert.equal(iconOfEmoji("✍"), "pencil-line");
  assert.equal(iconOfEmoji("🏃🏽"), "person-simple-run");
  assert.equal(iconOfEmoji("🍗"), undefined);
  assert.equal(iconOfEmoji("constructor"), undefined);
  assert.equal(iconOfEmoji(null), undefined);
});

test("a sentence is cut into words and icons without losing a character", () => {
  assert.deepEqual(splitEmojis("⚖️ Poids"), [{ icon: "scales", emoji: "⚖️" }, " Poids"]);
  assert.deepEqual(splitEmojis("rien ici"), ["rien ici"]);
  for (const text of ["Séance ajoutée ✓", " · 🔥 3 semaines d'affilée", "🏃🏽💧", "🏃‍♂️ entier", "🍗 et ☕"]) {
    assert.equal(splitEmojis(text).map((part) => typeof part === "string" ? part : part.emoji).join(""), text);
  }
  assert.equal(splitEmojis("🏃‍♂️ entier").length, 1, "an emoji made of several is never cut in two");
});

test("no screen puts an icon inside a string of text", () => {
  for (const file of files("src").filter((name) => name.endsWith(".tsx"))) assert.ok(!readFileSync(file, "utf8").includes("$<Icon"), file);
});
