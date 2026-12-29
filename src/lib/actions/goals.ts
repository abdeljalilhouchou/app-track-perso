"use server";

import { format } from "date-fns";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadGoals, startOf } from "@/lib/goals-data";
import { freeColor, freePeak, isDate, isGoalId, MAX_WEEK_CAMPS, nextCamp, progress, readSteps, validateGoal } from "@/lib/goals";
import { GOAL_PHOTOS, keepLogDates } from "@/lib/goals-log-data";
import { addDays, weekStart } from "@/lib/habits-v2";

type Client = Awaited<ReturnType<typeof createClient>>;
const todayKey = () => format(new Date(), "yyyy-MM-dd");
const clean = (value: number) => Math.round(value * 100) / 100;

function goalFail(error: { message: string; code?: string }): ActionResult {
  // The only unique rule is one goal under way per mountain: a sixth one was refused.
  if (error.code === "23505") return fail("limit");
  if (error.code === "42P01" || error.code === "PGRST205" || error.message.toLowerCase().includes("schema cache")) return fail("schema");
  return fail("generic");
}

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

function refresh() {
  for (const path of ["/objectifs", "/dashboard", "/bilan"]) revalidatePath(path);
  revalidatePath("/objectifs/[id]", "page");
}

async function activeGoals(supabase: Client, userId: string) {
  const { data, error } = await supabase.from("goals").select("id, peak, color").eq("user_id", userId).eq("status", "active");
  return { rows: data ?? [], error };
}

/** Creates a goal, or changes one (its kind stays). Returns its id. */
export async function saveLifeGoal(input: Record<string, unknown>): Promise<ActionResult & { id?: string }> {
  if (!input || typeof input !== "object") return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const today = todayKey();
  if (input.id !== undefined && input.id !== null) {
    if (!isGoalId(input.id)) return fail("generic");
    const { data: before, error: readError } = await supabase.from("goals").select("*").eq("id", input.id).eq("user_id", user.id).maybeSingle();
    if (readError) return goalFail(readError);
    if (!before) return fail("generic");
    const checked = validateGoal({ ...input, kind: before.kind }, today, before.due_on);
    if ("error" in checked) return fail(checked.error);
    const { value } = checked;
    if (value.kind === "run" && value.target! <= Number(before.start_value)) return fail("already");
    let share = Number(before.start_share);
    if (value.sourceId !== before.source_id) {
      const start = await startOf(value.kind, value.sourceId, today);
      if (!start) return fail("source");
      if (start.share >= 1) return fail("already");
      share = start.share;
    }
    // The steps' ticks are the database's, so that an old form cannot undo them.
    const ticked = new Map(readSteps(before.steps).map((step) => [step.id, step.done]));
    const { error } = await supabase.from("goals").update({
      name: value.name, icon: value.icon, why: value.why, due_on: value.due, source_id: value.sourceId, start_share: share, unit: value.unit,
      ...(value.target === null ? {} : { target: value.target }), ...(value.kind === "count" ? { current_value: value.current } : {}),
      ...(value.kind === "steps" ? { steps: value.steps.map((step) => ({ ...step, done: ticked.get(step.id) ?? false })) } : {}),
      updated_at: new Date().toISOString(),
    }).eq("id", input.id).eq("user_id", user.id);
    if (error) return goalFail(error);
    refresh();
    return { error: null, id: input.id };
  }

  const checked = validateGoal(input, today);
  if ("error" in checked) return fail(checked.error);
  const { value } = checked;
  const [start, active] = await Promise.all([startOf(value.kind, value.sourceId, today), activeGoals(supabase, user.id)]);
  if (active.error) return goalFail(active.error);
  if (!start) return fail("source");
  const share = value.kind === "count" ? Math.min(1, value.current / value.target!) : start.share;
  if (share >= 1 || (value.kind === "run" && value.target! <= start.from)) return fail("already");
  const peak = freePeak(active.rows.map((row) => row.peak));
  if (peak === null) return fail("limit");
  const { data, error } = await supabase.from("goals").insert({
    user_id: user.id, name: value.name, icon: value.icon, color: freeColor(active.rows.map((row) => row.color)), why: value.why, kind: value.kind, source_id: value.sourceId,
    unit: value.unit, start_value: start.from, target: value.target, current_value: value.current, start_share: Math.round(share * 1e5) / 1e5,
    steps: value.steps.map((step) => ({ ...step, done: false })), started_on: today, due_on: value.due, peak, status: "active",
  }).select("id").single();
  if (error) return goalFail(error);
  refresh();
  return { error: null, id: data.id };
}

/** Moves a number kept by hand, or the amount set aside for a savings goal (the one Budget shows). */
export async function addToLifeGoal(id: string, amount: number): Promise<ActionResult> {
  if (!isGoalId(id) || typeof amount !== "number" || !Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000) return fail("target");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data: goal, error } = await supabase.from("goals").select("kind, source_id, current_value").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error) return goalFail(error);
  if (goal?.kind === "count") {
    const { error: saveError } = await supabase.from("goals").update({ current_value: clean(Math.max(0, Number(goal.current_value) + amount)), updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
    if (saveError) return goalFail(saveError);
  } else if (goal?.kind === "savings" && goal.source_id) {
    const { data: saving, error: readError } = await supabase.from("budget_goals").select("saved").eq("id", goal.source_id).eq("user_id", user.id).maybeSingle();
    if (readError || !saving) return fail("source");
    const { error: saveError } = await supabase.from("budget_goals").update({ saved: clean(Math.max(0, Number(saving.saved) + amount)), updated_at: new Date().toISOString() }).eq("id", goal.source_id).eq("user_id", user.id);
    if (saveError) return goalFail(saveError);
    revalidatePath("/budget", "layout");
  } else return fail("generic");
  refresh();
  return ok;
}

export async function setLifeGoalStep(id: string, stepId: string, done: boolean): Promise<ActionResult> {
  if (!isGoalId(id) || typeof stepId !== "string" || typeof done !== "boolean") return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data: goal, error } = await supabase.from("goals").select("kind, steps").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error) return goalFail(error);
  const steps = readSteps(goal?.steps);
  if (goal?.kind !== "steps" || !steps.some((step) => step.id === stepId)) return fail("generic");
  const { error: saveError } = await supabase.from("goals").update({ steps: steps.map((step) => (step.id === stepId ? { ...step, done } : step)), updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  if (saveError) return goalFail(saveError);
  refresh();
  return ok;
}

/** Pauses a goal, takes it up again (on a free mountain), or keeps it as a souvenir once at the summit. */
export async function setLifeGoalStatus(id: string, status: "active" | "paused" | "reached"): Promise<ActionResult> {
  if (!isGoalId(id) || !["active", "paused", "reached"].includes(status)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const today = todayKey(), patch: Record<string, unknown> = { status, reached_on: null };
  if (status === "active") {
    const [{ data: goal }, active] = await Promise.all([supabase.from("goals").select("peak, color").eq("id", id).eq("user_id", user.id).maybeSingle(), activeGoals(supabase, user.id)]);
    if (active.error) return goalFail(active.error);
    if (!goal) return fail("generic");
    const others = active.rows.filter((row) => row.id !== id), taken = others.map((row) => row.peak), peak = taken.includes(goal.peak) ? freePeak(taken) : goal.peak;
    if (peak === null) return fail("limit");
    patch.peak = peak;
    if (others.some((row) => row.color === goal.color)) patch.color = freeColor(others.map((row) => row.color));
  }
  if (status === "reached") {
    const data = await loadGoals(today), goal = data.state === "ok" ? data.goals.find((item) => item.id === id) : null;
    if (!goal || progress(goal) < 1) return fail("generic");
    // The days of its camps too: they are read from the same place.
    await keepLogDates(supabase, user.id, goal, data.state === "ok" ? data.dates[id] ?? {} : {}, today);
    // The souvenir keeps its own figures, whatever becomes of what it was linked to.
    Object.assign(patch, { reached_on: today, target: goal.to > 0 ? clean(goal.to) : null, current_value: clean(goal.value), steps: goal.steps });
  }
  const { error } = await supabase.from("goals").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  if (error) return goalFail(error);
  refresh();
  return ok;
}

export async function deleteLifeGoal(id: string): Promise<ActionResult> {
  if (!isGoalId(id)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  // Before migration 0046 there is nothing to read here, and no photo to delete.
  const { data: pages } = await supabase.from("goal_pages").select("photo").eq("goal_id", id).eq("user_id", user.id);
  const { error } = await supabase.from("goals").delete().eq("id", id).eq("user_id", user.id);
  if (error) return goalFail(error);
  // The pages go with the goal; the files of their photos do not.
  const photos = (pages ?? []).flatMap((page) => (page.photo ? [page.photo] : []));
  if (photos.length) await supabase.storage.from(GOAL_PHOTOS).remove(photos);
  refresh();
  return ok;
}

/** Aims at a goal's next camp during the week starting `week` (this one or the next), three goals at most. */
export async function setLifeGoalWeek(id: string, week: string, on: boolean): Promise<ActionResult> {
  if (!isGoalId(id) || !isDate(week) || weekStart(week) !== week || typeof on !== "boolean") return fail("generic");
  const today = todayKey();
  // A day of margin either side, for time zones.
  if (week < weekStart(addDays(today, -1)) || week > addDays(weekStart(addDays(today, 1)), 7)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  let patch: { week_on: string | null; week_share: number | null } = { week_on: null, week_share: null };
  if (on) {
    const data = await loadGoals(today);
    if (data.state !== "ok") return fail("schema");
    const goal = data.goals.find((item) => item.id === id && item.status === "active"), camp = goal ? nextCamp(goal) : null;
    if (!camp) return fail("generic");
    if (data.goals.filter((item) => item.id !== id && item.status === "active" && item.weekOn === week).length >= MAX_WEEK_CAMPS) return fail("weekLimit");
    patch = { week_on: week, week_share: Math.round(camp.share * 1e5) / 1e5 };
  }
  const { error } = await supabase.from("goals").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  if (error) return goalFail(error);
  refresh();
  return ok;
}

