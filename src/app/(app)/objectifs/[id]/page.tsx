import { GoalView } from "@/components/goals/goal-view";
import { goalWithLog } from "@/lib/goals-page";

export default async function ObjectifPage({ params }: { params: Promise<{ id: string }> }) {
  const page = await goalWithLog((await params).id);
  if (!page) return null;
  const { goal, goals, log, userId, today } = page;
  return <GoalView key={goal.id} goal={goal} log={log} userId={userId} others={goals.filter((item) => item.status === "active" && item.id !== goal.id)} today={today} />;
}
