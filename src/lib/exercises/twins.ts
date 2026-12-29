import type { LibraryExercise } from "./types";
import { searchText } from "./search";

/** Small words that never tell two exercises apart. */
const SMALL = new Set(["de", "du", "des", "la", "le", "les", "l", "d", "a", "au", "aux", "en", "avec", "sur", "et", "the", "with", "to", "of", "on"]);

/** The words of a name without accents, plural or feminine: "Élévations latérales" and "elevation lateral" give the same ones. */
export function exerciseWords(name: string) {
  return [...new Set(searchText(name).split(/[^\p{L}\p{N}]+/u).filter((word) => word && !SMALL.has(word)).map((word) => word.length > 3 ? word.replace(/[sx]$/, "").replace(/e$/, "") : word))];
}

/** The same word, or a long one with a single letter wrong. */
function sameWord(a: string, b: string) {
  if (a === b) return true;
  // One letter apart, and yet opposite movements.
  if (/^a[bd]du[ck]/.test(a) && /^a[bd]du[ck]/.test(b)) return false;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let start = 0; while (start < a.length && a[start] === b[start]) start++;
  let end = 0; while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  return Math.max(a.length, b.length) - start - end <= 1;
}

/** From 0 (nothing in common) to 1 (the same words, in any order). */
export function nameLikeness(a: string, b: string) {
  const one = exerciseWords(a), two = exerciseWords(b);
  if (!one.length || !two.length) return 0;
  const shared = one.filter((word) => two.some((other) => sameWord(word, other))).length, back = two.filter((word) => one.some((other) => sameWord(word, other))).length;
  return (shared + back) / (one.length + two.length);
}
const likeness = (name: string, item: LibraryExercise) => Math.max(...[...new Set([item.name, item.storedName, ...item.searchNames])].map((other) => nameLikeness(name, other)));

/** The exercise of the app that says the same thing as this name, whatever the accents, the plural or the word order. */
export function twinOf(name: string, library: LibraryExercise[]) {
  return library.find((item) => item.origin === "builtin" && item.discipline === "musculation" && likeness(name, item) === 1) ?? null;
}

/** The exercises this one could be merged into, the most alike first; `search` narrows them. */
export function mergeTargets(name: string, muscle: string, targets: LibraryExercise[], search: string, limit = 5) {
  const words = searchText(search).split(/\s+/).filter(Boolean);
  return targets
    .map((item) => ({ item, score: likeness(name, item) + (item.primary.includes(muscle) ? .1 : 0) }))
    .filter(({ item, score }) => words.length ? words.every((word) => searchText([item.name, ...item.searchNames].join(" ")).includes(word)) : score >= .5)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit).map(({ item }) => item);
}
