import { dictionaries, type Dictionary } from "./dictionary";
import type { Language } from "@/lib/language";

export type Vars = Record<string, string | number>;

function resolve(dict: Dictionary, path: string): unknown {
  return path.split(".").reduce<unknown>((node, key) => {
    if (node && typeof node === "object" && key in node) return (node as Record<string, unknown>)[key];
    return undefined;
  }, dict);
}

const decimalFormats = new Map<Language, Intl.NumberFormat>();

/** A number in a sentence: whole numbers as they are, decimals with the language's separator ("4,5" in French). */
function formatVar(language: Language, value: string | number): string {
  if (typeof value !== "number" || !Number.isFinite(value) || Number.isInteger(value)) return String(value);
  let format = decimalFormats.get(language);
  if (!format) {
    const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false, numberingSystem: "latn" });
    decimalFormats.set(language, format);
  }
  return format.format(value);
}

function interpolate(language: Language, text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? formatVar(language, vars[key]) : match));
}

/** Looks up a dot path (e.g. "nav.habits") in the given locale and fills in {placeholders}. */
export function translate(language: Language, path: string, vars?: Vars): string {
  const value = resolve(dictionaries[language], path) ?? resolve(dictionaries.fr, path);
  return typeof value === "string" ? interpolate(language, value, vars) : path;
}
