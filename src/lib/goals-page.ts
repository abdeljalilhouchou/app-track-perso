import "server-only";
import { format } from "date-fns";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser, isModuleOff } from "@/lib/supabase/read-context";
import { loadGoals } from "@/lib/goals-data";
import { isGoalId, type Goal } from "@/lib/goals";

/** What the inner pages of the module start with: the person's goals, or the list page when they cannot be shown. */
export async function goalsForPage(): Promise<{ goals: Goal[]; today: string } | null> {
  if (!(await getCurrentUser())) return null;
  if (await isModuleOff("objectifs")) redirect("/profil/modules");
  const today = format(new Date(), "yyyy-MM-dd"), data = await loadGoals(today);
  // Before migration 0045: the list page says it.
  if (data.state !== "ok") redirect("/objectifs");
  return { goals: data.goals, today };
}

export async function goalForPage(id: string): Promise<{ goal: Goal; goals: Goal[]; today: string } | null> {
  if (!isGoalId(id)) notFound();
  const page = await goalsForPage();
  if (!page) return null;
  const goal = page.goals.find((item) => item.id === id);
  return goal ? { ...page, goal } : notFound();
}
