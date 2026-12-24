import { notFound } from "next/navigation";
import { format } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getNewYear } from "@/lib/supabase/read-context";
import { HabitDetail } from "@/components/habits/detail/habit-detail";
import { withCountsFrom } from "@/lib/habits-v2";
import { isUuid } from "@/lib/actions/validation";
import { fetchAllRows } from "@/lib/paging";

export default async function HabitDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [{ data: habit }, newYear, logs] = await Promise.all([
    supabase.from("habits").select("*").eq("id", id).eq("user_id", user.id).maybeSingle(),
    getNewYear(),
    fetchAllRows((from, to) =>
      supabase.from("habit_logs").select("habit_id, log_date, value, is_joker, note, source").eq("habit_id", id).eq("user_id", user.id)
        .order("log_date").order("id").range(from, to)),
  ]);
  if (!habit) notFound();

  return (
    <HabitDetail
      // After a fresh start, the streak and the rate count from that day; the record and the calendar stay.
      habit={withCountsFrom([habit], newYear?.fresh)[0]}
      logs={logs.map((log) => ({ ...log, value: log.value === null ? null : Number(log.value), is_joker: !!log.is_joker }))}
      today={format(new Date(), "yyyy-MM-dd")}
    />
  );
}
