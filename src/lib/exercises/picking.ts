import { exerciseKey } from "@/lib/strength";
import type { Language } from "@/lib/language";
import { baseCatalog } from "./catalog";
import { searchText } from "./search";

/** An exercise that can be added to a session. `alias` is its name in the person's language, `words` what the search reads. */
export type PickableExercise = { name: string; muscle: string; alias?: string; words?: string };

/** The person's own list, completed with the exercises of the app: they can be found without being imported first. */
export function pickableExercises(own: PickableExercise[], language: Language): PickableExercise[] {
  const base = new Map(baseCatalog(language).map((item) => [exerciseKey(item.storedName), item]));
  const named = (item: PickableExercise): PickableExercise => {
    const known = base.get(exerciseKey(item.name));
    if (!known) return item;
    return { ...item, ...(known.name === item.name ? {} : { alias: known.name }), words: searchText([...new Set([item.name, ...known.searchNames])].join(" ")) };
  };
  const mine = new Set(own.map((item) => exerciseKey(item.name)));
  return [...own, ...[...base.values()].filter((item) => !mine.has(exerciseKey(item.storedName))).map((item) => ({ name: item.storedName, muscle: item.primary[0] }))].map(named);
}

/** Every word typed must be there, in any order and without accents; names starting with the search come first. */
export function findExercises(catalog: PickableExercise[], search: string, excluded: string[] = [], limit = 8) {
  const query = searchText(search), words = query.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = (item: PickableExercise) => { const names = [item.alias ?? item.name, item.name].map(searchText); return names.some((name) => name.startsWith(query)) ? 0 : names.some((name) => name.includes(query)) ? 1 : 2; };
  return catalog
    .filter((item) => { const text = item.words ?? searchText(item.name); return words.every((word) => text.includes(word)) && !excluded.includes(exerciseKey(item.name)); })
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit).map(({ item }) => item);
}
