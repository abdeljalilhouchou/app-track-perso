/** The home page's two summaries: how much of the day is done, and what to do next. */

import type { CoreModule } from "@/lib/modules";

export type DayInput = {
  habitsDone: number;
  habitsTotal: number;
  moodLogged: boolean;
  waterMl: number;
  waterGoal: number;
  kcal: number;
  kcalGoal: number | null;
  protein: number;
  proteinGoal: number | null;
  /** Modules turned off: their goals do not count. */
  off?: readonly CoreModule[];
};

/** Every habit due today counts, plus mood, water, and the calorie and protein goals when set. */
export function dayProgress(input: DayInput) {
  const mood = !input.off?.includes("humeur"), meals = !input.off?.includes("nutrition");
  const goals = [
    ...Array.from({ length: input.habitsTotal }, (_, i) => i < input.habitsDone),
    ...(mood ? [input.moodLogged] : []),
    ...(meals ? [input.waterMl >= input.waterGoal] : []),
    ...(meals && input.kcalGoal ? [input.kcal >= input.kcalGoal * 0.9] : []),
    ...(meals && input.proteinGoal ? [input.protein >= input.proteinGoal] : []),
  ];
  const done = goals.filter(Boolean).length;
  return { done, total: goals.length, pct: goals.length ? Math.round((done / goals.length) * 100) : 0 };
}

export type Moment = "morning" | "afternoon" | "evening" | "any";

export function momentOf(hour: number): Exclude<Moment, "any"> {
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

export type PendingHabit = {
  id: string; name: string; icon: string; color: string; kind: "check" | "count" | "avoid"; moment: Moment; streak: number;
  /** Counted in weeks, not in days. */
  weekly?: boolean;
  /** A counted habit: where the counter is today, and its goal. */
  value?: number; goal?: number;
  /** Ticks itself from another module (the water goal, the day's mood, a workout). */
  auto?: string | null;
};

export const MEAL_KINDS = ["petit-dejeuner", "dejeuner", "diner"] as const;
export type MealKind = (typeof MEAL_KINDS)[number];
/** The meal of this hour: breakfast until 11, lunch until 18, then dinner. */
export const mealOf = (hour: number): MealKind => (hour < 11 ? "petit-dejeuner" : hour < 18 ? "dejeuner" : "diner");

export type HomeTask = {
  key: string;
  /** Worth doing at this hour; the others wait under "for later". */
  now: boolean;
} & (
  | { type: "intention"; text: string }
  | { type: "habit"; habit: PendingHabit; /** Its moment is over, it can still be done. */ late: boolean }
  | { type: "mood" }
  | { type: "meal"; meal: MealKind }
  | { type: "water"; missingMl: number }
  | { type: "sport"; missing: number }
  /** A line to note during the day, the day to close from 17:00. */
  | { type: "journal"; closing: boolean }
);

export type HomeInput = {
  hour: number;
  isoWeekday: number;
  habits: PendingHabit[];
  moodLogged: boolean;
  waterMl: number;
  waterGoal: number;
  /** The kinds of meal already logged today, and those the person usually logs. */
  meals: readonly string[];
  usualMeals: readonly string[];
  sportDone: number;
  sportGoal: number;
  /** null when the journal is off or already closed today. */
  journal: { intention: string | null } | null;
  off?: readonly CoreModule[];
};

/**
 * Everything left today, most useful first: habits of this moment (then anytime, then the
 * earlier ones), the mood, the meal of this hour, water, and sport when the week's goal is getting
 * out of reach. What belongs to a later moment comes after. A module turned off asks for nothing.
 */
export function homeTasks(input: HomeInput): HomeTask[] {
  const { hour } = input;
  const moments: Moment[] = ["morning", "afternoon", "evening"];
  const present = moments.indexOf(momentOf(hour));
  const meals = !input.off?.includes("nutrition");
  const place = (moment: Moment) => (moment === "any" ? 0.5 : (present - moments.indexOf(moment) + 3) % 3);
  const isLater = (moment: Moment) => moments.indexOf(moment) > present;
  const thirsty = meals && input.waterMl < input.waterGoal;
  const moody = !input.moodLogged && !input.off?.includes("humeur");
  const habits = input.habits
    .filter((habit) => habit.kind !== "avoid")
    // Already asked by the glass of water or the mood, which tick it.
    .filter((habit) => !(habit.auto === "water" && thirsty) && !(habit.auto === "mood" && moody))
    .sort((a, b) => Number(isLater(a.moment)) - Number(isLater(b.moment))
      || (isLater(a.moment) ? moments.indexOf(a.moment) - moments.indexOf(b.moment) : place(a.moment) - place(b.moment))
      || b.streak - a.streak)
    .map((habit): HomeTask => ({ key: `habit-${habit.id}`, type: "habit", habit, now: !isLater(habit.moment), late: habit.moment !== "any" && moments.indexOf(habit.moment) < present }));
  const soon = habits.filter((task) => task.now);

  const now: HomeTask[] = [];
  if (hour < 12 && input.journal?.intention) now.push({ key: "intention", type: "intention", text: input.journal.intention, now: true });
  now.push(...soon.slice(0, 2));
  if (moody) now.push({ key: "mood", type: "mood", now: true });
  const meal = mealOf(hour);
  // The meal of this hour for who logs it; otherwise only an empty day, past lunch, is worth a word.
  if (meals && hour >= 5 && (input.usualMeals.includes(meal) ? !input.meals.includes(meal) : hour >= 13 && !input.meals.length)) now.push({ key: "meal", type: "meal", meal, now: true });
  if (thirsty) now.push({ key: "water", type: "water", missingMl: input.waterGoal - input.waterMl, now: true });
  const missing = input.sportGoal - input.sportDone;
  if (missing > 0 && missing >= 7 - input.isoWeekday && hour < 21) now.push({ key: "sport", type: "sport", missing, now: true });
  now.push(...soon.slice(2));

  const closing = hour >= 17;
  const journal: HomeTask[] = input.journal ? [{ key: "journal", type: "journal", closing, now: closing }] : [];
  return [...now, ...(closing ? journal : []), ...habits.filter((task) => !task.now), ...(closing ? [] : journal)];
}

type MealRow = { entry_date: string; meal_type: string; food_name: string; calories: number };
export type UsualMeal = { date: string; meal: MealKind; name: string; kcal: number };

/**
 * What the person usually eats at each meal: the same plate logged several days counts once, the
 * most frequent first, then the most recent. The date is that of the last time, to log it again.
 */
export function usualMeals(rows: readonly MealRow[], today: string, limit = 2): UsualMeal[] {
  const plates = new Map<string, MealRow[]>();
  for (const row of rows) {
    if (row.entry_date >= today || !(MEAL_KINDS as readonly string[]).includes(row.meal_type)) continue;
    const key = `${row.entry_date}|${row.meal_type}`;
    plates.set(key, [...(plates.get(key) ?? []), row]);
  }
  const usual = new Map<string, UsualMeal & { times: number }>();
  for (const foods of plates.values()) {
    const { entry_date: date, meal_type } = foods[0];
    const names = [...new Set(foods.map((food) => food.food_name))];
    const key = `${meal_type}|${[...names].sort().join("|")}`;
    const known = usual.get(key);
    const last = !known || date > known.date;
    usual.set(key, last ? { date, meal: meal_type as MealKind, name: names.join(", "), kcal: Math.round(foods.reduce((sum, food) => sum + food.calories, 0)), times: (known?.times ?? 0) + 1 } : { ...known, times: known.times + 1 });
  }
  const sorted = [...usual.values()].sort((a, b) => b.times - a.times || b.date.localeCompare(a.date));
  return MEAL_KINDS.flatMap((meal) => sorted.filter((plate) => plate.meal === meal).slice(0, limit)).map(({ date, meal, name, kcal }) => ({ date, meal, name, kcal }));
}

/** One day of the week on the home page; null habits: nothing was planned. */
export type WeekDay = { date: string; habits: { done: number; total: number } | null; sport: number; mood: number | null };
