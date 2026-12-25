import { format } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getDaysOff } from "@/lib/supabase/read-context";
import { DaysOffView } from "@/components/habits/days-off/days-off-view";
import { fetchAllRows } from "@/lib/paging";

export default async function DaysOffPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const [settings, habits] = await Promise.all([
    getDaysOff(),
    fetchAllRows((from, to) => supabase.from("habits").select("id, name, icon, color, kind").eq("user_id", user.id).eq("archived", false)
      .order("position").order("id").range(from, to)),
  ]);
  // A habit to avoid has no day off: every day without a slip counts.
  return <DaysOffView habits={habits.filter((habit) => habit.kind !== "avoid")} settings={settings} today={format(new Date(), "yyyy-MM-dd")} />;
}
