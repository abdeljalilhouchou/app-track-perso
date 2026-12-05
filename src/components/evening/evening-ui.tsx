"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { formatMoney, isCurrency } from "@/lib/budget";
import type { EveningFacts, FactKind } from "@/lib/evening";

/** One colour per rating, from hard (rose) to great (amber); the same in both themes. */
export const RATING_COLORS: Record<number, string> = { 1: "#fb7185", 2: "#fb923c", 3: "#94a3b8", 4: "#34d399", 5: "#fbbf24" };
const MOUTHS: Record<number, string> = { 1: "M8 16.5c2-2 6-2 8 0", 2: "M8.5 16c2-1 5-1 7 0", 3: "M8.5 15.5h7", 4: "M8.5 14.5c2 1.6 5 1.6 7 0", 5: "M8 14c2 3 6 3 8 0" };

export const ratingStyle = (rating: number | null) => (rating ? { ["--r" as string]: RATING_COLORS[rating] } : {}) as CSSProperties;

export function Face({ rating, size = 28 }: { rating: number; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="9.5" /><path d={MOUTHS[rating]} /><path d="M9 9.5h.01M15 9.5h.01" strokeWidth={2.8} />
  </svg>;
}

const ICONS: Record<FactKind, string> = {
  water: "M12 3.5c3 3.6 6 7 6 10.2a6 6 0 0 1-12 0C6 10.5 9 7.1 12 3.5z",
  habits: "M20 12a8 8 0 1 1-4-6.9M20 5l-8 8-3-3",
  mood: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9 14c1.6 1.6 4.4 1.6 6 0M9.5 10h.01M14.5 10h.01",
  sport: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  meals: "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10",
  spent: "M3 7h18v10H3zM3 11h18M7 15h3",
};

export function KindIcon({ kind, size = 20 }: { kind: FactKind; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[kind]} /></svg>;
}

export function MoonGlyph({ size = 26, className }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}><path d="M16 5a8 8 0 1 0 3 12 6.5 6.5 0 0 1-3-12z" fill="#fde68a" /></svg>;
}

export function SunGlyph({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} aria-label={label} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface transition hover:bg-surface-muted" data-evening-back>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
  </Link>;
}

/** The label and value of one module's figure, written for the person. */
export function useFactText() {
  const { t, language } = useLanguage();
  const f = (key: string, vars?: Record<string, string | number>) => t(`evening.facts.${key}`, vars);
  const number = (value: number, digits = 1) => new Intl.NumberFormat(language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: digits, numberingSystem: "latn" }).format(value);
  return (kind: FactKind, facts: EveningFacts): { label: string; value: string } => {
    switch (kind) {
      case "water": return { label: f("water"), value: f("waterValue", { done: number(facts.water!.ml / 1000), goal: number(facts.water!.goal / 1000) }) };
      case "habits": return { label: f("habits"), value: f("habitsValue", { done: facts.habits!.done, total: facts.habits!.total }) };
      case "mood": return { label: f("mood"), value: t(`evening.rating.labels.${facts.mood!.score}`) };
      case "sport": {
        const s = facts.sport!;
        return { label: s.count > 1 ? f("sportMore", { name: s.name, count: s.count - 1 }) : s.name || f("sport"), value: f("minutes", { count: s.minutes }) };
      }
      case "meals": return { label: f("meals"), value: facts.meals!.count === 1 ? f("mealsOne") : f("mealsMany", { count: facts.meals!.count }) };
      case "spent": {
        const s = facts.spent!;
        const names = s.categories.map((category) => t(`budget.categories.${category}`)).join(", ");
        return { label: names || f("spent"), value: formatMoney(-s.amount, isCurrency(s.currency) ? s.currency : "MAD", language, { decimals: false }) };
      }
    }
  };
}

const noop = () => () => {};
/** "21:34" in the phone's own time zone; empty until the page runs on the phone. */
export function useClock(iso: string | null) {
  return useSyncExternalStore(noop, () => (iso ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : ""), () => "");
}

/** The hour on the phone (null on the server, so the first render matches). */
export function useHour() {
  return useSyncExternalStore(noop, () => new Date().getHours(), () => null);
}

/** "samedi 5 décembre", in the person's language. */
export function useLongDay() {
  const { language } = useLanguage();
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR";
  return (day: string, options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
    day ? new Intl.DateTimeFormat(locale, { ...options, numberingSystem: "latn" }).format(new Date(`${day}T12:00:00`)) : "";
}
