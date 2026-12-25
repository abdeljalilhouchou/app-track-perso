"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { formatMoney, isCurrency } from "@/lib/budget";
import type { EveningFacts, FactKind } from "@/lib/evening";
import type { SkyEvent } from "@/lib/evening";
import { Icon, type IconName } from "@/components/ui/icon";

/** One colour per rating, from hard (rose) to great (amber); the same in both themes. */
export const RATING_COLORS: Record<number, string> = { 1: "#fb7185", 2: "#fb923c", 3: "#94a3b8", 4: "#34d399", 5: "#fbbf24" };
const FACES: Record<number, IconName> = { 1: "smiley-sad", 2: "smiley-nervous", 3: "smiley-meh", 4: "smiley", 5: "smiley-sticker" };

export const ratingStyle = (rating: number | null) => (rating ? { ["--r" as string]: RATING_COLORS[rating] } : {}) as CSSProperties;

export function Face({ rating, size = 28 }: { rating: number; size?: number }) {
  return <Icon name={FACES[rating]} size={size} />;
}

const ICONS: Record<SkyEvent["kind"], IconName> = { moment: "pencil-simple", water: "drop", habits: "check-circle", mood: "smiley", sport: "barbell", meals: "fork-knife", spent: "wallet" };

export function KindIcon({ kind, size = 20 }: { kind: SkyEvent["kind"]; size?: number }) {
  return <Icon name={ICONS[kind]} size={size} />;
}

export function MoonGlyph({ size = 26, className }: { size?: number; className?: string }) {
  return <Icon name="moon-stars" size={size} color="#fde68a" className={className} />;
}

export function SunGlyph({ size = 20 }: { size?: number }) {
  return <Icon name="sun" size={size} />;
}

const TABS = [["evening", "/journal"], ["notebook", "/journal/carnet"], ["year", "/journal/annee"]] as const;

/** The three pages of the journal. */
export function JournalTabs({ current }: { current: (typeof TABS)[number][0] }) {
  const { t } = useLanguage();
  return <nav aria-label={t("evening.tabs.label")} className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1" data-evening-tabs>
    {TABS.map(([key, href]) => <Link key={key} href={href} aria-current={key === current ? "page" : undefined} className="grid min-h-11 place-items-center truncate rounded-xl text-sm font-semibold text-foreground-muted transition-colors aria-[current]:bg-foreground aria-[current]:text-background" data-evening-tab={key}>{t(`evening.tabs.${key}`)}</Link>)}
  </nav>;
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
/** "21:34" in the phone's own time zone: only for what is drawn once the page runs on the phone. */
export const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** The hour and minutes on the phone, 21.5 for half past nine (null on the server, so the first render matches). */
export function useNow() {
  return useSyncExternalStore(noop, () => { const now = new Date(); return now.getHours() + now.getMinutes() / 60; }, () => null);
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
