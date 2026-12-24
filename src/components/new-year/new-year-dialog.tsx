"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/language-provider";
import { useOnboarding } from "@/components/onboarding/onboarding-root";
import { useToast } from "@/components/toast/toast-provider";
import { FreshStartChoices } from "@/components/new-year/fresh-start-choices";
import { answerNewYear } from "@/lib/actions/new-year";
import type { FreshStartItem, YearRecap } from "@/lib/new-year";
import { EmojiIcon, Icon } from "@/components/ui/icon";

const COLORS = ["#fbbf24", "#a78bfa", "#34d399", "#f472b6", "#60a5fa"];
// Fixed places, so nothing is random while rendering.
const CONFETTI = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2;
  return { x: Math.round(Math.cos(angle) * (90 + (i % 4) * 26)), y: Math.round(Math.sin(angle) * (60 + (i % 3) * 22)), color: COLORS[i % COLORS.length] };
});

/**
 * "Happy New Year", once a year on the home page: last year in two figures, then carry on, start
 * afresh, or choose habit by habit. Closing it is the same as carrying on. It waits for the welcome screens and the home
 * tour, so a new person never gets two messages at once.
 */
export function NewYearDialog({ year, recap, items }: { year: number; recap: YearRecap | null; items: FreshStartItem[] }) {
  const guide = useOnboarding();
  const [closed, setClosed] = useState(false);
  if (closed || !guide?.ready || !guide.state.welcome || !guide.state.tours?.dashboard) return null;
  return createPortal(<Dialog year={year} recap={recap} items={items} onClosed={() => setClosed(true)} />, document.body);
}

function Dialog({ year, recap, items, onClosed }: { year: number; recap: YearRecap | null; items: FreshStartItem[]; onClosed: () => void }) {
  const { t, language } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`newYear.${key}`, vars);
  const toast = useToast();
  const box = useRef<HTMLElement>(null);
  const [pending, startTransition] = useTransition();
  // Habit by habit: nothing carries on until it is turned on, so keeping one habit is one tap.
  const [choosing, setChoosing] = useState(false);
  const [carryOnFor, setCarryOnFor] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map((item) => [item.key, false])));

  // Leaving without choosing changes nothing. If it could not be saved, the message comes back next time.
  const carryOn = useCallback(() => {
    onClosed();
    answerNewYear("continue").catch(() => {});
  }, [onClosed]);
  const step = useCallback((next: boolean) => {
    setChoosing(next);
    box.current?.focus({ preventScroll: true });
    box.current?.scrollTo({ top: 0 });
  }, []);
  // Leaving the list goes back to the question: a half-made choice is not an answer.
  const leave = useCallback(() => (choosing ? step(false) : carryOn()), [carryOn, choosing, step]);
  const save = (answer: "fresh" | Record<string, boolean>) => startTransition(async () => {
    try {
      const result = await answerNewYear(answer);
      if (result.error) { toast.error(n("error")); return; }
      toast.success(n(answer === "fresh" ? "freshSaved" : "choose.saved"));
      onClosed();
    } catch {
      toast.error(n("error"));
    }
  });

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) leave();
      if (event.key !== "Tab" || !box.current) return;
      const buttons = [...box.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
      if (!buttons.length) return;
      const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (document.activeElement === edge || (event.shiftKey && document.activeElement === box.current)) {
        event.preventDefault();
        (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [leave, pending]);

  const number = new Intl.NumberFormat(language === "ar" ? "ar-u-nu-latn" : language === "en" ? "en-US" : "fr-FR");
  const figures = recap ? [
    { key: "checks", icon: "✅", value: recap.checks > 1 ? number.format(recap.checks) : null },
    { key: "streak", icon: "🔥", value: recap.bestStreak > 1 ? n("days", { count: number.format(recap.bestStreak) }) : null },
    { key: "meals", icon: "🍽️", value: recap.mealDays > 1 ? n("days", { count: number.format(recap.mealDays) }) : null },
    { key: "mood", icon: "🙂", value: recap.moodAverage !== null ? `${number.format(recap.moodAverage)} / 5` : null },
  ].filter((figure) => figure.value !== null) : [];
  const choice = "w-full rounded-2xl border p-4 text-start transition hover:brightness-105 disabled:opacity-60";

  return <>
    <button type="button" tabIndex={-1} aria-label={n("close")} disabled={pending} onClick={leave} className="fixed inset-0 z-[70] bg-black/55" />
    <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="new-year-title" className="new-year-box" data-new-year={year}>
      <span aria-hidden className="pointer-events-none absolute start-1/2 top-16">
        {CONFETTI.map((piece, i) => <span key={i} className="nt-confetti" style={{ background: piece.color, ["--x" as string]: `${piece.x}px`, ["--y" as string]: `${piece.y}px` } as CSSProperties} />)}
      </span>
      <button type="button" onClick={carryOn} disabled={pending} aria-label={n("close")} className="absolute end-3 top-3 grid h-11 w-11 place-items-center rounded-full text-foreground-muted hover:bg-surface-muted" data-new-year-close><Icon name="x" inline /></button>
      <div className="space-y-2 text-center">
        <p className="text-5xl" aria-hidden><EmojiIcon emoji="🎉" inline /></p>
        <h2 id="new-year-title" className="text-2xl font-extrabold tracking-tight">{n("title", { year })}</h2>
        <p className="text-sm leading-relaxed text-foreground-muted">{n("wish")}</p>
      </div>
      {recap && figures.length > 0 && !choosing && (
        <div className="space-y-2" data-new-year-recap>
          <p className="text-center text-sm font-semibold">{n("recap.title", { year: recap.year })}</p>
          <dl className="grid grid-cols-2 gap-2">
            {figures.map((figure) => (
              <div key={figure.key} className="flex flex-col-reverse rounded-2xl bg-surface-muted p-3 text-center only:col-span-2" data-new-year-figure={figure.key}>
                <dt className="text-xs text-foreground-muted">{n(`recap.${figure.key}`)}</dt>
                <dd className="text-lg font-extrabold tabular-nums"><EmojiIcon emoji={figure.icon} inline /> <bdi>{figure.value}</bdi></dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {recap && choosing ? (
        <div className="space-y-3" data-new-year-choosing>
          <div className="space-y-1 text-center">
            <p className="font-semibold">{n("choose.title")}</p>
            <p className="text-sm text-foreground-muted">{n("choose.hint")}</p>
          </div>
          <FreshStartChoices items={items} carryOn={carryOnFor} disabled={pending} onChange={(key, value) => setCarryOnFor((all) => ({ ...all, [key]: value }))} className="max-h-[42dvh] overflow-y-auto" />
          <button type="button" onClick={() => save(carryOnFor)} disabled={pending} className="min-h-12 w-full rounded-2xl bg-accent font-bold text-on-accent disabled:opacity-60" data-new-year-save>{n("choose.save")}</button>
          <button type="button" onClick={() => step(false)} disabled={pending} className="min-h-11 w-full text-sm font-semibold text-foreground-muted disabled:opacity-60" data-new-year-back>{n("choose.back")}</button>
        </div>
      ) : recap ? (
        <div className="space-y-2.5">
          <p className="text-center font-semibold">{n("question")}</p>
          <button type="button" onClick={carryOn} disabled={pending} className={choice} style={{ borderColor: "color-mix(in srgb, var(--habit) 50%, var(--border))", background: "color-mix(in srgb, var(--habit) 14%, var(--surface))" }} data-new-year-continue>
            <span className="block font-bold"><EmojiIcon emoji="🔥" inline /> {n("continueTitle")}</span>
            <span className="mt-0.5 block text-sm text-foreground-muted">{n("continueHint")}</span>
          </button>
          <button type="button" onClick={() => save("fresh")} disabled={pending} className={`${choice} border-border bg-surface`} data-new-year-fresh>
            <span className="block font-bold"><EmojiIcon emoji="🌱" inline /> {n("freshTitle")}</span>
            <span className="mt-0.5 block text-sm text-foreground-muted">{n("freshHint", { year: recap.year })}</span>
          </button>
          {items.length > 1 && (
            <button type="button" onClick={() => step(true)} disabled={pending} className={`${choice} border-border bg-surface`} data-new-year-choose>
              <span className="block font-bold"><EmojiIcon emoji="🎯" inline /> {n("chooseTitle")}</span>
              <span className="mt-0.5 block text-sm text-foreground-muted">{n("chooseHint")}</span>
            </button>
          )}
          <p className="text-center text-xs text-foreground-muted">{n("undoHint")}</p>
        </div>
      ) : (
        <button type="button" onClick={carryOn} className="min-h-12 w-full rounded-2xl bg-accent font-bold text-on-accent" data-new-year-continue>{n("start")}</button>
      )}
    </section>
  </>;
}
