"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { isCurrency, sanitizeRates, validateAccountInput, validateMovementInput } from "@/lib/budget";

// The phone's date is sent by the form; half a day of margin covers time zones ahead of the server.
const latestAllowed = () => new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10);
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function budgetFail(error: { message: string; code?: string }): ActionResult {
  if (error.code === "42P01" || error.code === "PGRST205" || error.message.toLowerCase().includes("schema cache")) return fail("schema");
  return fail("generic");
}

function revalidateBudgetViews() {
  // The sidebar, the + menu and the home tile depend on the module too: refresh the whole app.
  revalidatePath("/", "layout");
}

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Turns the module on or off and keeps the main currency and the exchange rates. */
export async function saveBudgetSettings(input: { enabled?: unknown; currency?: unknown; rates?: unknown }): Promise<ActionResult> {
  if (input.enabled !== undefined && typeof input.enabled !== "boolean") return fail("validation");
  if (input.currency !== undefined && !isCurrency(input.currency)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");

  const row: { user_id: string; updated_at: string; enabled?: boolean; currency?: string; rates?: { EUR: number; USD: number } } = { user_id: user.id, updated_at: new Date().toISOString() };
  if (typeof input.enabled === "boolean") row.enabled = input.enabled;
  if (isCurrency(input.currency)) row.currency = input.currency;
  if (input.rates !== undefined) {
    const rates = sanitizeRates(input.rates);
    row.rates = { EUR: rates.EUR, USD: rates.USD };
  }
  const { error } = await supabase.from("budget_settings").upsert(row, { onConflict: "user_id" });
  if (error) return budgetFail(error);
  revalidateBudgetViews();
  return ok;
}

/** Creates an account, or changes one when `id` is given. */
export async function saveAccount(input: Record<string, unknown>): Promise<ActionResult & { id?: string }> {
  const value = validateAccountInput(input);
  if (!value) return fail("validation");
  if (input.id !== undefined && input.id !== null && !isId(input.id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");

  const fields = {
    name: value.name, kind: value.kind, currency: value.currency, opening_balance: value.opening,
    last4: value.last4, style: value.style, updated_at: new Date().toISOString(),
  };
  if (isId(input.id)) {
    const { error } = await supabase.from("budget_accounts").update(fields).eq("id", input.id).eq("user_id", user.id);
    if (error) return budgetFail(error);
    revalidateBudgetViews();
    return { error: null, id: input.id };
  }
  const { count } = await supabase.from("budget_accounts").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  const { data, error } = await supabase.from("budget_accounts")
    .insert({ ...fields, user_id: user.id, position: count ?? 0 })
    .select("id").single();
  if (error) return budgetFail(error);
  revalidateBudgetViews();
  return { error: null, id: data?.id };
}

/** Deletes an account and every movement that used it. */
export async function deleteAccount(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_accounts").delete().eq("id", id).eq("user_id", user.id);
  if (error) return budgetFail(error);
  revalidateBudgetViews();
  return ok;
}

/** Adds an expense, an income or a transfer between two of the person's accounts. */
export async function addMovement(input: Record<string, unknown>): Promise<ActionResult & { id?: string }> {
  const value = validateMovementInput(input, latestAllowed());
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");

  const row = {
    user_id: user.id, kind: value.kind, account_id: value.accountId, to_account_id: value.toAccountId,
    amount: value.amount, to_amount: value.toAmount, fee: value.fee, category: value.category, note: value.note,
    occurred_on: value.date,
  };
  // An income from an expected template (salary…) is linked to it, so it counts as this month's.
  const templateId = value.kind === "income" && isId(input.templateId) ? input.templateId : null;
  const linked: typeof row & { template_id?: string } = templateId ? { ...row, template_id: templateId } : row;
  let { data, error } = await supabase.from("budget_transactions").insert(linked).select("id").single();
  // Already received this month (or migration 0028 not run yet): saved without the link.
  if (error && templateId && (error.code === "23505" || error.code === "PGRST204" || error.code === "42703")) ({ data, error } = await supabase.from("budget_transactions").insert(row).select("id").single());
  if (error) return budgetFail(error);
  revalidateBudgetViews();
  return { error: null, id: data?.id };
}

export async function deleteMovement(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_transactions").delete().eq("id", id).eq("user_id", user.id);
  if (error) return budgetFail(error);
  revalidateBudgetViews();
  return ok;
}
