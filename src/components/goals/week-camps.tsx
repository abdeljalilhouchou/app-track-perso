"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/toast/toast-provider";
import { Icon } from "@/components/ui/icon";
import { setLifeGoalWeek } from "@/lib/actions/goals";
import { MAX_WEEK_CAMPS, nextCamp, weekCamp, type Goal } from "@/lib/goals";
import { useGoalText } from "./goal-text";

const CARD = "rounded-[24px] border border-border bg-surface/85 p-[18px] backdrop-blur";

/** The camps aimed at during the reviewed week, and how it went. */
export function WeekCampResults({ goals, week, finished }: { goals: Goal[]; week: string; finished: boolean }) {
  const f = useGoalText();
  // Kept from the opening: aiming at the next camp must not wipe out how this week went.
  const [aimed] = useState(() => goals.flatMap((goal) => { const camp = weekCamp(goal, week); return camp ? [{ goal, camp }] : []; }));
  if (!aimed.length) return null;
  return <section className={CARD} data-review-camps-done>
    <h2 className="text-[17px] font-extrabold">{f.g("review.results")}</h2>
    <ul className="mt-1.5">{aimed.map(({ goal, camp }) => <li key={goal.id} className={`go-week ${camp.done ? "is-done" : ""}`}>
      <i>{camp.done && <Icon name="check" size={16} />}</i>
      <span className="min-w-0 flex-1"><bdi>{goal.name}</bdi><span className="block text-sm text-foreground-muted"><bdi>{f.camp(goal, camp)}</bdi></span></span>
      <span className="shrink-0 text-sm font-semibold text-foreground-muted">{f.g(camp.done ? "review.done" : finished ? "review.missed" : "review.running")}</span>
    </li>)}</ul>
  </section>;
}

/** The next camp of each goal, to aim at during a week: three at most. */
export function WeekCampChoice({ goals, week, thisWeek }: { goals: Goal[]; week: string; thisWeek: boolean }) {
  const f = useGoalText(), toast = useToast(), [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState(() => goals.filter((goal) => goal.weekOn === week).map((goal) => goal.id));
  const offered = goals.flatMap((goal) => { const camp = picked.includes(goal.id) ? weekCamp(goal, week) ?? nextCamp(goal) : nextCamp(goal); return camp ? [{ goal, camp }] : []; });
  if (!offered.length) return null;
  const toggle = (id: string) => {
    const on = !picked.includes(id), before = picked;
    if (on && picked.length >= MAX_WEEK_CAMPS) { toast.info(f.error("weekLimit")); return; }
    setPicked(on ? [...picked, id] : picked.filter((item) => item !== id));
    startTransition(async () => {
      const result = await setLifeGoalWeek(id, week, on).catch(() => ({ error: navigator.onLine ? "generic" : "offline" }));
      if (result.error) { setPicked(before); toast.error(f.error(result.error)); }
    });
  };
  return <section className={CARD} data-review-camps>
    <h2 className="text-[17px] font-extrabold">{f.g(thisWeek ? "review.titleThis" : "review.title")}</h2>
    <p className="mt-1 text-sm leading-snug text-foreground-muted">{f.g("review.hint")}</p>
    <div className="mt-1.5">{offered.map(({ goal, camp }) => <button key={goal.id} type="button" role="checkbox" aria-checked={picked.includes(goal.id)} disabled={pending} onClick={() => toggle(goal.id)} className="go-week" data-review-camp={goal.id}>
      <i>{picked.includes(goal.id) && <Icon name="check" size={16} />}</i><span>{f.g("review.aim", { name: goal.name, camp: f.camp(goal, camp) })}</span>
    </button>)}</div>
  </section>;
}
