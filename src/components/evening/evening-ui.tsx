"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { formatMoney, isCurrency } from "@/lib/budget";
import type { EveningFacts, FactKind } from "@/lib/evening";
import { Icon, type IconName } from "@/components/ui/icon";

/** One colour per rating, from hard (rose) to great (amber); the same in both themes. */
export const RATING_COLORS: Record<number, string> = { 1: "#fb7185", 2: "#fb923c", 3: "#94a3b8", 4: "#34d399", 5: "#fbbf24" };
const FACES: Record<number, IconName> = { 1: "smiley-sad", 2: "smiley-nervous", 3: "smiley-meh", 4: "smiley", 5: "smiley-sticker" };

export const ratingStyle = (rating: number | null) => (rating ? { ["--r" as string]: RATING_COLORS[rating] } : {}) as CSSProperties;

export function Face({ rating, size = 28 }: { rating: number; size?: number }) {
  return <Icon name={FACES[rating]} size={size} />;
}

const ICONS: Record<FactKind, IconName> = { water: "drop", habits: "check-circle", mood: "smiley", sport: "barbell", meals: "fork-knife", spent: "wallet" };

export function KindIcon({ kind, size = 20 }: { kind: FactKind; size?: number }) {
  return <Icon name={ICONS[kind]} size={size} />;
}

export function MoonGlyph({ size = 26, className }: { size?: number; className?: string }) {
  return <Icon name="moon-stars" size={size} color="#fde68a" className={className} />;
}

export function SunGlyph({ size = 20 }: { size?: number }) {
  return <Icon name="sun" size={size} />;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} aria-label={label} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface transition hover:bg-surface-muted" data-evening-back>
    <Icon name="caret-left" size={16} className="rtl:rotate-180" />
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
