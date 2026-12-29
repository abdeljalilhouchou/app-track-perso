"use server";

import { format } from "date-fns";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { loadGoals } from "@/lib/goals-data";
import { isGoalId, type Goal } from "@/lib/goals";
import { isPhotoOf, logbook, readNote, type CampDates, type LogPage } from "@/lib/goals-log";
import { GOAL_PHOTOS, keepLogDates, loadLogRows, sealGoalNote } from "@/lib/goals-log-data";

type Refused = { error: string };
type Log = { error: null; supabase: Awaited<ReturnType<typeof createClient>>; userId: string; goal: Goal; dates: CampDates; today: string };

/** The signed-in person's goal, or the reason why it cannot be reached. */
async function openLog(id: unknown): Promise<Log | Refused> {
  if (!isGoalId(id)) return { error: "generic" };
  const supabase = await createClient(), { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const today = format(new Date(), "yyyy-MM-dd"), data = await loadGoals(today);
  if (data.state !== "ok") return { error: "schema" };
  const goal = data.goals.find((item) => item.id === id);
  return goal ? { error: null, supabase, userId: user.id, goal, dates: data.dates[goal.id] ?? {}, today } : { error: "generic" };
}

/** The page a sentence or a photo goes to, as it is stored now. */
async function openPage(id: unknown, camp: unknown): Promise<(Log & { page: LogPage }) | Refused> {
  const log = await openLog(id);
  if (log.error !== null) return log;
  const stored = await loadLogRows(log.supabase, log.userId, log.goal.id);
  if (stored.state !== "ok") return { error: stored.state === "schema" ? "schema" : "generic" };
  const page = logbook(log.goal, stored.rows, log.dates, log.today).find((item) => item.key === camp);
  return page ? { ...log, page } : { error: "generic" };
}

async function write({ supabase, userId, goal, page }: Log & { page: LogPage }, values: { note: string; secret: string | null } | { photo: string | null }): Promise<ActionResult> {
  const { error } = await supabase.from("goal_pages").upsert(
    { goal_id: goal.id, user_id: userId, camp: page.key, reached_on: page.on, ...values, updated_at: new Date().toISOString() }, { onConflict: "goal_id,camp" });
  if (error) return fail("generic");
  revalidatePath("/objectifs/[id]", "page");
  return ok;
}

/** Stores the days of the camps reached: called by the page of a goal when some are missing. */
export async function syncGoalLog(id: string): Promise<ActionResult> {
  const log = await openLog(id);
  if (log.error !== null) return log;
  return (await keepLogDates(log.supabase, log.userId, log.goal, log.dates, log.today)) ? fail("generic") : ok;
}

export async function saveGoalNote(id: string, camp: string, text: string): Promise<ActionResult> {
  const note = readNote(text);
  if (note === null) return fail("generic");
  const log = await openPage(id, camp);
  return log.error !== null ? log : write(log, sealGoalNote(note, log.userId, log.goal.id, log.page.key));
}

/** Puts a photo already sent to the bucket on a page, or takes it off (`path` null). The one before is deleted. */
export async function saveGoalPhoto(id: string, camp: string, path: string | null): Promise<ActionResult> {
  const log = await openPage(id, camp);
  if (log.error !== null) return log;
  if (path !== null && !isPhotoOf(path, log.userId, log.goal.id)) return fail("generic");
  const result = await write(log, { photo: path }), old = log.page.photo;
  if (!result.error && old && old !== path) await log.supabase.storage.from(GOAL_PHOTOS).remove([old]);
  return result;
}
