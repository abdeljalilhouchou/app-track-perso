"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { daysBetween, isLate, MAX_GOALS, mostPressing, pace, progress, type Goal } from "@/lib/goals";
import { setLifeGoalStatus } from "@/lib/actions/goals";
import { COLOR_OF, PACE_ICON, useGoalText } from "./goal-text";
import { Mountains } from "./mountains";
import { useGoalAction } from "./use-goal-action";

export function PaceLine({ goal, today }: { goal: Goal; today: string }) {
  const f = useGoalText(), now = pace(goal, today);
  return <span className={isLate(now) ? "go-pace is-late" : "go-pace"} data-goal-pace={now.key}><Icon name={PACE_ICON[now.key]} size={16} />{f.paceText(now)}</span>;
}

/** A goal in a list: its icon, its name, and what comes under it. */
function Row({ goal, children, end }: { goal: Goal; children: ReactNode; end?: ReactNode }) {
  return <Link href={`/objectifs/${goal.id}`} className="go-row" style={{ "--c": COLOR_OF[goal.color] } as CSSProperties} data-goal={goal.id}>
    <span className="go-icon"><Icon name={goal.icon} size={22} /></span>
    <span className="min-w-0 flex-1"><b className="line-clamp-2"><bdi>{goal.name}</bdi></b>{children}</span>
    {end ?? <Icon name="caret-right" size={18} className="shrink-0 text-foreground-muted rtl:rotate-180" />}
  </Link>;
}

/** The goals of the person: the range, what is under way, what waits, and the summits reached. */
export function GoalsView({ goals, today }: { goals: Goal[]; today: string }) {
  const f = useGoalText(), { g } = f, { act, pending } = useGoalAction();
  const active = goals.filter((goal) => goal.status === "active"), paused = goals.filter((goal) => goal.status === "paused");
  const reached = goals.filter((goal) => goal.status === "reached").sort((a, b) => (b.reachedOn ?? "").localeCompare(a.reachedOn ?? ""));
  const nearest = active.filter((goal) => progress(goal) < 1).sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0];
  const left = nearest ? daysBetween(today, nearest.dueOn) : 0;
  const when = left > 0 ? f.count("list.inDays", left) : left === 0 ? g("list.today") : g("list.past");
  const resume = (goal: Goal) => act(goal, () => setLifeGoalStatus(goal.id, "active"), { success: g("toast.resumed"), undo: () => setLifeGoalStatus(goal.id, "paused") });

  return <div className="page-shell animate-fade-in" data-goals>
    <Mountains view="range" goals={active} chosen={mostPressing(active, today)?.id ?? null} today={today} label={active.map((goal) => g("picture", { name: goal.name, share: f.share(goal) })).join(". ") || g("title")}>
      <div className="flex items-start justify-between gap-3">
        <h1>{g("title")}</h1>
        <Link href="/objectifs/nouveau" className="go-round" aria-label={g("new")} data-goal-new><Icon name="plus" size={22} /></Link>
      </div>
      {goals.length > 0 && <p>{nearest ? g("list.next", { name: nearest.name, when }) : g("list.none")}</p>}
    </Mountains>

    {goals.length === 0 ? <section className="go-empty" data-goals-empty>
      <h2>{g("empty.title")}</h2><p>{g("empty.body")}</p>
      <Link href="/objectifs/nouveau" className="go-big">{g("empty.start")}</Link>
    </section> : <div className="go-lists" data-goals-list>
      {active.length > 0 && <section>
        <div className="go-head"><h2>{g("list.active")}</h2><span>{g("list.count", { n: active.length, max: MAX_GOALS })}</span></div>
        <ul>{active.map((goal) => <li key={goal.id}><Row goal={goal}>
          {goal.broken ? <small>{g("one.broken")}</small> : <><small>{f.nextLine(goal, today)}</small><small><PaceLine goal={goal} today={today} /></small></>}
        </Row></li>)}</ul>
      </section>}
      {paused.length > 0 && <section>
        <div className="go-head"><h2>{g("list.paused")}</h2></div>
        <ul>{paused.map((goal) => <li key={goal.id} className="flex items-center gap-2">
          <Row goal={goal} end={<span />}><small>{g("list.pausedAt", { share: f.share(goal) })}</small></Row>
          <button type="button" className="go-alt" disabled={pending} onClick={() => resume(goal)} data-goal-resume={goal.id}><Icon name="play" size={18} />{g("one.resume")}</button>
        </li>)}</ul>
      </section>}
      {reached.length > 0 && <section>
        <div className="go-head"><h2>{g("list.reached")}</h2><span>{f.number(reached.length)}</span></div>
        <ul>{reached.map((goal) => <li key={goal.id}><Row goal={goal} end={<Icon name="medal" size={24} color="var(--mood)" className="shrink-0" />}>
          {goal.reachedOn && <small>{g("list.reachedOn", { date: f.day(goal.reachedOn, today), days: f.climbed(goal, goal.reachedOn) })}</small>}
        </Row></li>)}</ul>
      </section>}
    </div>}
  </div>;
}
