"use client";

import { useState, type ReactNode } from "react";
import { useT } from "@/components/language-provider";
import { activeStep, GOAL_DAYS, masteredSteps, readyForNextStep, stepProgress } from "@/lib/calisthenics/skills";
import type { CalisthenicsData } from "@/lib/calisthenics/data";
import { SkillRing } from "./cali-before";
import { HoldTimer } from "./hold-timer";
import { SkillStepDetails } from "./skill-step-details";
import { ConfettiBurst } from "@/components/ui/confetti-burst";

type Skill = CalisthenicsData["skills"][number];
const VIOLET_INK = "#1a1033";
const clock = (seconds: number) => seconds >= 60 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `${seconds} s`;

/** Calisthenics "Progrès": one skill at a time, its ladder of steps and the next move. */
export function CaliSkills({ skills, busy, onEdit, onDelete, onAdvance, onHold, onDeleteLog, logger }: {
  skills: Skill[];
  busy: boolean;
  onEdit: (skill: Skill) => void;
  onDelete: (skill: Skill) => void;
  /** Moves the skill to its next step; offered once the current step is mastered. */
  onAdvance: (skill: Skill) => void;
  /** Saves a timed hold on the current step; `done` runs once saved. */
  onHold: (skill: Skill, stepIndex: number, seconds: number, done: () => void) => void;
  onDeleteLog: (id: string) => void;
  /** The result logger for the selected skill. */
  logger: (skill: Skill) => ReactNode;
}) {
  const t = useT();
  const v = (key: string, vars?: Record<string, string | number>) => t(`sport.calisthenicsUi.v2.${key}`, vars);
  const c = (key: string) => t(`sport.calisthenicsUi.${key}`);
  const [selectedId, setSelectedId] = useState(skills[0]?.id ?? "");
  const w = (key: string, vars?: Record<string, string | number>) => t(`sport.calisthenicsUi.v3.${key}`, vars);
  const [panel, setPanel] = useState<"timer" | "log" | null>(null);
  // The step whose details are open; undefined follows the current one.
  const [openStep, setOpenStep] = useState<number | null | undefined>(undefined);
  const skill = skills.find((item) => item.id === selectedId) ?? skills[0];
  // Confetti when the current step has just been mastered, not on opening a skill already there.
  const step = skill ? activeStep(skill) : 0;
  const won = skill ? stepProgress(skill, step - 1).mastered : false;
  const [seen, setSeen] = useState({ id: skill?.id, step, won });
  const [burst, setBurst] = useState(0);
  if (seen.id !== skill?.id || seen.step !== step || seen.won !== won) {
    if (won && !seen.won && seen.id === skill?.id && seen.step === step) setBurst(burst + 1);
    setSeen({ id: skill?.id, step, won });
  }
  if (!skill) return null;
  const unit = (value: number) => skill.measurement_type === "hold" ? clock(value) : `${value} reps`;
  const canAdvance = readyForNextStep(skill);
  const total = skill.progression_steps.length;
  const current = activeStep(skill);
  const progress = stepProgress(skill, current - 1);
  const timed = skill.measurement_type === "hold";
  const mastered = masteredSteps(skill);
  const toggle = (name: "timer" | "log") => setPanel((open) => open === name ? null : name);
  const sportInk = "color-mix(in srgb, var(--sport) 70%, var(--foreground))";

  return <div className="space-y-3" data-cali-skills>
    <ConfettiBurst trigger={burst} />
    {skills.length > 1 && <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label={c("skillsTitle")}>
      {skills.map((item) => {
        const active = item.id === skill.id;
        return <button key={item.id} type="button" aria-pressed={active} onClick={() => { setSelectedId(item.id); setPanel(null); setOpenStep(undefined); }} className="min-h-10 shrink-0 rounded-full px-3 text-[13px] font-semibold" style={active ? { border: "1.5px solid var(--habit)", background: "color-mix(in srgb, var(--habit) 16%, var(--surface))" } : { border: "1px solid var(--border)", color: "var(--foreground-muted)" }}>
          {item.name} · {masteredSteps(item)}/{item.progression_steps.length}
        </button>;
      })}
    </div>}

    <section className="space-y-4 rounded-3xl border p-4" style={{ background: "linear-gradient(160deg, color-mix(in srgb, var(--habit) 16%, var(--surface)), var(--surface) 60%)", borderColor: "color-mix(in srgb, var(--habit) 40%, var(--border))" }} aria-label={skill.name}>
      <div className="flex items-center gap-3.5">
        <SkillRing current={mastered} total={total} size={64} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl font-extrabold">{skill.name}</h3>
          <p className="mt-0.5 text-xs text-foreground-muted">{v("stepOf", { current, total, name: skill.progression_steps[current - 1] ?? "" })}</p>
        </div>
      </div>

      <div className="space-y-2.5 rounded-2xl border border-border bg-surface p-3.5" data-cali-goal>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13px] font-semibold">{w("goal.title")}</span>
          <span className="text-[22px] font-extrabold tabular-nums">{unit(progress.best)} <span className="text-sm font-semibold text-foreground-muted">/ {unit(progress.goal)}</span></span>
        </div>
        <span role="progressbar" aria-label={w("goal.title")} aria-valuemin={0} aria-valuemax={progress.goal} aria-valuenow={Math.min(progress.best, progress.goal)} className="block h-2.5 overflow-hidden rounded-full bg-surface-muted"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, (progress.best / progress.goal) * 100)}%`, background: progress.best >= progress.goal ? "var(--sport)" : "var(--habit)" }} /></span>
        <div className="flex items-center gap-2.5" data-cali-goal-days={progress.days}>
          <span aria-hidden className="flex gap-1">{Array.from({ length: GOAL_DAYS }, (_, day) => <span key={day} className="grid h-5 w-5 place-items-center rounded-full text-[11px] font-extrabold" style={day < progress.days ? { background: "var(--sport)", color: "#062016" } : { border: "1.5px solid var(--border)" }}>{day < progress.days ? "✓" : ""}</span>)}</span>
          <span className="text-xs text-foreground-muted">{progress.mastered ? w("goal.mastered") : w("goal.days", { done: progress.days, total: GOAL_DAYS })}</span>
        </div>
      </div>

      {canAdvance && <div className="space-y-2.5 rounded-2xl border p-3" style={{ background: "color-mix(in srgb, var(--sport) 10%, transparent)", borderColor: "color-mix(in srgb, var(--sport) 35%, transparent)" }} data-cali-advance>
        <p className="text-[13px]" style={{ color: sportInk }}>{w("goal.ready", { count: GOAL_DAYS })}</p>
        <button type="button" disabled={busy} className="module-primary w-full" style={{ minHeight: 44 }} onClick={() => { setPanel(null); setOpenStep(undefined); onAdvance(skill); }}>{v("advanceStep")}</button>
      </div>}
      {mastered === total && <p className="rounded-2xl p-3 text-center text-sm font-bold" style={{ background: "color-mix(in srgb, var(--sport) 14%, transparent)", color: sportInk }} data-cali-skill-done>{w("goal.allDone", { name: skill.name })}</p>}

      <div className={`grid gap-2 ${timed ? "grid-cols-2" : ""}`}>
        {timed && <button type="button" onClick={() => toggle("timer")} aria-expanded={panel === "timer"} className="min-h-12 rounded-xl px-2 text-[13px] font-bold" style={{ background: "var(--habit)", color: VIOLET_INK }} data-cali-timer>{w("timer.open")}</button>}
        <button type="button" onClick={() => toggle("log")} aria-expanded={panel === "log"} className={`min-h-12 rounded-xl px-2 text-[13px] font-bold ${timed ? "border border-border bg-surface" : ""}`} style={timed ? undefined : { background: "var(--habit)", color: VIOLET_INK }} data-cali-log>{timed ? w("goal.typeResult") : c("logResult")}</button>
      </div>

      {panel === "timer" && timed && <HoldTimer key={`${skill.id}-${current}`} goal={progress.goal} best={progress.best} busy={busy} onSave={(seconds, reset) => onHold(skill, current - 1, seconds, reset)} />}
      {panel === "log" && logger(skill)}

      <ol className="m-0 list-none p-0" data-cali-ladder>
        {skill.progression_steps.map((step, index) => {
          const own = stepProgress(skill, index);
          const state = index < current - 1 || (index === current - 1 && own.mastered) ? "done" : index === current - 1 ? "current" : "next";
          const last = index === skill.progression_steps.length - 1;
          const open = openStep === undefined ? index === current - 1 : openStep === index;
          return <li key={`${step}-${index}`} data-state={state} aria-current={index === current - 1 ? "step" : undefined} className="flex gap-3">
            <span className="flex flex-col items-center">
              <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold" style={state === "done" ? { background: "var(--habit)", color: VIOLET_INK } : state === "current" ? { background: "var(--sport)", color: "#062016", boxShadow: "0 0 0 4px color-mix(in srgb, var(--sport) 22%, transparent)" } : { border: "1.5px solid var(--border)", color: "var(--foreground-muted)" }}>{state === "done" ? "✓" : index + 1}</span>
              {!last && <span aria-hidden className="my-0.5 w-0.5 flex-1" style={{ minHeight: 14, background: state === "done" ? "var(--habit)" : "var(--border)" }} />}
            </span>
            <div className="min-w-0 flex-1 pb-3.5">
              <button type="button" aria-expanded={open} onClick={() => setOpenStep(open ? null : index)} className="flex min-h-11 w-full items-center gap-2 text-start" data-cali-step={index}>
              <span className="min-w-0 flex-1 pt-1">
              <span className={`block text-sm font-bold ${state === "next" ? "text-foreground-muted" : ""}`}>{step}</span>
              <span className="mt-0.5 block text-xs" style={{ color: state === "current" ? sportInk : "var(--foreground-muted)" }}>
                {[w("goal.step", { value: unit(own.goal) }), own.best > 0 ? v("bestResult", { value: unit(own.best) }) : null].filter(Boolean).join(" · ")}
              </span>
              </span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-foreground-muted transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
              </button>
              {open && <SkillStepDetails key={`${skill.id}-${index}`} skill={skill} index={index} goal={own.goal} unit={unit} busy={busy} onDeleteLog={onDeleteLog} />}
            </div>
          </li>;
        })}
      </ol>

      <div className="flex justify-end gap-1">
        <button type="button" className="min-h-10 rounded-xl px-3 text-[13px] font-semibold" style={{ color: "color-mix(in srgb, var(--habit) 70%, var(--foreground))" }} onClick={() => onEdit(skill)}>{w("editSkill")}</button>
        <button type="button" className="min-h-10 rounded-xl px-3 text-[13px] font-semibold text-danger" onClick={() => onDelete(skill)}>{c("remove")}</button>
      </div>
    </section>
  </div>;
}
