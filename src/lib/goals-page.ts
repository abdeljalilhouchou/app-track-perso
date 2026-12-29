import "server-only";
import { format } from "date-fns";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, isModuleOff } from "@/lib/supabase/read-context";
import { createClient } from "@/lib/supabase/server";
import { loadGoals } from "@/lib/goals-data";
import { loadLogbook, type Logbook } from "@/lib/goals-log-data";
import { isGoalId, type Goal } from "@/lib/goals";
import type { CampDates } from "@/lib/goals-log";

/** What the inner pages of the module start with: the person's goals, or the list page when they cannot be shown. */
export async function goalsForPage(): Promise<{ goals: Goal[]; dates: Record<string, CampDates>; today: string } | null> {
  if (!(await getCurrentUser())) return null;
  if (await isModuleOff("objectifs")) redirect("/profil/modules");
  const today = format(new Date(), "yyyy-MM-dd"), data = await loadGoals(today);
  // Before migration 0045: the list page says it.
  if (data.state !== "ok") redirect("/objectifs");
  return { goals: data.goals, dates: data.dates, today };
}

export async function goalForPage(id: string): Promise<{ goal: Goal; goals: Goal[]; dates: Record<string, CampDates>; today: string } | null> {
  if (!isGoalId(id)) notFound();
  const page = await goalsForPage();
  if (!page) return null;
  const goal = page.goals.find((item) => item.id === id);
  return goal ? { ...page, goal } : notFound();
}

/** A goal with its logbook. */
export async function goalWithLog(id: string): Promise<{ goal: Goal; goals: Goal[]; log: Logbook; userId: string; today: string } | null> {
  const [page, user] = [await goalForPage(id), await getCurrentUser()];
  if (!page || !user) return null;
  const { goal, goals, dates, today } = page;
  return { goal, goals, today, userId: user.id, log: await loadLogbook(await createClient(), user.id, goal, dates[goal.id] ?? {}, today) };
}
