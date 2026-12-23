/**
 * Skill goals: each step has a result to reach (seconds or repetitions). A step is mastered once
 * that result was reached on GOAL_DAYS different days, so one lucky try is not enough.
 */

export const GOAL_DAYS = 3;
/** The highest results the database accepts for a skill result. */
export const MAX_GOAL = { hold: 7200, reps: 500 } as const;
const DEFAULT_GOAL = { hold: 20, reps: 5 } as const;

type Measure = "hold" | "reps";

/** Starting goals of the proposed skills, one per step; the person can change them. */
const PRESET_GOALS: Record<string, { measure: Measure; goals: number[] }> = {
  handstand: { measure: "hold", goals: [30, 45, 5, 15] },
  l_sit: { measure: "hold", goals: [30, 20, 15, 15] },
  muscle_up: { measure: "reps", goals: [8, 6, 5, 3] },
  front_lever: { measure: "hold", goals: [20, 15, 10, 10] },
  back_lever: { measure: "hold", goals: [20, 15, 10, 10] },
  planche: { measure: "hold", goals: [30, 15, 10, 5] },
};

type Log = { logged_on: string; step_index: number | null; reps?: number | null; hold_seconds?: number | null };
export type SkillLike = {
  skill_key?: string; current_step: number; progression_steps: string[]; measurement_type: Measure;
  /** Empty or missing (before migration 0041): the proposed goals are used. */
  step_goals?: number[] | null;
  logs: Log[];
};

export const isGoal = (value: unknown, measure: Measure): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_GOAL[measure];

export const defaultGoal = (measure: Measure): number => DEFAULT_GOAL[measure];

/** Goals to propose for a skill of `count` steps. */
export function proposedGoals(skillKey: string | undefined, measure: Measure, count: number): number[] {
  const preset = skillKey ? PRESET_GOALS[skillKey] : undefined;
  if (preset && preset.measure === measure && preset.goals.length === count) return [...preset.goals];
  return Array.from({ length: count }, () => DEFAULT_GOAL[measure]);
}

/** One goal per step: the person's own, or the proposed ones when they are missing or do not match the steps. */
export function skillGoals(skill: Pick<SkillLike, "skill_key" | "progression_steps" | "measurement_type" | "step_goals">): number[] {
  const own = skill.step_goals;
  if (own && own.length === skill.progression_steps.length && own.every((goal) => isGoal(goal, skill.measurement_type))) return own;
  return proposedGoals(skill.skill_key, skill.measurement_type, skill.progression_steps.length);
}

export type StepProgress = { goal: number; best: number; days: number; mastered: boolean };

/** Where a step stands: its goal, the best result and on how many days the goal was reached (at most GOAL_DAYS). */
export function stepProgress(skill: SkillLike, index: number): StepProgress {
  const goal = skillGoals(skill)[index] ?? DEFAULT_GOAL[skill.measurement_type];
  let best = 0;
  const days = new Set<string>();
  for (const log of skill.logs) {
    if (log.step_index !== index) continue;
    const value = log.hold_seconds ?? log.reps ?? 0;
    best = Math.max(best, value);
    if (value >= goal) days.add(log.logged_on);
  }
  return { goal, best, days: Math.min(GOAL_DAYS, days.size), mastered: days.size >= GOAL_DAYS };
}

export type DayBest = { date: string; value: number };

/** The best result of each day on a step, oldest first: one point per day on the curve. */
export function dailyBest(skill: Pick<SkillLike, "logs">, index: number): DayBest[] {
  const best = new Map<string, number>();
  for (const log of skill.logs) if (log.step_index === index) best.set(log.logged_on, Math.max(best.get(log.logged_on) ?? 0, log.hold_seconds ?? log.reps ?? 0));
  return [...best].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

/** The step being worked on, from 1; a skill not started yet is on its first step. */
export const activeStep = (skill: Pick<SkillLike, "current_step" | "progression_steps">) =>
  Math.min(Math.max(1, skill.current_step), Math.max(1, skill.progression_steps.length));

/** Steps really behind the person: those before the current one, and the current one once mastered. */
export function masteredSteps(skill: SkillLike): number {
  if (!skill.progression_steps.length) return 0;
  const active = activeStep(skill);
  return active - 1 + (stepProgress(skill, active - 1).mastered ? 1 : 0);
}

/** The next step is offered once the current one is mastered, and when there is a next one. */
export function readyForNextStep(skill: SkillLike): boolean {
  const active = activeStep(skill);
  return active < skill.progression_steps.length && stepProgress(skill, active - 1).mastered;
}
