"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { orderedFirstSteps, type FirstStepKey } from "@/lib/onboarding";
import { useModulesOff } from "@/components/modules/modules-provider";
import { useOnboarding } from "./onboarding-root";
import { Icon } from "@/components/ui/icon";

/**
 * The first steps on the home page, the chosen modules first: the whole list for a new account,
 * then only the next step on one line. It goes away once everything is done or when closed.
 */
export function FirstSteps({ done, full = false }: { done: Record<FirstStepKey, boolean>; full?: boolean }) {
  const { t } = useLanguage();
  const onboarding = useOnboarding();
  const off = useModulesOff();
  const steps = orderedFirstSteps(onboarding?.state.focus).filter((step) => !off.some((module) => module === step.module));
  const count = steps.filter((step) => done[step.key]).length;
  if (count === steps.length || onboarding?.state.stepsHidden) return null;
  const upcoming = steps.find((step) => !done[step.key]);
  const next = upcoming?.key;
  const left = steps.length - count;
  const circumference = 2 * Math.PI * 23;
  const progress = `${t("guide.steps.title")} · ${t("guide.steps.progress", { done: count, total: steps.length })}`;

  if (!full && upcoming) return (
    <section aria-label={t("guide.steps.title")} className="flex items-center gap-1 rounded-[20px] border border-dashed p-1.5" style={{ borderColor: "color-mix(in srgb, var(--accent) 50%, var(--border))" }} data-first-steps data-home-start>
      <Link href={upcoming.href} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 transition hover:bg-surface-muted" data-first-step={upcoming.key}>
        <svg className="h-9 w-9 shrink-0" viewBox="0 0 56 56" aria-hidden>
          <circle cx="28" cy="28" r="23" fill="none" stroke="var(--surface-muted)" strokeWidth="6" />
          <circle cx="28" cy="28" r="23" fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(count / steps.length) * circumference} ${circumference}`} transform="rotate(-90 28 28)" />
        </svg>
        <span className="min-w-0 flex-1"><span className="block font-semibold leading-tight">{t(`guide.steps.items.${upcoming.key}`)}</span><span className="block text-sm text-foreground-muted">{progress}</span></span>
        <Icon name="caret-right" size={18} className="shrink-0 text-foreground-muted rtl:rotate-180" />
      </Link>
      {onboarding && <button type="button" aria-label={t("guide.steps.hide")} onClick={() => onboarding.update({ stepsHidden: true })} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-foreground-muted hover:bg-surface-muted" data-first-steps-hide><Icon name="x" size={18} /></button>}
    </section>
  );

  return (
    <section aria-labelledby="first-steps-title" className="space-y-3.5 rounded-3xl border p-[18px]" style={{ borderColor: "color-mix(in srgb, var(--accent) 38%, var(--border))", background: "linear-gradient(180deg, color-mix(in srgb, var(--accent) 9%, var(--surface)), var(--surface))" }} data-first-steps data-home-start>
      <div className="flex items-center gap-3.5">
        <svg className="h-14 w-14 shrink-0" viewBox="0 0 56 56" role="img" aria-label={t("guide.steps.ring", { done: count, total: steps.length })}>
          <circle cx="28" cy="28" r="23" fill="none" stroke="var(--surface-muted)" strokeWidth="6" />
          <circle cx="28" cy="28" r="23" fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(count / steps.length) * circumference} ${circumference}`} transform="rotate(-90 28 28)" className="motion-safe:transition-all motion-safe:duration-700" />
          <text x="28" y="33" textAnchor="middle" fontSize="14" fontWeight="800" fill="currentColor">{Math.round((count / steps.length) * 100)}%</text>
        </svg>
        <div className="min-w-0 flex-1">
          <h2 id="first-steps-title" className="text-lg font-extrabold">{t("guide.steps.title")}</h2>
          <p className="text-[13.5px] text-foreground-muted">{t("guide.steps.progress", { done: count, total: steps.length })} · {left === 1 ? t("guide.steps.leftOne") : t("guide.steps.left", { count: left })}</p>
        </div>
        {onboarding && (
          <button type="button" aria-label={t("guide.steps.hide")} onClick={() => onboarding.update({ stepsHidden: true })} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-foreground-muted hover:bg-surface-muted" data-first-steps-hide>
            <Icon name="x" className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
      <ul className="space-y-1.5">
        {steps.map((step) => {
          const isDone = done[step.key];
          const isNext = step.key === next;
          if (isDone) {
            return (
              <li key={step.key} className="flex min-h-12 items-center gap-3 rounded-[14px] bg-surface-muted/50 px-3" data-first-step={step.key} data-done>
                <Icon name="check-circle-fill" color="var(--success, #34d399)" className="h-[22px] w-[22px] shrink-0" />
                <span className="flex-1 text-[14.5px] text-foreground-muted line-through">{t(`guide.steps.items.${step.key}`)}</span>
              </li>
            );
          }
          return (
            <li key={step.key} data-first-step={step.key}>
              <Link href={step.href} className={`flex min-h-12 items-center gap-3 rounded-[14px] px-3 transition ${isNext ? "border border-accent/50 bg-accent-soft font-bold" : "hover:bg-surface-muted"}`}>
                <svg className="h-[22px] w-[22px] shrink-0" viewBox="0 0 22 22" aria-hidden><circle cx="11" cy="11" r="9.5" fill="none" stroke={isNext ? "var(--accent)" : "var(--border)"} strokeWidth="2" /></svg>
                <span className="flex-1 text-[14.5px]">{t(`guide.steps.items.${step.key}`)}</span>
                <Icon name="caret-right" inline className="text-foreground-muted rtl:rotate-180" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
