import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getDaysOff, getModulesOff, getNewYear } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { withDaysOff } from "@/lib/days-off";
import { freshStartItems, freshStartOf, newYearToShow, yearRecap, type FreshStartItem, type YearRecap } from "@/lib/new-year";

/**
 * The New Year message for the home page, or null when there is none to show. Last year is only
 * read when it is; should that fail, the home page simply opens without the message.
 */
export async function loadNewYear(today: string): Promise<{ year: number; recap: YearRecap | null; items: FreshStartItem[] } | null> {
  const [user, settings] = await Promise.all([getCurrentUser(), getNewYear()]);
  if (!user || !settings) return null;
  const year = newYearToShow(today, settings.seen);
  if (year === null) return null;
  try {
    const supabase = await createClient();
    const off = (await getModulesOff()) ?? [];
    const [first, last] = [`${year - 1}-01-01`, `${year - 1}-12-31`];
    const [habitRows, logs, meals, moods] = await Promise.all([
      fetchAllRows((from, to) => supabase.from("habits").select("*").eq("user_id", user.id).order("id").range(from, to)),
      // All of them: a streak shown next to its habit may be older than last year.
      fetchAllRows((from, to) => supabase.from("habit_logs").select("habit_id, log_date, value, is_joker").eq("user_id", user.id)
        .order("log_date").order("habit_id").range(from, to)),
      // A module turned off is not talked about.
      off.includes("nutrition") ? [] : fetchAllRows((from, to) => supabase.from("meal_entries").select("entry_date").eq("user_id", user.id)
        .gte("entry_date", first).lte("entry_date", last).order("entry_date").order("id").range(from, to)),
      off.includes("humeur") ? [] : fetchAllRows((from, to) => supabase.from("mood_entries").select("entry_date, mood_score").eq("user_id", user.id)
        .gte("entry_date", first).lte("entry_date", last).order("entry_date").order("id").range(from, to)),
    ]);
    const habits = withDaysOff(habitRows, await getDaysOff(), today);
    return {
      year,
      recap: yearRecap({ habits, logs, meals, moods, year: year - 1 }),
      // Before migration 0042 the choice is the same for everything.
      items: settings.perItem ? freshStartItems({ habits, fresh: settings.fresh, start: freshStartOf(year), off, streaks: { logs, today } }) : [],
    };
  } catch {
    return null;
  }
}
