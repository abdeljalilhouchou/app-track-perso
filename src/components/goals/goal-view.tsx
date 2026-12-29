"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ConfettiBurst } from "@/components/ui/confetti-burst";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon, type IconName } from "@/components/ui/icon";
import { toggleHabitLog } from "@/lib/actions/habits";
import { syncGoalLog } from "@/lib/actions/goal-pages";
import { addToLifeGoal, deleteLifeGoal, setLifeGoalStatus, setLifeGoalStep } from "@/lib/actions/goals";
import { daysBetween, isStepped, nextCamp, pace, parseNumber, progress, type Goal } from "@/lib/goals";
import type { Logbook } from "@/lib/goals-log-data";
import { skyWord, weatherNow } from "@/lib/goals-sky";
import type { ReliefWorld } from "@/lib/relief/scene";
import { GoalFilm } from "./goal-film";
import { GoalLogbook } from "./goal-logbook";
import { COLOR_OF, listOf, useGoalText } from "./goal-text";
import { PaceLine } from "./goals-view";
import { Mountains } from "./mountains";
import { useGoalAction } from "./use-goal-action";
import { useHour } from "./use-hour";

const SOURCE_ICON: Partial<Record<Goal["kind"], IconName>> = { habit: "repeat", savings: "wallet", run: "sneaker-move", skill: "barbell" };
const short = (text: string) => (text.length > 24 ? `${text.slice(0, 23)}…` : text);

/** The one gesture that moves a goal forward, by the way it is followed. */
function Action({ goal, today, act, pending }: { goal: Goal; today: string } & ReturnType<typeof useGoalAction>) {
  const f = useGoalText(), { g } = f, router = useRouter(), [amount, setAmount] = useState(goal.kind === "count" ? "1" : "");
  const next = nextCamp(goal);

  if (goal.kind === "habit") {
    if (!goal.tap) return <Link href={`/habits/${goal.sourceId}`} className="go-big" data-goal-act>{g("one.act.habitOpen")}</Link>;
    const toggle = async () => { const result = await toggleHabitLog(goal.sourceId!, today); if (!result.error) router.refresh(); return result; };
    return <button type="button" className="go-big" disabled={goal.doneToday || pending} onClick={() => act(goal, toggle, { success: g("toast.habit"), undo: toggle })} data-goal-act>
      <Icon name="check" size={22} />{g(goal.doneToday ? "one.act.habitDone" : "one.act.habit")}
    </button>;
  }
  if (goal.kind === "run" || goal.kind === "skill") return <Link href={goal.kind === "run" ? "/sport/running" : "/sport/calisthenics"} className="go-big" data-goal-act><Icon name="plus" size={22} />{g(`one.act.${goal.kind}`)}</Link>;
  if (goal.kind === "steps") return <button type="button" className="go-big" disabled={pending || !next} data-goal-act
    onClick={() => next && act(goal, () => setLifeGoalStep(goal.id, next.key, true), { success: g("toast.step"), undo: () => setLifeGoalStep(goal.id, next.key, false) })}>
    <Icon name="check" size={22} />{g("one.act.steps")}
  </button>;

  const unit = goal.kind === "savings" ? goal.currency : goal.unit;
  const add = (event: FormEvent) => {
    event.preventDefault();
    const value = parseNumber(amount);
    if (value === null) { act(null, async () => ({ error: "target" })); return; }
    const after = { ...goal, value: goal.value + value }, camp = next && nextCamp(after)?.key !== next.key ? next : null;
    act(goal, () => addToLifeGoal(goal.id, value), {
      success: progress(after) >= 1 ? g("toast.summit") : camp ? g("toast.camp", { camp: f.camp(goal, camp) }) : goal.kind === "savings" ? g("toast.paid", { amount: f.amount(goal, value) }) : g("toast.added"),
      undo: () => addToLifeGoal(goal.id, -value), then: () => setAmount(goal.kind === "count" ? "1" : ""),
    });
  };
  return <form className="go-add" onSubmit={add}>
    <label><span className="sr-only">{g("one.amount")}</span>
      <input inputMode="decimal" autoComplete="off" maxLength={10} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={g("one.amount")} data-goal-amount />{unit && <i><bdi>{unit}</bdi></i>}</label>
    <button className="go-big" disabled={pending} data-goal-act><Icon name="plus" size={22} />{g(`one.act.${goal.kind}`)}</button>
  </form>;
}

/** The sky over the mountain, and why it is like that. */
function SkyLine({ goal, today }: { goal: Goal; today: string }) {
  const { g, count } = useGoalText(), hour = useHour(), { word, icon } = skyWord(weatherNow([goal], today, hour ?? 12), hour), now = pace(goal, today);
  const why = goal.status === "paused" ? g("sky.pace.paused") : now.key === "ahead" || now.key === "late" || now.key === "overdue" ? count(`sky.pace.${now.key}`, Math.abs(now.days)) : g(`sky.pace.${now.key}`);
  return <p className="go-sky" data-goal-sky={word}><Icon name={icon} size={22} /><span>{g("sky.line", { sky: g(`sky.words.${word}`), pace: why })}</span></p>;
}

/** One goal: its summit and path, where it stands, the gesture that moves it forward, its camps, its logbook and its film. */
export function GoalView({ goal, log, userId, others, today }: { goal: Goal; log: Logbook; userId: string; others: Goal[]; today: string }) {
  const f = useGoalText(), { g } = f, router = useRouter(), action = useGoalAction(), { act, pending } = action;
  const [asking, setAsking] = useState(false), [burst, setBurst] = useState(0), [world, setWorld] = useState<ReliefWorld | null>(null), [filming, setFilming] = useState(false);
  const share = progress(goal), done = share >= 1, next = nextCamp(goal), active = goal.status === "active", left = daysBetween(today, goal.dueOn);
  // Reaching the summit is celebrated once, when it happens on this page.
  const seen = useRef(done);
  useEffect(() => { if (done && !seen.current) setBurst((count) => count + 1); seen.current = done; }, [done]);

  // The days of the camps are stored as soon as they are known, so that the logbook keeps them.
  const keepDays = useEffectEvent(() => { if (navigator.onLine) syncGoalLog(goal.id).catch(() => { /* at the next visit */ }); });
  const days = log.behind ? log.pages.map((page) => `${page.key} ${page.on}`).join() : "";
  useEffect(() => { if (days) keepDays(); }, [days]);

  const film = !goal.broken && (log.pages.length > 1 || share > goal.startShare)
    && <button type="button" className={done ? "go-big" : "go-alt go-watch"} onClick={() => setFilming(true)} data-goal-watch><Icon name="film-slate" size={20} />{g(done ? "film.whole" : "film.soFar")}</button>;

  const steps = goal.steps.filter((step) => step.done).length;
  const labels = [
    { id: "top", at: "top" as const, text: done ? g("one.top") : f.day(goal.dueOn, today, true) },
    ...(next && next.share < .985 ? [{ id: next.key, at: next.share, text: short(f.camp(goal, next)) }] : []),
  ];
  const setStatus = (status: "active" | "paused" | "reached", success: string, back: "active" | "paused") => act(goal, () => setLifeGoalStatus(goal.id, status), { success, undo: () => setLifeGoalStatus(goal.id, back) });
  const remove = () => {
    setAsking(false);
    act(null, async () => { const result = await deleteLifeGoal(goal.id); if (!result.error) router.replace("/objectifs"); return result; }, { success: g("toast.deleted") });
  };

  return <div className="page-shell go-one animate-fade-in" style={{ "--c": COLOR_OF[goal.color] } as CSSProperties} data-goal-page>
    <ConfettiBurst trigger={burst} />
    <Mountains view="summit" goals={active ? [goal, ...others] : [goal]} chosen={goal.id} today={today} labels={labels} label={g("picture", { name: goal.name, share: f.share(goal) })} onWorld={setWorld}>
      <div className="go-bar">
        <Link href="/objectifs" className="go-round" aria-label={g("back")}><Icon name="arrow-left" size={22} className="rtl:rotate-180" /></Link>
        {goal.status !== "reached" && <Link href={`/objectifs/${goal.id}/modifier`} className="go-round" aria-label={g("one.edit")} data-goal-edit><Icon name="pencil-simple" size={22} /></Link>}
      </div>
      <h1><bdi>{goal.name}</bdi></h1>
      {goal.why && <p><bdi>{goal.why}</bdi></p>}
      {!goal.broken && <SkyLine goal={goal} today={today} />}
    </Mountains>

    <div className="go-body">
      <p className="go-figure" data-goal-figure><b>{isStepped(goal) ? f.number(steps) : f.amount({ ...goal, unit: "" }, goal.value)}</b>{" "}
        <span>{isStepped(goal) ? f.count("one.stepsOutOf", steps, { to: f.number(goal.steps.length) }) : g("one.outOf", { to: f.amount(goal, goal.to) })}</span></p>

      {goal.status === "reached" ? goal.reachedOn && <div className="go-win"><p>{g("win.kept", { date: f.day(goal.reachedOn, today), days: f.climbed(goal, goal.reachedOn) })}</p>{film}</div>
        : goal.broken ? <><p className="go-note" data-goal-broken>{g("one.broken")}</p><Link href={`/objectifs/${goal.id}/modifier`} className="go-big mt-4">{g("one.edit")}</Link></>
        : goal.status === "paused" ? <><p className="go-note" data-goal-paused>{g("one.pausedNote", { date: f.day(goal.dueOn, today) })}</p>
          <button type="button" className="go-big mt-4" disabled={pending} onClick={() => setStatus("active", g("toast.resumed"), "paused")} data-goal-resume><Icon name="play" size={22} />{g("one.resume")}</button></>
        : done ? <div className="go-win" data-goal-win>
          <h2>{g("win.title")}</h2><p>{left > 0 ? f.count("win.early", left, { days: f.climbed(goal, today) }) : g("win.body", { days: f.climbed(goal, today) })}</p>
          {film}
          <button type="button" className="go-alt go-watch" disabled={pending} onClick={() => setStatus("reached", g("toast.kept"), "active")} data-goal-keep><Icon name="medal" size={22} />{g("win.keep")}</button>
        </div>
        : <>
          <p className="go-say"><PaceLine goal={goal} today={today} /><span data-goal-advice>{f.need(goal, today)}</span></p>
          <div className="mt-4"><Action goal={goal} today={today} act={act} pending={pending} />{film}</div>
          {SOURCE_ICON[goal.kind] && <p className="go-link"><Icon name={SOURCE_ICON[goal.kind]!} size={20} /><span>{g(`one.link.${goal.kind}`, { name: goal.sourceName ?? "" })}</span></p>}
        </>}

      {goal.steps.length > 0 || !isStepped(goal) ? <>
        <div className="go-head"><h2>{g(isStepped(goal) ? "one.steps" : "one.camps")}</h2>
          {active && !done && left >= 0 && <span>{left === 0 ? g("one.lastDay") : f.count("one.left", left)}</span>}</div>
        <ul className="go-steps" data-goal-steps>{listOf(goal).map((camp) => {
          const coming = active && !camp.done && camp.key === next?.key, state = camp.done ? "is-done" : coming ? "is-next" : undefined;
          const inside = <><i>{camp.done && <Icon name="check" size={16} />}</i><span><bdi>{f.camp(goal, camp)}</bdi></span>{coming && <em>{g("one.next")}</em>}</>;
          return <li key={camp.key} className={state}>{goal.kind === "steps" && active
            ? <button type="button" aria-pressed={camp.done} disabled={pending} data-goal-step={camp.key}
              onClick={() => act(goal, () => setLifeGoalStep(goal.id, camp.key, !camp.done), { success: g(camp.done ? "toast.stepBack" : "toast.step"), undo: () => setLifeGoalStep(goal.id, camp.key, camp.done) })}>{inside}</button>
            : <div>{inside}</div>}</li>;
        })}</ul>
      </> : null}

      {!goal.broken && <GoalLogbook goal={goal} log={log} world={world} today={today} userId={userId} action={action} />}

      <div className="go-foot">
        {active && !done && <button type="button" className="go-alt" disabled={pending} onClick={() => setStatus("paused", g("toast.paused"), "active")} data-goal-pause><Icon name="pause" size={18} />{g("one.pause")}</button>}
        <button type="button" className="go-alt is-quiet" disabled={pending} onClick={() => setAsking(true)} data-goal-delete><Icon name="trash" size={18} />{g("one.delete")}</button>
      </div>
    </div>
    {filming && <GoalFilm goal={goal} pages={log.pages} world={world} today={today} onClose={() => setFilming(false)} />}
    <ConfirmDialog open={asking} title={g("one.deleteTitle", { name: goal.name })} message={g("one.deleteBody")} confirmLabel={g("one.delete")} cancelLabel={g("form.cancel")} onCancel={() => setAsking(false)} onConfirm={remove} />
  </div>;
}
