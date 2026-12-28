"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { progress, type Goal } from "@/lib/goals";
import { COLOR_OF, useGoalText } from "./goal-text";
import { PaceLine } from "./goals-view";

/** The goals line of the home page: the one that needs the most attention. */
export function GoalLine({ goal, today }: { goal: Goal; today: string }) {
  const f = useGoalText();
  return <Link href={`/objectifs/${goal.id}`} className="hm-line" style={{ "--c": COLOR_OF[goal.color] } as CSSProperties} data-home-tile="goals">
    <span className="go-icon"><Icon name={goal.icon} size={22} /></span>
    <span className="min-w-0 flex-1"><b className="line-clamp-2"><bdi>{goal.name}</bdi></b>
      <small>{progress(goal) >= 1 ? f.g("home.keep") : f.nextLine(goal, today)}</small><small><PaceLine goal={goal} today={today} /></small></span>
    <Icon name="caret-right" size={18} className="shrink-0 text-foreground-muted rtl:rotate-180" />
  </Link>;
}
