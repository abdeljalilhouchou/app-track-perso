import { format, getISODay, startOfWeek, subDays, subWeeks } from "date-fns";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { INVITE_COOKIE, invitePath, isToken } from "@/lib/friends";
import { getCurrentUser, getDaysOff, getModulesOff, getNewYear } from "@/lib/supabase/read-context";
import { buildInsights } from "@/lib/dashboard";
import { computeProfileStats, summarizeProgress } from "@/lib/profile-stats";
import { addDays, currentStreak, dayState, indexLogs, isFlexible, isResting, keptDates, weekStart as habitWeekStart, weekTarget, withCountsFrom } from "@/lib/habits-v2";
import { withDaysOff } from "@/lib/days-off";
import { dayProgress, usualMeals, type WeekDay } from "@/lib/home";
import { HomeNow, type DayBar, type HomeHabit } from "@/components/dashboard/home-view";
import { HomeWeek } from "@/components/dashboard/home-week";
import { SkyHero } from "@/components/dashboard/sky-hero";
import { PushInvite } from "@/components/notifications/push-invite";
import { FirstSteps } from "@/components/onboarding/first-steps";
import { getLanguage, getT } from "@/lib/i18n/get-dictionary";
import { fetchAllRows } from "@/lib/paging";
import { loadBudgetSummary } from "@/lib/budget-data";
import { BudgetTile } from "@/components/budget/budget-tile";
import { loadNotesSummary } from "@/lib/notes-data";
import { NotesTile } from "@/components/notes/notes-tile";
import { loadEveningSummary } from "@/lib/evening-data";
import { loadNewYear } from "@/lib/new-year-data";
import { NewYearDialog } from "@/components/new-year/new-year-dialog";
import { loadActiveGoals } from "@/lib/goals-data";
import { mostPressing } from "@/lib/goals";
import { GoalLine } from "@/components/goals/goal-line";
import { JanuaryCard } from "@/components/goals/january-card";
import { Icon } from "@/components/ui/icon";

export default async function DashboardPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  // A friend's invitation opened before signing in (see the proxy, which forgets it once shown).
  const invite = (await cookies()).get(INVITE_COOKIE)?.value;
  if (isToken(invite)) redirect(invitePath(invite));

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  const since30 = format(subDays(today, 30), "yyyy-MM-dd");
  const since60 = format(subDays(today, 60), "yyyy-MM-dd");
  const since10w = format(subWeeks(today, 10), "yyyy-MM-dd");

  const [
    t,
    language,
    profileResult,
    habitRows,
    habitLogs,
    workouts,
    moodRows,
    mealRows,
    todayWaterResult,
    weightRows,
    stats,
    budget,
    notesSummary,
    eveningSummary,
    modulesOff,
    newYearSettings,
    newYear,
    goals,
  ] = await Promise.all([
    getT(),
    getLanguage(),
    supabase
      .from("profiles")
      .select("display_name, goal_calories, goal_protein, goal_carbs, goal_fat, water_goal_ml, caffeine_limit_mg, sugar_limit_g, sport_weekly_goal, reminder_time")
      .eq("id", user.id)
      .single(),
    fetchAllRows((from, to) =>
      supabase.from("habits").select("*").eq("user_id", user.id).eq("archived", false)
        .order("position").order("id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("habit_logs").select("habit_id, log_date, value, is_joker").eq("user_id", user.id).gte("log_date", since10w)
        .order("log_date").order("habit_id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("workouts").select("*").eq("user_id", user.id).gte("workout_date", since10w)
        .order("workout_date", { ascending: false }).order("id", { ascending: false }).range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("mood_entries").select("*").eq("user_id", user.id).gte("entry_date", since30)
        .order("entry_date").order("id").range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase.from("meal_entries")
        .select("entry_date, meal_type, food_name, calories, protein, carbs, fat, sugar, caffeine, unit, quantity_grams, id")
        .eq("user_id", user.id).gte("entry_date", since30)
        .order("entry_date").order("id").range(from, to)
    ),
    supabase.from("water_logs").select("ml").eq("user_id", user.id).eq("entry_date", todayStr).maybeSingle(),
    fetchAllRows((from, to) =>
      supabase.from("weight_logs").select("*").eq("user_id", user.id).gte("entry_date", since60)
        .order("entry_date").order("id").range(from, to)
    ),
    computeProfileStats(supabase, user.id),
    loadBudgetSummary(todayStr),
    loadNotesSummary(todayStr),
    loadEveningSummary(todayStr),
    getModulesOff(),
    getNewYear(),
    loadNewYear(todayStr),
    loadActiveGoals(todayStr),
  ]);
  const habits = withDaysOff(withCountsFrom(habitRows, newYearSettings?.fresh), await getDaysOff(), todayStr);
  // A module turned off shows nothing here: its data stays, unread.
  const off = modulesOff ?? [];
  const moodEntries = off.includes("humeur") ? [] : moodRows;
  const meals = off.includes("nutrition") ? [] : mealRows;
  const weightLogs = off.includes("nutrition") ? [] : weightRows;

  // First steps: has the person ever done each of these? (One row is enough to know.)
  const ever = async (table: "mood_entries" | "workouts" | "meal_entries" | "sleep_logs" | "push_subscriptions") => {
    const { data, error } = await supabase.from(table).select("id").eq("user_id", user.id).limit(1);
    return !error && (data?.length ?? 0) > 0;
  };
  const [everMood, everWorkout, everMeal, everSleep, everPush] = await Promise.all([
    moodRows.length > 0 || ever("mood_entries"),
    workouts.length > 0 || ever("workouts"),
    mealRows.length > 0 || ever("meal_entries"),
    ever("sleep_logs"),
    ever("push_subscriptions"),
  ]);

  if (profileResult.error) throw new Error("Impossible de charger le profil.");
  if (todayWaterResult.error) throw new Error("Impossible de charger l’hydratation du jour.");
  const profile = profileResult.data;
  const todayWater = todayWaterResult.data;

  const displayName = profile?.display_name || user.email?.split("@")[0] || "";
  const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
  const dateLabel = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${todayStr}T12:00:00`));
  const isoDay = getISODay(today);

  // Habits: what is due today and what is left, whatever the kind of habit.
  const logIndex = indexLogs(habitLogs);
  const kept = new Map(habits.map((h) => [h.id, keptDates(h, habitLogs, since10w, todayStr, todayStr)]));
  const dueToday = habits.filter((h) => {
    if (dayState(h, logIndex.get(h.id)?.get(todayStr), todayStr, todayStr) !== "off") return true;
    if (!isFlexible(h) || isResting(h, logIndex.get(h.id)?.get(todayStr), todayStr)) return false;
    const start = habitWeekStart(todayStr);
    let count = 0;
    for (let i = 0; i < 7; i++) if (kept.get(h.id)?.has(addDays(start, i))) count += 1;
    return count < weekTarget(h, start);
  });
  const habitDone = (id: string) => kept.get(id)?.has(todayStr) ?? false;
  const habitsDone = dueToday.filter((h) => habitDone(h.id)).length;
  const homeHabits: HomeHabit[] = dueToday
    .filter((h) => (h.kind ?? "check") !== "avoid")
    .map((h) => ({
      id: h.id, name: h.name, icon: h.icon, color: h.color, kind: h.kind ?? "check", moment: h.moment ?? "any",
      streak: currentStreak(h, logIndex.get(h.id), todayStr), weekly: isFlexible(h), done: habitDone(h.id),
      value: logIndex.get(h.id)?.get(todayStr)?.value ?? 0, goal: h.goal_value ?? undefined, auto: h.auto_source,
    }));

  // Meals, water and mood today.
  const todayMeals = meals.filter((m) => m.entry_date === todayStr);
  const kcal = Math.round(todayMeals.reduce((sum, m) => sum + m.calories, 0));
  const protein = Math.round(todayMeals.reduce((sum, m) => sum + m.protein, 0) * 10) / 10;
  const drinksMl = Math.round(todayMeals.filter((m) => m.unit === "ml").reduce((sum, m) => sum + m.quantity_grams, 0));
  const waterMl = (todayWater?.ml ?? 0) + drinksMl;
  const waterGoal = profile?.water_goal_ml ?? 2000;
  const moodToday = moodEntries.find((e) => e.entry_date === todayStr)?.mood_score ?? null;
  const kcalGoal = profile?.goal_calories ?? null;
  const proteinGoal = profile?.goal_protein ?? null;

  const day = dayProgress({ habitsDone, habitsTotal: dueToday.length, moodLogged: moodToday !== null, waterMl, waterGoal, kcal, kcalGoal, protein, proteinGoal, off });
  const number = (value: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);

  // Sport this week.
  const weekStartStr = format(startOfWeek(today, { weekStartsOn: 1 }), "yyyy-MM-dd");
  const weekWorkouts = workouts.filter((w) => w.workout_date >= weekStartStr);
  const sportGoal = profile?.sport_weekly_goal ?? 3;

  // The week, Monday first: what was planned and kept, workouts and mood.
  const moodByDate = new Map(moodEntries.map((e) => [e.entry_date, e.mood_score]));
  const week: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStartStr, i);
    const planned = date === todayStr ? dueToday : date > todayStr ? [] : habits.filter((h) => kept.get(h.id)?.has(date) || dayState(h, logIndex.get(h.id)?.get(date), date, todayStr) !== "off");
    return {
      date,
      habits: planned.length ? { done: planned.filter((h) => kept.get(h.id)?.has(date)).length, total: planned.length } : null,
      sport: weekWorkouts.filter((w) => w.workout_date === date).length,
      mood: moodByDate.get(date) ?? null,
    };
  });

  const progress = summarizeProgress(stats);
  const insights = buildInsights(
    { moods: moodEntries, workoutDates: new Set(workouts.map((w) => w.workout_date)), meals, goalProtein: proteinGoal, weights: weightLogs, workouts },
    t
  );
  const tip = insights[0] ?? null;
  const isNew = habits.length === 0 && mealRows.length === 0 && moodRows.length === 0 && workouts.length === 0;

  // Null when the Goals module is off or not ready.
  const goal = mostPressing(goals ?? [], todayStr), newYearDays = todayStr.slice(5) <= "01-15";

  const allBars: DayBar[] = [
              { key: "habits", share: dueToday.length ? habitsDone / dueToday.length : 0, value: `${habitsDone}/${dueToday.length}`, muted: !dueToday.length },
              { key: "meals", share: kcalGoal ? kcal / kcalGoal : todayMeals.length ? 1 : 0, value: `${number(kcal)} kcal`, muted: !todayMeals.length },
              { key: "water", share: waterMl / waterGoal, value: `${number(waterMl / 1000, 1)} / ${number(waterGoal / 1000, 1)} L` },
              { key: "mood", share: moodToday !== null ? 1 : 0, value: moodToday !== null ? t("home.day.logged") : t("home.day.toLog"), muted: moodToday === null },
            ];
  const dayBars = allBars.filter((bar) => !(bar.key === "mood" && off.includes("humeur")) && !((bar.key === "meals" || bar.key === "water") && off.includes("nutrition")));

  return (
    <div className="page-shell space-y-5 animate-fade-in" data-home>
      {newYear && <NewYearDialog year={newYear.year} recap={newYear.recap} items={newYear.items} />}
      <SkyHero
        dateLabel={dateLabel}
        name={displayName}
        isNew={isNew}
        pct={day.pct}
        done={day.done}
        total={day.total}
        sportDone={weekWorkouts.length}
        sportGoal={sportGoal}
        bars={dayBars}
      />

      <div className="home-columns">
        <div className="space-y-7" data-home-main>
          {!isNew && <HomeNow today={todayStr} isoWeekday={isoDay} habits={homeHabits} mood={moodToday} waterMl={waterMl} waterGoal={waterGoal} meals={todayMeals.map((m) => m.meal_type)} usual={usualMeals(meals, todayStr)} sportDone={weekWorkouts.length} sportGoal={sportGoal} evening={eveningSummary} />}
          {!isNew && goals && newYearDays && <JanuaryCard year={today.getFullYear()} carry={goals.length > 0} />}
          {!isNew && <PushInvite />}
          <FirstSteps full={isNew} done={{ habit: habits.length > 0, mood: everMood, workout: everWorkout, meal: everMeal, sleep: everSleep, reminders: everPush }} />
          {isNew && <p className="hm-card p-4 text-sm leading-relaxed text-foreground-muted">{t("home.start.later")}</p>}
        </div>
        <div className="space-y-7" data-home-side>
          {!isNew && (
            // Monday and Tuesday the review opens as a story; the rest of the week, as the page.
            <HomeWeek days={week} today={todayStr} review={off.includes("bilan") ? null : { href: isoDay <= 2 ? "/bilan?story=1" : "/bilan", ready: isoDay <= 2 }}
              tip={tip && <p className="hm-tip" data-home-tip><Icon name="lightbulb" size={22} color={tip.color} className="mt-px shrink-0" /><span>{tip.text}</span></p>} />
          )}
          {(goal || budget || notesSummary) && <section className="hm-card" aria-label={t("home.more.label")}>
            {goal && <GoalLine goal={goal} today={todayStr} />}
            {budget && <BudgetTile summary={budget} today={todayStr} />}
            {notesSummary && <NotesTile summary={notesSummary} />}
          </section>}
          {!isNew && <a href="/profil/badges" className="flex items-center gap-3.5 rounded-2xl px-1.5 py-1" data-home-level>
            <Icon name="medal" size={30} color="var(--mood)" className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-semibold">{t("home.level.title", { level: progress.level })}</span><span className="text-sm tabular-nums text-foreground-muted">{t("home.level.left", { count: progress.pointsForNextLevel - progress.pointsIntoLevel })}</span></span>
              <span className="mb-1.5 mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-muted"><span className="block h-full rounded-full bg-mood" style={{ width: `${progress.progressPct}%` }} /></span>
              <span className="block text-sm leading-snug text-foreground-muted">{progress.locked[0] ? t("home.level.badge", { name: t(`profile.badges.${progress.locked[0].id}.title`) }) : t("home.level.noBadge")}</span>
            </span>
          </a>}
        </div>
      </div>
    </div>
  );
}
