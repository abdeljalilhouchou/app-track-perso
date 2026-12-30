import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getBudgetSettings, getCurrentUser, getDaysOff, isModuleOff } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { sanitizeSettings } from "@/lib/budget";
import { addDays, keptDates, type HabitLite, type LogLite } from "@/lib/habits-v2";
import { withDaysOff, type DaysOff } from "@/lib/days-off";
import { masteredSteps, stepProgress, type SkillLike } from "@/lib/calisthenics/skills";
import { firstDays, type CampDates } from "@/lib/goals-log";
import { campValues, freeColor, GOAL_COLORS, GOAL_ICONS, GOAL_KINDS, mostPressing, readSteps, type Goal, type GoalColor, type GoalIcon, type GoalKind, type GoalStatus, type GoalStep } from "@/lib/goals";

type Row = Record<string, unknown>;
const num = (value: unknown) => { const number = Number(value); return Number.isFinite(number) ? number : 0; };
const str = (value: unknown) => (typeof value === "string" ? value : "");
const orNull = (value: unknown) => (typeof value === "string" && value ? value : null);

function toGoal(row: Row): Goal {
  return {
    id: str(row.id), name: str(row.name), why: str(row.why), unit: str(row.unit),
    icon: GOAL_ICONS.includes(row.icon as GoalIcon) ? (row.icon as GoalIcon) : "mountains",
    color: GOAL_COLORS.includes(row.color as GoalColor) ? (row.color as GoalColor) : freeColor([]),
    kind: GOAL_KINDS.includes(row.kind as GoalKind) ? (row.kind as GoalKind) : "count",
    status: row.status === "paused" || row.status === "reached" ? (row.status as GoalStatus) : "active",
    peak: Math.min(4, Math.max(0, num(row.peak))),
    startedOn: str(row.started_on), dueOn: str(row.due_on), reachedOn: orNull(row.reached_on),
    sourceId: orNull(row.source_id), sourceName: null, broken: false, tap: false, doneToday: false,
    from: num(row.start_value), to: num(row.target), value: num(row.current_value), startShare: num(row.start_share), currency: null,
    steps: readSteps(row.steps), weekOn: orNull(row.week_on), weekShare: row.week_share === null || row.week_share === undefined ? null : num(row.week_share),
  };
}

type Client = Awaited<ReturnType<typeof createClient>>;
const ids = (goals: Goal[], kind: GoalKind) => [...new Set(goals.flatMap((goal) => (goal.kind === kind && goal.sourceId ? [goal.sourceId] : [])))];

async function readHabits(supabase: Client, userId: string, wanted: string[], since: string, today: string, daysOff: DaysOff | null) {
  if (!wanted.length) return { habits: [] as HabitLite[], logs: [] as LogLite[] };
  const [rows, logs] = await Promise.all([
    fetchAllRows((from, to) => supabase.from("habits").select("*").eq("user_id", userId).in("id", wanted).order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("habit_logs").select("habit_id, log_date, value, is_joker").eq("user_id", userId).in("habit_id", wanted)
      .gte("log_date", since).lte("log_date", today).order("log_date").order("habit_id").range(from, to)),
  ]);
  return { habits: withDaysOff(rows, daysOff, today) as HabitLite[], logs: logs as LogLite[] };
}

async function readSavings(supabase: Client, userId: string, wanted: string[] | null) {
  if (wanted && !wanted.length) return [];
  const query = supabase.from("budget_goals").select("*").eq("user_id", userId);
  const [{ data, error }, accounts, settings] = await Promise.all([
    wanted ? query.in("id", wanted) : query.order("position").order("id"),
    supabase.from("budget_accounts").select("id, currency").eq("user_id", userId),
    getBudgetSettings(),
  ]);
  if (error) throw new Error(error.message);
  const main = sanitizeSettings(settings).currency;
  return (data ?? []).map((row) => ({
    id: row.id, name: row.name, saved: num(row.saved), target: num(row.target), due: row.due_on,
    currency: str(accounts.data?.find((account) => account.id === row.account_id)?.currency) || main,
  }));
}

async function readSkills(supabase: Client, userId: string, wanted: string[] | null) {
  if (wanted && !wanted.length) return [];
  const query = supabase.from("calisthenics_skills").select("*").eq("user_id", userId);
  const { data, error } = await (wanted ? query.in("id", wanted) : query.order("name").order("id"));
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const logs = await fetchAllRows((from, to) => supabase.from("calisthenics_skill_logs").select("id, skill_id, logged_on, step_index, reps, hold_seconds").eq("user_id", userId)
    .in("skill_id", data.map((row) => row.id)).order("logged_on").order("id").range(from, to));
  return data.map((row) => {
    const skill = { ...row, logs: logs.filter((log) => log.skill_id === row.id) } as SkillLike;
    const names = row.progression_steps.slice(0, row.target_step > 0 ? row.target_step : undefined), done = masteredSteps(skill);
    // The day each step was mastered: the first one after which the trials so far were enough.
    const days = [...new Set(skill.logs.map((log) => log.logged_on))].sort(), dates: CampDates = {};
    names.slice(0, done).forEach((_, i) => {
      const day = days.find((date) => stepProgress({ ...skill, logs: skill.logs.filter((log) => log.logged_on <= date) }, i).mastered);
      if (day) dates[`k${i}`] = day;
    });
    return { id: row.id, name: row.name, dates, steps: names.map((words, i): GoalStep => ({ id: `k${i}`, text: words, done: i < done })) };
  });
}

/** The runs since a day, with their distance. */
async function readRuns(supabase: Client, userId: string, since: string, today: string) {
  const workouts = await fetchAllRows((from, to) => supabase.from("workouts").select("id, workout_date").eq("user_id", userId).eq("discipline", "running")
    .gte("workout_date", since).lte("workout_date", today).order("workout_date").order("id").range(from, to));
  const dates = new Map(workouts.map((workout) => [workout.id, workout.workout_date])), all = [...dates.keys()], runs: { date: string; km: number }[] = [];
  for (let i = 0; i < all.length; i += 80) {
    const { data, error } = await supabase.from("running_sessions").select("workout_id, distance_km").eq("user_id", userId).in("workout_id", all.slice(i, i + 80));
    if (error) throw new Error(error.message);
    for (const run of data ?? []) runs.push({ date: dates.get(run.workout_id)!, km: num(run.distance_km) });
  }
  return runs;
}
const longest = (runs: { date: string; km: number }[], since: string) => Math.round(runs.reduce((best, run) => (run.date >= since ? Math.max(best, run.km) : best), 0) * 100) / 100;

/** `dates`: for each goal, the day its camps were reached, when what it is linked to tells it. */
export type GoalsData = { state: "schema" } | { state: "ok"; goals: Goal[]; dates: Record<string, CampDates> };

/**
 * Every goal of the person, its figures read where they already live: days of a habit, amounts of
 * Budget, runs, steps of a skill. "schema" before migration 0045.
 */
export const loadGoals = cache(async (today: string): Promise<GoalsData> => {
  const user = await getCurrentUser();
  if (!user) return { state: "ok", goals: [], dates: {} };
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").select("*").eq("user_id", user.id).order("created_at").order("id");
  if (error) return { state: "schema" };
  return { state: "ok", ...(await fillGoals(supabase, user.id, (data ?? []) as Row[], today, await getDaysOff())) };
});

/**
 * The figures of these rows of goals, all of one person. The savings of Budget are read with the
 * settings of the person signed in: never pass here the savings goals of someone else.
 */
export async function fillGoals(supabase: Client, userId: string, rows: Row[], today: string, daysOff: DaysOff | null): Promise<{ goals: Goal[]; dates: Record<string, CampDates> }> {
  const goals = rows.map(toGoal);
  // A souvenir keeps its own figures: nothing to read for it.
  const live = goals.filter((goal) => goal.status !== "reached");
  const first = (kind: GoalKind) => live.filter((goal) => goal.kind === kind).map((goal) => goal.startedOn).sort()[0] ?? null;
  const runsSince = first("run");
  const [{ habits, logs }, savings, skills, runs] = await Promise.all([
    readHabits(supabase, userId, ids(live, "habit"), first("habit") ?? today, today, daysOff),
    readSavings(supabase, userId, ids(live, "savings")),
    readSkills(supabase, userId, ids(live, "skill")),
    runsSince ? readRuns(supabase, userId, runsSince, today) : [],
  ]);
  const dates: Record<string, CampDates> = {};
  return {
    dates,
    goals: goals.map((goal): Goal => {
      if (goal.status === "reached") return goal;
      if (goal.kind === "habit") {
        const habit = habits.find((item) => item.id === goal.sourceId);
        if (!habit) return { ...goal, broken: true };
        const kept = keptDates(habit, logs, goal.startedOn, today, today);
        dates[goal.id] = firstDays(campValues(goal.from, goal.to), [...kept].sort().map((date, i) => ({ date, value: i + 1 })));
        return { ...goal, sourceName: habit.name, value: kept.size, doneToday: kept.has(today), tap: (habit.kind ?? "check") === "check" };
      }
      if (goal.kind === "savings") {
        const saving = savings.find((item) => item.id === goal.sourceId);
        return saving ? { ...goal, sourceName: saving.name, value: saving.saved, to: saving.target, currency: saving.currency } : { ...goal, broken: true };
      }
      if (goal.kind === "skill") {
        const skill = skills.find((item) => item.id === goal.sourceId);
        if (skill) dates[goal.id] = skill.dates;
        return skill ? { ...goal, sourceName: skill.name, steps: skill.steps } : { ...goal, steps: [], broken: true };
      }
      if (goal.kind !== "run") return goal;
      dates[goal.id] = firstDays(campValues(goal.from, goal.to, true), runs.filter((run) => run.date >= goal.startedOn).map((run) => ({ date: run.date, value: run.km })));
      return { ...goal, value: Math.max(goal.from, longest(runs, goal.startedOn)) };
    }),
  };
}

export type GoalSources = {
  habits: { id: string; name: string }[];
  /** Null when the Budget module is off. */
  savings: { id: string; name: string; saved: number; target: number; due: string | null; currency: string }[] | null;
  skills: { id: string; name: string; steps: number; done: number }[];
  /** The longest run of the last three months: where a running goal starts from. */
  longestRun: number;
};
/** How far back the longest run is looked for when a running goal starts. */
const RUN_DAYS = 90;

/** What a goal can be linked to. */
export async function loadGoalSources(today: string): Promise<GoalSources> {
  const user = await getCurrentUser();
  if (!user) return { habits: [], savings: null, skills: [], longestRun: 0 };
  const supabase = await createClient(), since = addDays(today, -RUN_DAYS);
  const [habits, savings, skills, runs] = await Promise.all([
    fetchAllRows((from, to) => supabase.from("habits").select("id, name, position").eq("user_id", user.id).eq("archived", false).order("position").order("id").range(from, to)),
    getBudgetSettings().then((settings) => (sanitizeSettings(settings).enabled ? readSavings(supabase, user.id, null) : null)),
    readSkills(supabase, user.id, null),
    readRuns(supabase, user.id, since, today),
  ]);
  return {
    habits: habits.map(({ id, name }) => ({ id, name })), savings, longestRun: longest(runs, since),
    skills: skills.map((skill) => ({ id: skill.id, name: skill.name, steps: skill.steps.length, done: skill.steps.filter((step) => step.done).length })),
  };
}

/** Where a goal would start from today: the base of the climb and the share already done; null when what it is linked to is gone. */
export async function startOf(kind: GoalKind, sourceId: string | null, today: string): Promise<{ from: number; share: number } | null> {
  if (kind !== "savings" && kind !== "skill" && kind !== "run" && kind !== "habit") return { from: 0, share: 0 };
  const sources = await loadGoalSources(today);
  if (kind === "run") return { from: sources.longestRun, share: 0 };
  if (kind === "habit") return sources.habits.some((habit) => habit.id === sourceId) ? { from: 0, share: 0 } : null;
  if (kind === "savings") {
    const saving = sources.savings?.find((item) => item.id === sourceId);
    return saving ? { from: 0, share: Math.min(1, saving.target > 0 ? saving.saved / saving.target : 0) } : null;
  }
  const skill = sources.skills.find((item) => item.id === sourceId);
  return skill && skill.steps ? { from: 0, share: skill.done / skill.steps } : null;
}

/** The goals under way for the other pages (home, review): empty when the module is off, not ready, or cannot be read. */
export async function loadActiveGoals(today: string): Promise<Goal[] | null> {
  try {
    if (await isModuleOff("objectifs")) return null;
    const data = await loadGoals(today);
    return data.state === "ok" ? data.goals.filter((goal) => goal.status === "active") : null;
  } catch {
    return null;
  }
}

/** The home line: the goal that needs the most attention. */
export async function loadPressingGoal(today: string): Promise<Goal | null> {
  return mostPressing((await loadActiveGoals(today)) ?? [], today);
}
