"use client";

import { useState, type PointerEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDeleteButton } from "@/components/ui/confirm-delete-button";
import { stepGuide } from "@/lib/calisthenics/skill-presets";
import { dailyBest, type DayBest } from "@/lib/calisthenics/skills";
import { formatLocalizedDate } from "@/lib/format-date";
import type { CalisthenicsData } from "@/lib/calisthenics/data";

type Skill = CalisthenicsData["skills"][number];
const SHOWN = 5;

/** What opens under a step: its guide, the curve towards the goal and every result, each one removable. */
export function SkillStepDetails({ skill, index, goal, unit, busy, onDeleteLog }: {
  skill: Skill;
  index: number;
  goal: number;
  unit: (value: number) => string;
  busy: boolean;
  onDeleteLog: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const w = (key: string, vars?: Record<string, string | number>) => t(`sport.calisthenicsUi.v3.stepInfo.${key}`, vars);
  const [all, setAll] = useState(false);
  const guide = stepGuide(skill.skill_key, index, skill.progression_steps[index] ?? "", language);
  const logs = skill.logs.filter((log) => log.step_index === index);
  const days = dailyBest(skill, index);
  const day = (date: string) => formatLocalizedDate(date, language, { day: "numeric", month: "short" });

  return <div className="mt-2.5 space-y-4 rounded-2xl border border-border bg-surface p-3.5" data-cali-step-details>
    {guide && <dl className="space-y-2.5 text-[13px] leading-relaxed" data-cali-guide>
      {([["how", guide.how], ["avoid", guide.avoid], ["help", guide.help]] as const).map(([key, text]) => <div key={key}>
        <dt className="text-xs font-bold text-foreground-muted">{w(key)}</dt>
        <dd className="m-0">{text}</dd>
      </div>)}
    </dl>}

    {days.length > 1 && <ProgressCurve days={days} goal={goal} unit={unit} day={day} label={w("curve")} goalLabel={w("goalLine", { value: unit(goal) })} />}

    <div className="space-y-1">
      <p className="text-xs font-bold text-foreground-muted">{w("results")}</p>
      {logs.length === 0 ? <p className="text-[13px] text-foreground-muted">{w("none")}</p> : <ul className="m-0 list-none divide-y divide-border p-0" data-cali-results>
        {(all ? logs : logs.slice(0, SHOWN)).map((log) => {
          const value = log.hold_seconds ?? log.reps ?? 0;
          return <li key={log.id} className="flex min-h-11 items-center gap-3">
            <span className="min-w-0 flex-1 text-[13px]"><span className="text-foreground-muted">{day(log.logged_on)}</span>{log.notes && <span className="block truncate text-xs text-foreground-muted">{log.notes}</span>}</span>
            <span className="text-sm font-bold tabular-nums">{value >= goal && <span aria-label={w("reached")} role="img" className="me-1.5" style={{ color: "color-mix(in srgb, var(--sport) 70%, var(--foreground))" }}>✓</span>}{unit(value)}</span>
            <ConfirmDeleteButton disabled={busy} title={w("removeTitle")} message={w("removeMessage", { value: unit(value), date: day(log.logged_on) })} onConfirm={() => onDeleteLog(log.id)} className="grid h-11 w-9 shrink-0 place-items-center rounded-xl text-foreground-muted hover:text-danger disabled:opacity-50">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
              <span className="sr-only">{w("remove", { value: unit(value), date: day(log.logged_on) })}</span>
            </ConfirmDeleteButton>
          </li>;
        })}
      </ul>}
      {logs.length > SHOWN && !all && <button type="button" onClick={() => setAll(true)} className="min-h-11 text-[13px] font-semibold" style={{ color: "color-mix(in srgb, var(--habit) 70%, var(--foreground))" }}>{w("showAll", { count: logs.length })}</button>}
    </div>
  </div>;
}

const W = 300, H = 110, PAD = 8;

/** Best result of each day, with the goal as a dashed line. The list below gives the same figures as text. */
function ProgressCurve({ days, goal, unit, day, label, goalLabel }: {
  days: DayBest[]; goal: number; unit: (value: number) => string; day: (date: string) => string; label: string; goalLabel: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const top = Math.max(goal, ...days.map((item) => item.value)) * 1.1;
  const start = Date.parse(days[0].date), span = Math.max(1, Date.parse(days[days.length - 1].date) - start);
  const points = days.map((item) => ({ x: PAD + ((Date.parse(item.date) - start) / span) * (W - 2 * PAD), y: H - PAD - (item.value / top) * (H - 2 * PAD) }));
  const goalY = H - PAD - (goal / top) * (H - 2 * PAD);
  const shown = Math.min(picked ?? days.length - 1, days.length - 1);
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * W;
    setPicked(points.reduce((near, point, i) => Math.abs(point.x - x) < Math.abs(points[near].x - x) ? i : near, 0));
  };
  return <figure data-cali-curve>
    <figcaption className="mb-1.5 flex items-baseline justify-between gap-3 text-xs"><span className="font-bold text-foreground-muted">{label}</span><span className="tabular-nums"><strong className="text-sm">{unit(days[shown].value)}</strong> <span className="text-foreground-muted">· {day(days[shown].date)}</span></span></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-pan-y" role="img" aria-label={`${label} : ${unit(days[0].value)} → ${unit(days[days.length - 1].value)}. ${goalLabel}`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setPicked(null)}>
      <rect width={W} height={H} fill="transparent" />
      <line x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} stroke="var(--border)" strokeWidth={1} />
      <line x1={PAD} x2={W - PAD} y1={goalY} y2={goalY} stroke="var(--foreground-muted)" strokeWidth={1} strokeDasharray="4 4" />
      <line x1={points[shown].x} x2={points[shown].x} y1={PAD} y2={H - PAD} stroke="var(--border)" strokeWidth={1} />
      <polyline points={points.map((point) => `${point.x},${point.y}`).join(" ")} fill="none" stroke="var(--habit)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={points[shown].x} cy={points[shown].y} r={5} fill="var(--habit)" stroke="var(--surface)" strokeWidth={2} />
    </svg>
    <div className="mt-1 flex justify-between gap-2 text-[11px] text-foreground-muted" dir="ltr"><span>{day(days[0].date)}</span><span className="flex items-center gap-1.5"><span aria-hidden className="w-4 border-t border-dashed border-foreground-muted" />{goalLabel}</span><span>{day(days[days.length - 1].date)}</span></div>
  </figure>;
}
