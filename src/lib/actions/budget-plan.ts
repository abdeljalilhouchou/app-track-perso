"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { EXPENSE_CATEGORIES, parseAmount, toMovement } from "@/lib/budget";
import {
  dayIn, dueTemplates, toMovementTemplateRow, toTemplate, validateGoalInput, validateLimitInput, validatePlanInput, validateTemplateInput,
} from "@/lib/budget-plan";


const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const isMonth = (value: unknown): value is string => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
// The phone's date is sent by the page; half a day of margin covers time zones ahead of the server.
const latestAllowed = () => new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10);

function planFail(error: { message: string; code?: string }): ActionResult {
  const message = error.message.toLowerCase();
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204" || message.includes("schema cache")) return fail("schema");
  return fail("generic");
}

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}
const refresh = () => revalidatePath("/", "layout");

/* ---------- Monthly budgets ---------- */

export async function saveLimit(input: Record<string, unknown>): Promise<ActionResult> {
  const value = validateLimitInput(input);
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_limits").upsert({
    user_id: user.id, category: value.category, amount: value.amount, on_exceed: value.on_exceed, alert_at: value.alert_at,
    pace_alert: value.pace_alert, carry_over: value.carry_over, updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,category" });
  if (error) return planFail(error);
  refresh();
  return ok;
}

export async function deleteLimit(category: string): Promise<ActionResult> {
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_limits").delete().eq("user_id", user.id).eq("category", category);
  if (error) return planFail(error);
  refresh();
  return ok;
}

/** "Take 60 MAD from Transport": moves part of one budget to another, for one month. */
export async function moveLimit(input: { month: unknown; from: unknown; to: unknown; amount: unknown }): Promise<ActionResult> {
  const categories = EXPENSE_CATEGORIES as readonly string[];
  const amount = parseAmount(input.amount);
  if (!isMonth(input.month) || typeof input.from !== "string" || typeof input.to !== "string" || !categories.includes(input.from) || !categories.includes(input.to) || input.from === input.to || amount === null) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_limit_moves").insert({ user_id: user.id, month: input.month, from_category: input.from, to_category: input.to, amount });
  if (error) return planFail(error);
  refresh();
  return ok;
}

/* ---------- Income templates ---------- */

export async function saveTemplate(input: Record<string, unknown>): Promise<ActionResult & { id?: string }> {
  const value = validateTemplateInput(input);
  if (!value) return fail("validation");
  if (input.id !== undefined && input.id !== null && !isId(input.id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const fields = {
    name: value.name, icon: value.icon, category: value.category, amount: value.amount, account_id: value.accountId,
    day_of_month: value.day, mode: value.mode, updated_at: new Date().toISOString(),
  };
  if (isId(input.id)) {
    // A fixed expense stays one (the kind column only exists from migration 0031).
    const query = supabase.from("budget_income_templates").update(fields).eq("id", input.id).eq("user_id", user.id);
    const { error } = await (value.kind === "expense" ? query.eq("kind", "expense") : query);
    if (error) return planFail(error);
    refresh();
    return { error: null, id: input.id };
  }
  const { count } = await supabase.from("budget_income_templates").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  // Only a fixed expense names its kind, so incomes still save before migration 0031.
  const { data, error } = await supabase.from("budget_income_templates").insert({ ...fields, ...(value.kind === "expense" ? { kind: "expense" } : {}), user_id: user.id, position: count ?? 0 }).select("id").single();
  if (error) return planFail(error);
  refresh();
  return { error: null, id: data?.id };
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_income_templates").delete().eq("id", id).eq("user_id", user.id);
  if (error) return planFail(error);
  refresh();
  return ok;
}

/**
 * Adds this month's automatic incomes and fixed expenses whose day has come (salary on the 1st,
 * rent…). Called when the Budget opens; a unique index keeps each one to once a month even if
 * two screens ask at once.
 */
export async function applyAutoIncomes(today: unknown): Promise<ActionResult & { added?: string[]; addedFixed?: string[] }> {
  if (!isDay(today) || today > latestAllowed()) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const month = today.slice(0, 7);
  const [templatesResult, usedResult] = await Promise.all([
    supabase.from("budget_income_templates").select("*").eq("user_id", user.id).eq("mode", "auto"),
    supabase.from("budget_transactions").select("*").eq("user_id", user.id).not("template_id", "is", null).gte("occurred_on", `${month}-01`),
  ]);
  if (templatesResult.error) return planFail(templatesResult.error);
  if (usedResult.error) return planFail(usedResult.error);
  const due = dueTemplates((templatesResult.data ?? []).map(toTemplate), (usedResult.data ?? []).map(toMovement), today);
  const added: string[] = [], addedFixed: string[] = [];
  for (const template of due) {
    if (template.amount === null || template.day_of_month === null) continue;
    const { error } = await supabase.from("budget_transactions").insert(toMovementTemplateRow(template, user.id, dayIn(month, template.day_of_month)));
    if (!error) (template.kind === "expense" ? addedFixed : added).push(template.name);
    else if (error.code !== "23505") return planFail(error);
  }
  if (added.length || addedFixed.length) refresh();
  return { error: null, added, addedFixed };
}

/* ---------- Savings plan and goals ---------- */

export async function savePlan(input: Record<string, unknown>): Promise<ActionResult> {
  const value = validatePlanInput(input);
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_savings_plans").upsert({
    account_id: value.accountId, user_id: user.id, amount: value.amount, day_of_month: value.day, start_on: value.start, end_on: value.end, updated_at: new Date().toISOString(),
  }, { onConflict: "account_id" });
  if (error) return planFail(error);
  refresh();
  return ok;
}

export async function deletePlan(accountId: string): Promise<ActionResult> {
  if (!isId(accountId)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_savings_plans").delete().eq("account_id", accountId).eq("user_id", user.id);
  if (error) return planFail(error);
  refresh();
  return ok;
}

export async function saveGoal(input: Record<string, unknown>): Promise<ActionResult> {
  const value = validateGoalInput(input);
  if (!value) return fail("validation");
  if (input.id !== undefined && input.id !== null && !isId(input.id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const fields = { name: value.name, target: value.target, saved: value.saved, due_on: value.due, account_id: value.accountId, updated_at: new Date().toISOString() };
  const { error } = isId(input.id)
    ? await supabase.from("budget_goals").update(fields).eq("id", input.id).eq("user_id", user.id)
    : await supabase.from("budget_goals").insert({ ...fields, user_id: user.id });
  if (error) return planFail(error);
  refresh();
  return ok;
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_goals").delete().eq("id", id).eq("user_id", user.id);
  if (error) return planFail(error);
  refresh();
  return ok;
}
