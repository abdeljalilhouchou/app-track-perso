"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { saveLifeGoal } from "@/lib/actions/goals";
import { campValues, daysBetween, deadlines, effort, GOAL_ICONS, GOAL_KINDS, isDate, isStepped, MAX_STEPS, NEEDS_SOURCE, parseNumber, validateGoal, type Goal, type GoalIcon, type GoalKind } from "@/lib/goals";
import type { GoalSources } from "@/lib/goals-data";
import { addDays } from "@/lib/habits-v2";
import { COLOR_OF, useGoalText } from "./goal-text";
import { useGoalAction } from "./use-goal-action";

const KIND_ICON: Record<GoalKind, IconName> = { habit: "repeat", savings: "wallet", run: "person-simple-run", skill: "barbell", count: "list", steps: "list-checks" };
const FIRST_TARGET: Partial<Record<GoalKind, string>> = { habit: "100", run: "10", count: "12" };
const SOURCE_HREF: Partial<Record<GoalKind, string>> = { habit: "/habits", savings: "/budget", skill: "/sport/calisthenics" };
/** The errors shown next to their own field. */
const FIELDS = ["name", "source", "target", "steps", "due"];
type StepField = { id: string; text: string };

/** Creates a goal, or changes one: its name, how it is followed, its date and why it matters. */
export function GoalForm({ goal, sources, today, full }: { goal: Goal | null; sources: GoalSources; today: string; full: boolean }) {
  const f = useGoalText(), { g } = f, router = useRouter(), { act, pending } = useGoalAction();
  const dates = deadlines(today), box = useRef<HTMLFormElement>(null);
  const shown = (value: number) => (value ? String(value).replace(".", f.language === "en" ? "." : ",") : "");
  const [name, setName] = useState(goal?.name ?? ""), [icon, setIcon] = useState<GoalIcon>(goal?.icon ?? "mountains"), [why, setWhy] = useState(goal?.why ?? "");
  const [kind, setKind] = useState<GoalKind>(goal?.kind ?? (sources.habits.length ? "habit" : "count"));
  const [sourceId, setSourceId] = useState(goal && !goal.broken ? goal.sourceId ?? "" : ""), [target, setTarget] = useState(goal ? shown(goal.to) : FIRST_TARGET[kind] ?? "");
  const [unit, setUnit] = useState(goal?.unit ?? ""), [current, setCurrent] = useState(goal?.kind === "count" ? shown(goal.value) : "");
  const [steps, setSteps] = useState<StepField[]>(goal?.kind === "steps" ? goal.steps : ["n0", "n1", "n2"].map((id) => ({ id, text: "" })));
  const [when, setWhen] = useState<"three" | "six" | "year" | "date">(goal ? "date" : "six"), [date, setDate] = useState(goal?.dueOn ?? "");
  const [error, setError] = useState<string | null>(null);

  const due = when === "date" ? date : dates.find((item) => item.key === when)!.date;
  const kinds = GOAL_KINDS.filter((item) => item !== "savings" || sources.savings !== null);
  const saving = kind === "savings" ? sources.savings?.find((item) => item.id === sourceId) : undefined;
  const skill = kind === "skill" ? sources.skills.find((item) => item.id === sourceId) : undefined;
  const list = kind === "habit" ? sources.habits : kind === "savings" ? sources.savings ?? [] : kind === "skill" ? sources.skills : [];
  const money = (value: number) => f.amount({ kind: "savings", unit: "", currency: saving?.currency ?? null }, value);

  const choose = (next: GoalKind) => { setKind(next); setSourceId(""); setTarget(FIRST_TARGET[next] ?? ""); setError(null); };
  const link = (id: string) => {
    setSourceId(id); setError(null);
    // A savings goal that already has its date gives it to the summit.
    const chosen = kind === "savings" ? sources.savings?.find((item) => item.id === id) : null;
    if (!goal && chosen?.due && chosen.due > today) { setWhen("date"); setDate(chosen.due); }
  };
  const addStep = () => setSteps((all) => {
    let n = all.length;
    while (all.some((step) => step.id === `n${n}`)) n += 1;
    return [...all, { id: `n${n}`, text: "" }];
  });

  /** The climb in one or two sentences, before it exists. */
  const preview = (): string => {
    const number = parseNumber(target), days = isDate(due) ? daysBetween(today, due) : 0;
    let from = 0, to = 0, left = 0, count = 0;
    if (kind === "steps") {
      const ticked = new Map(goal?.steps.map((step) => [step.id, step.done])), written = steps.filter((step) => step.text.trim());
      if (!written.length) return g("form.preview.stepsMissing");
      count = written.length; left = written.filter((step) => !ticked.get(step.id)).length;
    } else if (NEEDS_SOURCE.includes(kind) && !sourceId) return g("form.preview.sourceMissing");
    else if (kind === "skill") { if (!skill) return g("form.preview.sourceMissing"); count = skill.steps; left = skill.steps - skill.done; }
    else if (kind === "savings") { if (!saving) return g("form.preview.sourceMissing"); to = saving.target; left = to - saving.saved; }
    else {
      if (number === null) return g("form.preview.targetMissing");
      from = kind === "run" ? goal?.from ?? sources.longestRun : 0; to = number;
      left = to - (kind === "count" ? parseNumber(current) ?? 0 : goal ? Math.max(goal.value, from) : from);
    }
    if (left <= 0) return f.error("already");
    if (days <= 0) return f.error("due");
    if (!isStepped({ kind })) count = campValues(from, to, kind === "run").length;
    return `${f.count("form.preview.camps", count, { date: f.day(due, today) })} ${f.adviceText({ kind, unit: unit.trim(), currency: saving?.currency ?? null }, effort(kind, left, days), today)}`;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = { name, icon, kind, why, due, sourceId: NEEDS_SOURCE.includes(kind) ? sourceId || null : null, target, current, unit, steps: kind === "steps" ? steps : [] };
    const checked = validateGoal(input, today, goal?.dueOn);
    if ("error" in checked) {
      setError(checked.error);
      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-field="${checked.error}"] :is(input,select,a,button)`)?.focus());
      return;
    }
    setError(null);
    act({ icon, color: goal?.color ?? "amber" }, async () => {
      const result = await saveLifeGoal(goal ? { ...input, id: goal.id } : input);
      if (result.error) setError(result.error); else router.replace(`/objectifs/${result.id}`);
      return result;
    }, { success: g(goal ? "toast.saved" : "toast.created") });
  };
  const wrong = (key: string) => error === key && <p className="go-error" role="alert">{f.error(key)}</p>;

  return <form ref={box} className="go-form animate-fade-in" onSubmit={submit} noValidate style={{ "--c": COLOR_OF[goal?.color ?? "amber"] } as CSSProperties} data-goal-form>
    <div>
      <Link href={goal ? `/objectifs/${goal.id}` : "/objectifs"} className="-ms-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[15px] font-medium text-foreground-muted"><Icon name="arrow-left" size={18} className="rtl:rotate-180" />{g(goal ? "form.cancel" : "back")}</Link>
      <h1>{g(goal ? "form.editTitle" : "form.title")}</h1>
    </div>

    <div data-field="name"><label htmlFor="goal-name">{g("form.name")}</label>
      <input id="goal-name" className="go-input" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder={g("form.namePlaceholder")} aria-invalid={error === "name"} autoComplete="off" data-goal-name />{wrong("name")}</div>

    <fieldset><legend>{g("form.icon")}</legend>
      <div className="go-picks">{GOAL_ICONS.map((item) => <button key={item} type="button" aria-pressed={icon === item} aria-label={g(`form.icons.${item}`)} onClick={() => setIcon(item)} data-goal-icon={item}><Icon name={item} size={24} /></button>)}</div></fieldset>

    {!goal && <fieldset><legend>{g("form.track")}</legend>
      <div className="go-picks is-kinds">{kinds.map((item) => <button key={item} type="button" aria-pressed={kind === item} onClick={() => choose(item)} data-goal-kind={item}><Icon name={KIND_ICON[item]} size={22} className="shrink-0" />{g(`form.kinds.${item}`)}</button>)}</div></fieldset>}

    {NEEDS_SOURCE.includes(kind) && <div data-field="source"><label htmlFor="goal-source">{g(`form.source.${kind}`)}</label>
      {list.length ? <>
        <span className="go-select"><select id="goal-source" className="go-input" value={sourceId} onChange={(event) => link(event.target.value)} aria-invalid={error === "source"} data-goal-source>
          <option value="">{g("form.choose")}</option>{list.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><Icon name="caret-down" size={18} /></span>
        {saving && <p className="go-hint-line">{g("form.savingsFrom", { saved: money(saving.saved), target: money(saving.target) })}</p>}
        {skill && <p className="go-hint-line">{f.count("form.skillFrom", skill.steps, { done: f.number(skill.done) })}</p>}
      </> : <div className="go-none"><p>{g(`form.noSource.${kind}`)}</p><Link href={SOURCE_HREF[kind]!} className="go-alt">{g(`form.openSource.${kind}`)}</Link></div>}
      {wrong("source")}</div>}

    {(kind === "habit" || kind === "run") && <div data-field="target"><label htmlFor="goal-target">{g(`form.target.${kind}`)}</label>
      <input id="goal-target" className="go-input" inputMode="decimal" maxLength={10} value={target} onChange={(event) => setTarget(event.target.value)} aria-invalid={error === "target"} autoComplete="off" data-goal-target />
      {kind === "run" && !goal && <p className="go-hint-line">{sources.longestRun ? g("form.runFrom", { km: f.amount({ kind, unit: "", currency: null }, sources.longestRun) }) : g("form.runNone")}</p>}{wrong("target")}</div>}

    {kind === "count" && <div data-field="target"><div className="go-three">
      <div><label htmlFor="goal-target">{g("form.target.count")}</label><input id="goal-target" className="go-input" inputMode="decimal" maxLength={10} value={target} onChange={(event) => setTarget(event.target.value)} aria-invalid={error === "target"} autoComplete="off" data-goal-target /></div>
      <div><label htmlFor="goal-unit">{g("form.unit")}</label><input id="goal-unit" className="go-input" maxLength={16} value={unit} onChange={(event) => setUnit(event.target.value)} placeholder={g("form.unitPlaceholder")} autoComplete="off" data-goal-unit /></div>
      <div><label htmlFor="goal-current">{g("form.current")}</label><input id="goal-current" className="go-input" inputMode="decimal" maxLength={10} value={current} onChange={(event) => setCurrent(event.target.value)} placeholder="0" autoComplete="off" data-goal-current /></div>
    </div>{wrong("target")}</div>}

    {kind === "steps" && <fieldset data-field="steps"><legend>{g("form.steps")}</legend>
      <ol className="grid gap-2">{steps.map((step, i) => <li key={step.id} className="flex items-center gap-1">
        <input className="go-input" maxLength={60} value={step.text} aria-label={g("form.step", { n: f.number(i + 1) })} placeholder={g("form.step", { n: f.number(i + 1) })} autoComplete="off" data-goal-step-field
          onChange={(event) => setSteps((all) => all.map((item) => (item.id === step.id ? { ...item, text: event.target.value } : item)))} />
        {steps.length > 1 && <button type="button" className="go-remove" aria-label={g("form.removeStep", { n: f.number(i + 1) })} onClick={() => setSteps((all) => all.filter((item) => item.id !== step.id))}><Icon name="x" size={18} /></button>}
      </li>)}</ol>
      {steps.length < MAX_STEPS && <button type="button" className="go-alt mt-2 w-full" onClick={addStep} data-goal-add-step><Icon name="plus" size={18} />{g("form.addStep")}</button>}{wrong("steps")}</fieldset>}

    <fieldset data-field="due"><legend>{g("form.due")}</legend>
      <div className="go-picks is-dates">{dates.map((item) => <button key={item.key} type="button" aria-pressed={when === item.key} onClick={() => setWhen(item.key)} data-goal-when={item.key}>{g(`form.${item.key}`, { year: item.year })}</button>)}
        <button type="button" aria-pressed={when === "date"} onClick={() => { setWhen("date"); if (!date) setDate(due); }} data-goal-when="date">{g("form.date")}</button></div>
      {when === "date" && <input type="date" className="go-input mt-2" aria-label={g("form.due")} min={addDays(today, 1)} max={addDays(today, 3660)} value={date} onChange={(event) => setDate(event.target.value)} aria-invalid={error === "due"} data-goal-due />}{wrong("due")}</fieldset>

    <div><label htmlFor="goal-why">{g("form.why")}</label>
      <input id="goal-why" className="go-input" maxLength={120} value={why} onChange={(event) => setWhy(event.target.value)} placeholder={g("form.whyPlaceholder")} autoComplete="off" data-goal-why /></div>

    <p className="go-preview" aria-live="polite" data-goal-preview>{preview()}</p>
    {!goal && full ? <p className="go-error" data-goals-full>{g("form.full")}</p> : error && !FIELDS.includes(error) && <p className="go-error" role="alert">{f.error(error)}</p>}
    <button className="go-big" disabled={pending || (!goal && full)} data-goal-save>{g(goal ? "form.save" : "form.create")}</button>
  </form>;
}
