import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getEveningSettings } from "@/lib/supabase/read-context";
import { parseModulesOff } from "@/lib/modules";
import { fetchAllRows } from "@/lib/paging";
import { addDays as habitAddDays, dayState, indexLogs, isFlexible, isResting, keptDates, weekStart, weekTarget } from "@/lib/habits-v2";
import { readDaysOff, withDaysOff } from "@/lib/days-off";
import { convert, isCurrency, isLoanMovement, sanitizeSettings, toMovement, type Currency } from "@/lib/budget";
import { addDays, currentStreak, toEntry, type EveningEntry, type EveningFacts } from "@/lib/evening";
import { openPage } from "@/lib/evening-crypto";
import { notesKey } from "@/lib/notes-crypto";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * What the person logged on one day, module by module: water, habits, mood, sport, meals and
 * (with Budget on) what was spent. A module with nothing that day, or turned off, is left out. A table that
 * cannot be read is left out too: the journal still opens.
 */
export async function loadDayFacts(supabase: Client, userId: string, day: string): Promise<EveningFacts> {
  const since = addDays(day, -70);
  const safe = async <T>(run: () => PromiseLike<{ data: T | null; error: unknown }>): Promise<T | null> => {
    try { const { data, error } = await run(); return error ? null : data; } catch { return null; }
  };
  const [profile, water, meals, moods, workouts, habitRows, logs, budget, modules] = await Promise.all([
    safe<{ water_goal_ml: number | null; days_off?: unknown }>(() => supabase.from("profiles").select("*").eq("id", userId).maybeSingle()),
    safe<{ ml: number }>(() => supabase.from("water_logs").select("ml").eq("user_id", userId).eq("entry_date", day).maybeSingle()),
    safe(() => supabase.from("meal_entries").select("occurred_at, unit, quantity_grams").eq("user_id", userId).eq("entry_date", day).order("occurred_at").limit(200)),
    safe(() => supabase.from("mood_entries").select("mood_score, created_at").eq("user_id", userId).eq("entry_date", day).order("created_at", { ascending: false }).limit(1)),
    safe(() => supabase.from("workouts").select("activity, duration_minutes, created_at").eq("user_id", userId).eq("workout_date", day).order("created_at").limit(20)),
    safe(() => supabase.from("habits").select("*").eq("user_id", userId).eq("archived", false).order("position").limit(200)),
    safe(() => supabase.from("habit_logs").select("habit_id, log_date, value, is_joker").eq("user_id", userId).gte("log_date", since).lte("log_date", day).limit(5000)),
    safe(() => supabase.from("budget_settings").select("*").eq("user_id", userId).maybeSingle()),
    safe<{ modules_off: string[] }>(() => supabase.from("profiles").select("modules_off").eq("id", userId).maybeSingle()),
  ]);
  const off = parseModulesOff(modules?.modules_off);
  const facts: EveningFacts = {};

  const drinks = (meals ?? []).filter((meal) => meal.unit === "ml").reduce((sum, meal) => sum + meal.quantity_grams, 0);
  const waterMl = Math.round((water?.ml ?? 0) + drinks);
  if (waterMl > 0 && !off.includes("nutrition")) facts.water = { ml: waterMl, goal: profile?.water_goal_ml ?? 2000 };

  const habits = withDaysOff(habitRows ?? [], readDaysOff(profile), day);
  if (habits.length) {
    const all = logs ?? [];
    const index = indexLogs(all);
    const due = habits.filter((habit) => {
      if (dayState(habit, index.get(habit.id)?.get(day), day, day) !== "off") return true;
      if (!isFlexible(habit) || isResting(habit, index.get(habit.id)?.get(day), day)) return false;
      const kept = keptDates(habit, all, weekStart(day), day, day);
      let count = 0;
      for (let i = 0; i < 7; i++) if (kept.has(habitAddDays(weekStart(day), i))) count += 1;
      return count < weekTarget(habit, weekStart(day)) || kept.has(day);
    });
    const done = due.filter((habit) => keptDates(habit, all, day, day, day).has(day)).length;
    if (due.length) facts.habits = { done, total: due.length };
  }

  const mood = moods?.[0];
  if (mood && !off.includes("humeur")) facts.mood = { score: mood.mood_score, at: mood.created_at };

  if (workouts?.length) {
    const last = workouts[workouts.length - 1];
    facts.sport = { name: workouts[0].activity, minutes: workouts.reduce((sum, w) => sum + w.duration_minutes, 0), count: workouts.length, at: last.created_at };
  }

  const eaten = (meals ?? []).filter((meal) => meal.unit !== "ml");
  if (eaten.length && !off.includes("nutrition")) facts.meals = { count: eaten.length, at: eaten[eaten.length - 1].occurred_at };

  const settings = budget ? sanitizeSettings(budget) : null;
  if (settings?.enabled) {
    const [accounts, rows] = await Promise.all([
      safe(() => supabase.from("budget_accounts").select("id, currency").eq("user_id", userId)),
      safe(() => supabase.from("budget_transactions").select("*").eq("user_id", userId).eq("occurred_on", day).eq("kind", "expense").limit(500)),
    ]);
    const currencyOf = new Map((accounts ?? []).map((account) => [account.id, isCurrency(account.currency) ? account.currency : settings.currency]));
    const spent = (rows ?? []).map((row) => toMovement(row)).filter((movement) => !isLoanMovement(movement));
    if (spent.length) {
      const byCategory = new Map<string, number>();
      let amount = 0;
      for (const movement of spent) {
        const value = convert(movement.amount, (currencyOf.get(movement.account_id) ?? settings.currency) as Currency, settings.currency, settings.rates);
        amount += value;
        const category = movement.category ?? "other";
        byCategory.set(category, (byCategory.get(category) ?? 0) + value);
      }
      const latest = (rows ?? []).map((row) => row.created_at as string).sort().pop() ?? null;
      facts.spent = { amount: Math.round(amount * 100) / 100, currency: settings.currency, categories: [...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([category]) => category), at: latest };
    }
  }
  return facts;
}

export type EveningState = { state: "schema" } | { state: "off" } | { state: "ok"; userId: string; supabase: Client };

/** "off" when the module is not turned on, "schema" before migration 0033. */
export async function eveningAccess(): Promise<EveningState> {
  const settings = await getEveningSettings();
  if (settings === null) return { state: "schema" };
  if (!settings.enabled) return { state: "off" };
  const user = await getCurrentUser();
  if (!user) return { state: "off" };
  return { state: "ok", userId: user.id, supabase: await createClient() };
}

/** The pages exist but cannot be opened: never shown as empty, they could be written over. */
export class JournalLocked extends Error {}

/** Every page of the person, newest first. A day whose moments were all removed is not a page. */
export async function loadEntries(supabase: Client, userId: string, from?: string): Promise<EveningEntry[]> {
  const rows = await fetchAllRows<Record<string, unknown>>((start, end) => {
    let query = supabase.from("evening_entries").select("*").eq("user_id", userId);
    if (from) query = query.gte("entry_date", from);
    return query.order("entry_date", { ascending: false }).range(start, end);
  });
  try {
    const key = notesKey();
    return rows.map((row) => toEntry(openPage(row, key))).filter((entry) => entry.closed || entry.moments.length);
  } catch {
    console.error("[journal] encrypted pages cannot be read: check NOTES_ENCRYPTION_KEY");
    throw new JournalLocked();
  }
}

/** Minutes slept per wake-up day of a year; empty when the Sleep module is off or cannot be read. */
export async function loadSleepOfYear(supabase: Client, userId: string, year: string): Promise<Map<string, number>> {
  const [{ data: profile }, { data }] = await Promise.all([
    supabase.from("profiles").select("modules_off").eq("id", userId).maybeSingle(),
    supabase.from("sleep_logs").select("wake_date, duration_minutes").eq("user_id", userId).gte("wake_date", `${year}-01-01`).lte("wake_date", `${year}-12-31`).limit(400),
  ]);
  return new Map(parseModulesOff(profile?.modules_off).includes("sommeil") ? [] : (data ?? []).map((night) => [night.wake_date, night.duration_minutes]));
}

/** The person's day by their own clock: the time zone of their notifications, else Paris. */
export async function localDay(supabase: Client, userId: string): Promise<string> {
  const { data } = await supabase.from("notification_settings").select("timezone").eq("user_id", userId).maybeSingle();
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: data?.timezone || "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export type EveningSummary = { recent: EveningEntry[]; days: string[]; streak: number };

/** The home tile: the last days (the phone picks today and yesterday by its own date) and the streak. */
export async function loadEveningSummary(today: string): Promise<EveningSummary | null> {
  const access = await eveningAccess();
  if (access.state !== "ok") return null;
  try {
    const entries = await loadEntries(access.supabase, access.userId, addDays(today, -400));
    const days = entries.filter((entry) => entry.closed).map((entry) => entry.entry_date);
    return { recent: entries.filter((entry) => entry.entry_date >= addDays(today, -2)), days, streak: currentStreak(days, today) };
  } catch {
    return null;
  }
}
