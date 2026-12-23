import "server-only";
import { cache } from "react";
import { createClient } from "./server";
import { parseModulesOff, type CoreModule } from "@/lib/modules";
import { parseFreshStart } from "@/lib/new-year";

// React cache lives for one Server Component request. Never use a persistent
// cache for this context, and keep mutation actions' own auth checks intact.
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});

export const getProfilePreferences = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return { data: null, error: null };
  const supabase = await createClient();
  return supabase.from("profiles")
    .select("display_name, theme, language, avatar_url, sport_weekly_goal")
    .eq("id", user.id)
    .maybeSingle();
});

/** What the person has seen of the app guide; null when it can't be read (migration not run yet). */
export const getOnboarding = cache(async (): Promise<unknown> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("onboarding").eq("id", user.id).maybeSingle();
  return error ? null : (data?.onboarding ?? null);
});

/** Meals, Mood, Sleep and Review turned off by the person; null when it can't be read (migration 0037 not run yet: all on). */
export const getModulesOff = cache(async (): Promise<CoreModule[] | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("modules_off").eq("id", user.id).maybeSingle();
  return error ? null : parseModulesOff(data?.modules_off);
});

export async function isModuleOff(module: CoreModule) {
  return (await getModulesOff())?.includes(module) ?? false;
}

/** The last New Year message answered and the day streaks count from; null when it can't be read (migration 0038 not run yet). */
export const getNewYear = cache(async (): Promise<{ seen: number | null; freshStart: string | null } | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("new_year_seen, fresh_start_on").eq("id", user.id).maybeSingle();
  return error ? null : { seen: data?.new_year_seen ?? null, freshStart: parseFreshStart(data?.fresh_start_on) };
});

/** The Budget module's settings; `{ enabled: false }` when they can't be read (migration not run yet). */
export const getBudgetSettings = cache(async (): Promise<{ enabled: boolean; currency: unknown; rates: unknown } | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("budget_settings").select("enabled, currency, rates").eq("user_id", user.id).maybeSingle();
  if (error) return null;
  return data ?? { enabled: false, currency: "MAD", rates: null };
});

/** Whether the Notes module is on; null when it can't be read (migration not run yet). */
export const getNotesSettings = cache(async (): Promise<{ enabled: boolean } | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("notes_settings").select("enabled").eq("user_id", user.id).maybeSingle();
  if (error) return null;
  return { enabled: data?.enabled === true };
});

/** Journal (evening): null before migration 0033, else whether the module is on. */
export const getEveningSettings = cache(async (): Promise<{ enabled: boolean } | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("evening_settings").select("enabled").eq("user_id", user.id).maybeSingle();
  if (error) return null;
  return { enabled: data?.enabled === true };
});
