import { redirect } from "next/navigation";
import { GoalForm } from "@/components/goals/goal-form";
import { loadGoalSources } from "@/lib/goals-data";
import { goalForPage } from "@/lib/goals-page";

export default async function ModifierObjectifPage({ params }: { params: Promise<{ id: string }> }) {
  const page = await goalForPage((await params).id);
  if (!page) return null;
  // A souvenir is kept as it was.
  if (page.goal.status === "reached") redirect(`/objectifs/${page.goal.id}`);
  return <GoalForm goal={page.goal} sources={await loadGoalSources(page.today)} today={page.today} full={false} />;
}
