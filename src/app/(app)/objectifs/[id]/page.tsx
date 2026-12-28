import { GoalView } from "@/components/goals/goal-view";
import { goalForPage } from "@/lib/goals-page";

export default async function ObjectifPage({ params }: { params: Promise<{ id: string }> }) {
  const page = await goalForPage((await params).id);
  if (!page) return null;
  const { goal, goals, today } = page;
  return <GoalView key={goal.id} goal={goal} others={goals.filter((item) => item.status === "active" && item.id !== goal.id)} today={today} />;
}
