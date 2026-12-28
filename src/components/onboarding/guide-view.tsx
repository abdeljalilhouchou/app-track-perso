"use client";

import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { MODULES, TOURS, type ModuleKey } from "@/lib/onboarding";
import { useModulesOff } from "@/components/modules/modules-provider";
import { useOnboarding } from "./onboarding-root";
import { Icon, inkOf, type IconName } from "@/components/ui/icon";

const ICONS: Record<ModuleKey, IconName> = {
  dashboard: "house", habits: "check-circle", sport: "barbell", nutrition: "fork-knife",
  humeur: "smiley", sommeil: "moon-stars", bilan: "chart-bar", objectifs: "mountains", budget: "wallet", profil: "user-circle",
};
const COLORS: Record<ModuleKey, string> = {
  dashboard: "var(--accent)", habits: "var(--habit)", sport: "var(--sport)", nutrition: "var(--nutrition)",
  humeur: "var(--mood)", sommeil: "#818cf8", bilan: "var(--accent)", objectifs: "var(--go-rose)", budget: "#34d399", profil: "var(--foreground-muted)",
};
const normalize = (text: string) => text.toLocaleLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** The Guide page: replay the welcome screens, search the tips, open a module's tips and replay its tour. */
export function GuideView({ budgetEnabled = false }: { budgetEnabled?: boolean }) {
  const { t } = useLanguage();
  const onboarding = useOnboarding();
  const off = useModulesOff();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ModuleKey | null>("dashboard");
  const p = (key: string, vars?: Record<string, string | number>) => t(`guide.page.${key}`, vars);
  const tips = (module: ModuleKey) => [1, 2, 3].map((n) => p(`modules.${module}.tip${n}`));
  const words = normalize(query).split(/\s+/).filter((word) => word.length > 2);
  const shown = MODULES.filter((module) => (module !== "budget" || budgetEnabled) && !off.some((key) => key === module)).filter((module) => !words.length || words.some((word) => normalize([p(`modules.${module}.name`), ...tips(module)].join(" ")).includes(word)));

  return (
    <div className="space-y-4">
      <label className="flex min-h-12 items-center gap-2.5 rounded-[14px] border border-border bg-surface px-3.5 focus-within:border-accent">
        <Icon name="magnifying-glass" className="h-[18px] w-[18px] shrink-0 text-foreground-muted" />
        <span className="sr-only">{p("search")}</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={p("searchPlaceholder")} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" data-guide-search />
      </label>

      {onboarding && (
        <button type="button" onClick={onboarding.showWelcome} className="guide-welcome flex w-full items-center gap-3.5 rounded-[20px] border border-white/15 p-4 text-start text-[#ededf2] transition hover:brightness-110" data-guide-replay-welcome>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white"><Icon name="play-fill" color="#0b0b14" className="h-[18px] w-[18px]" /></span>
          <span className="min-w-0 flex-1"><span className="block font-bold">{p("replayWelcome")}</span><span className="block text-[13px] text-white/70">{p("replayWelcomeHint")}</span></span>
        </button>
      )}

      <h2 className="pt-1 text-xs font-bold tracking-[.08em] text-foreground-muted uppercase">{p("byModule")}</h2>
      {shown.length === 0 && <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-foreground-muted">{p("noResult")}</p>}
      <ul className="space-y-2">
        {shown.map((module) => {
          const expanded = open === module || words.length > 0;
          return (
            <li key={module} className={`rounded-[18px] border bg-surface ${expanded ? "border-accent/40" : "border-border"}`} data-guide-module={module}>
              <button type="button" aria-expanded={expanded} onClick={() => setOpen(open === module ? null : module)} className="flex min-h-[60px] w-full items-center gap-3 px-3.5 text-start">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${COLORS[module]} 18%, transparent)`, boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${COLORS[module]} 45%, transparent)` }}><Icon name={ICONS[module]} size={20} color={inkOf(COLORS[module])} /></span>
                <span className="flex-1 text-[15.5px] font-semibold">{p(`modules.${module}.name`)}</span>
                <span className="text-xs text-foreground-muted">{p("stepsCount", { count: TOURS[module].steps.length })}</span>
                <Icon name="caret-right" inline className={`text-foreground-muted transition-transform ${expanded ? "rotate-90" : "rtl:rotate-180"}`} />
              </button>
              {expanded && (
                <div className="space-y-3 px-3.5 pb-4">
                  <ol className="list-decimal space-y-1.5 ps-5 text-sm leading-relaxed text-foreground-muted">{tips(module).map((tip) => <li key={tip}>{tip}</li>)}</ol>
                  <Link href={`${TOURS[module].path}?tour=1`} className="inline-flex min-h-11 items-center rounded-xl border border-accent/50 px-4 text-sm font-bold text-accent hover:bg-accent-soft" data-guide-replay={module}>{p("replayTour")}</Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
