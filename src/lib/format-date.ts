import { parseISO } from "date-fns";
import type { Language } from "@/lib/language";

export function formatLocalizedDate(date: string | Date, language: Language, options: Intl.DateTimeFormatOptions) {
  const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
  return new Intl.DateTimeFormat(locale, options).format(typeof date === "string" ? parseISO(date) : date);
}

/** A number written the way the language writes it ("4,5" in French, "4.5" in English), at most `digits` decimals. */
export function formatLocalizedNumber(value: number, language: Language, digits = 1, minimumDigits = 0) {
  const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
  return new Intl.NumberFormat(locale, { minimumFractionDigits: minimumDigits, maximumFractionDigits: digits, numberingSystem: "latn" }).format(value);
}
