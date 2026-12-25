import type { createClient } from "@/lib/supabase/server";
import { computeStreak, longestStreakEver } from "@/lib/streak";
import { indexLogs, logCountsAsDone, longestStreak } from "@/lib/habits-v2";
import { fetchAllRows } from "@/lib/paging";
import { readDaysOff, withDaysOff } from "@/lib/days-off";
import { BADGES, computeLevel, computePoints, type Stats } from "@/lib/gamification";
import { isCalisthenicsSchemaReady } from "@/lib/calisthenics/config";
import { isRunningSchemaReady } from "@/lib/running/config";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const noCount = Promise.resolve({ count: 0, error: null });

export async function computeProfileStats(supabase: Supabase, userId: string): Promise<Stats> {
  const calisthenics = isCalisthenicsSchemaReady();
  const running = isRunningSchemaReady();
  const [
    habitCounts,
    workoutCounts,
    moodCounts,
    activeHabitCounts,
    allLogs,
    rawHabits,
    mealCounts,
    mealRows,
    profileGoals,
    moodRows,
    weightCounts,
    runRows,
    calisthenicsCounts,
    skillCounts,
  ] = await Promise.all([
    supabase.from("habit_logs").select("*", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("workouts").select("*", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("mood_entries").select("*", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("habits").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("archived", false),
    fetchAllRows((from, to) =>
      supabase.from("habit_logs").select("habit_id, log_date, value, is_joker").eq("user_id", userId).order("id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("habits").select("id, name, kind, goal_value, scheduled_days, target_per_week, created_at, joker_enabled").eq("user_id", userId).order("id").range(from, to)
    ),
    supabase.from("meal_entries").select("*", { count: "exact", head: true }).eq("user_id", userId),
    fetchAllRows((from, to) =>
      supabase
        .from("meal_entries")
        .select("entry_date, protein")
        .eq("user_id", userId)
        .order("id")
        .range(from, to)
    ),
    supabase.from("profiles").select("*").eq("id", userId).single(),
    fetchAllRows((from, to) =>
      supabase.from("mood_entries").select("entry_date").eq("user_id", userId).order("id").range(from, to)
    ),
    supabase.from("weight_logs").select("*", { count: "exact", head: true }).eq("user_id", userId),
    running
      ? fetchAllRows((from, to) =>
          supabase.from("running_sessions").select("distance_km").eq("user_id", userId).order("workout_id").range(from, to)
        )
      : Promise.resolve([] as { distance_km: number }[]),
    calisthenics
      ? supabase.from("workouts").select("*", { count: "exact", head: true }).eq("user_id", userId).eq("discipline", "calisthenics")
      : noCount,
    calisthenics
      ? supabase.from("calisthenics_skills").select("*", { count: "exact", head: true }).eq("user_id", userId).gte("current_step", 2)
      : noCount,
  ]);

  const failed = [habitCounts, workoutCounts, moodCounts, activeHabitCounts, mealCounts, profileGoals, weightCounts, calisthenicsCounts, skillCounts].find((r) => r.error);
  if (failed?.error) throw new Error("Impossible de charger les statistiques du profil.");

  // A slip on a habit to avoid, a joker or a counter short of its goal is not a check-in.
  const today = new Date().toISOString().slice(0, 10);
  const habitRows = withDaysOff(rawHabits, readDaysOff(profileGoals.data), today);
  const habitById = new Map(habitRows.map((habit) => [habit.id, habit]));
  const keptLogs = allLogs.filter((log) => { const habit = habitById.get(log.habit_id); return habit ? logCountsAsDone(habit, log) : true; });
  const logIndex = indexLogs(allLogs);
  const bestStreak = Math.max(0, ...habitRows.map((habit) => longestStreak(habit, logIndex.get(habit.id), today)));

  const proteinByDate = new Map<string, number>();
  for (const m of mealRows) {
    proteinByDate.set(m.entry_date, (proteinByDate.get(m.entry_date) ?? 0) + m.protein);
  }
  const nutritionLoggingStreak = computeStreak(new Set(proteinByDate.keys()));
  const goalProtein = profileGoals.data?.goal_protein ?? null;
  const proteinGoalHitDays = goalProtein
    ? Array.from(proteinByDate.values()).filter((p) => p >= goalProtein).length
    : 0;
  const distances = runRows.map((run) => Number(run.distance_km) || 0);

  return {
    habitLogsCount: habitRows.length ? keptLogs.length : habitCounts.count ?? 0,
    workoutsCount: workoutCounts.count ?? 0,
    moodEntriesCount: moodCounts.count ?? 0,
    activeHabitsCount: activeHabitCounts.count ?? 0,
    bestStreak,
    mealEntriesCount: mealCounts.count ?? 0,
    nutritionLoggingStreak,
    proteinGoalHitDays,
    moodBestStreak: longestStreakEver(new Set(moodRows.map((row) => row.entry_date))),
    weightLogsCount: weightCounts.count ?? 0,
    runsCount: distances.length,
    runningKm: Math.round(distances.reduce((sum, km) => sum + km, 0) * 10) / 10,
    longestRunKm: Math.max(0, ...distances),
    calisthenicsCount: calisthenicsCounts.count ?? 0,
    skillsSteppedUp: skillCounts.count ?? 0,
  };
}

export function summarizeProgress(stats: Stats) {
  const points = computePoints(stats);
  const level = computeLevel(points);
  const unlocked = BADGES.filter((b) => b.unlocked(stats));
  const locked = BADGES.filter((b) => !b.unlocked(stats));
  return { points, ...level, unlocked, locked };
}
