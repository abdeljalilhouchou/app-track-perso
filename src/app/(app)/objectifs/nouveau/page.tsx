import { GoalForm } from "@/components/goals/goal-form";
import { MAX_GOALS } from "@/lib/goals";
import { loadGoalSources } from "@/lib/goals-data";
import { goalsForPage } from "@/lib/goals-page";

export default async function NouvelObjectifPage() {
  const page = await goalsForPage();
  if (!page) return null;
  return <GoalForm goal={null} sources={await loadGoalSources(page.today)} today={page.today} full={page.goals.filter((goal) => goal.status === "active").length >= MAX_GOALS} />;
}
