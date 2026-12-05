"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setIntentionDone } from "@/lib/actions/evening";
import { useLocalToday } from "@/lib/offline/outbox";
import { addDays, currentStreak, EVENING_HOUR, MORNING_END_HOUR, morningIntention } from "@/lib/evening";
import type { EveningSummary } from "@/lib/evening-data";
import { MoonGlyph, SunGlyph, useHour } from "@/components/evening/evening-ui";

const LATER_KEY = "evening-intention-later";
const noop = () => () => {};

/**
 * The home tile of the Journal, by the phone's clock: in the morning yesterday's intention,
 * from 17:00 an invitation to close the day (or the sentence once it is written), otherwise a
 * quiet reminder of tonight.
 */
export function EveningTile({ summary }: { summary: EveningSummary }) {
  const { t } = useLanguage();
  const e = (key: string, vars?: Record<string, string | number>) => t(`evening.tile.${key}`, vars);
  const toast = useToast();
  const hour = useHour();
  const today = useLocalToday();
  const laterDay = useSyncExternalStore(noop, () => localStorage.getItem(LATER_KEY) ?? "", () => "");
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();
  if (hour === null || !today) return null;

  const yesterday = summary.recent.find((entry) => entry.entry_date === addDays(today, -1)) ?? null;
  const tonight = summary.recent.find((entry) => entry.entry_date === today) ?? null;
  const intention = morningIntention(yesterday);
  const streak = currentStreak(summary.days, today);
  const streakText = streak > 1 ? e("streak", { count: streak }) : streak === 1 ? e("streakOne") : e("plain");

  if (hour < MORNING_END_HOUR && intention && yesterday && !hidden && laterDay !== today) {
    const done = () => startTransition(async () => {
      const result = await setIntentionDone(yesterday.entry_date, true).catch(() => ({ error: "generic" }));
      if (result.error) { toast.error(t("evening.error")); return; }
      setHidden(true);
      toast.success(e("bravo"));
    });
    const later = () => { localStorage.setItem(LATER_KEY, today); setHidden(true); };
    return <section className="ev-morning space-y-2.5" data-home-tile="evening" data-evening-tile="morning">
      <div className="flex items-center gap-2.5"><span className="ev-sun"><SunGlyph /></span><p className="text-xs font-extrabold uppercase tracking-[.08em] text-[var(--ev-mood-ink)]">{e("morning")}</p></div>
      <p className="text-[17px] font-extrabold" dir="auto">{intention}</p>
      <div className="flex gap-2">
        <button type="button" onClick={done} disabled={pending} className="min-h-11 flex-1 rounded-2xl bg-foreground text-sm font-bold text-background disabled:opacity-60" data-evening-intention-done>{e("done")}</button>
        <button type="button" onClick={later} className="min-h-11 flex-1 rounded-2xl border border-[var(--ev-morning-line)] text-sm font-bold" data-evening-intention-later>{e("later")}</button>
      </div>
    </section>;
  }

  if (tonight) return <Link href="/journal/carnet" className="ev-tile !flex-col !items-stretch !gap-1.5" data-home-tile="evening" data-evening-tile="closed">
    <span className="flex items-center gap-2 text-xs font-bold text-[#c4b5fd]"><MoonGlyph size={16} />{e("closed")} · {streakText}</span>
    {tonight.body && <span className="line-clamp-2 text-[15px] leading-snug" dir="auto">« {tonight.body} »</span>}
    <span className="text-[12.5px] font-bold text-[#fde68a]">{e("notebook")}</span>
  </Link>;

  const evening = hour >= EVENING_HOUR;
  return <Link href={evening ? "/journal" : "/journal/carnet"} className={evening ? "ev-tile" : "ev-tile !bg-none !bg-surface !text-foreground !shadow-none border border-border"} data-home-tile="evening" data-evening-tile={evening ? "evening" : "day"}>
    <span className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl ${evening ? "bg-[rgba(253,230,138,.16)]" : "bg-[var(--ev-soft)]"}`}><MoonGlyph size={26} /></span>
    <span className="min-w-0 flex-1">
      <span className={`block text-xs font-bold ${evening ? "text-[#c4b5fd]" : "ev-accent"}`}>{streakText}</span>
      <span className="block text-base font-extrabold">{evening ? e("evening") : e("day")}</span>
      <span className={`block text-[13px] ${evening ? "text-[#ddd6fe]" : "text-foreground-muted"}`}>{evening ? e("eveningHint") : e("dayHint")}</span>
    </span>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden className={`shrink-0 rtl:rotate-180 ${evening ? "text-[#fde68a]" : "ev-accent"}`}><path d="M9 6l6 6-6 6" /></svg>
  </Link>;
}
