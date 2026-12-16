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
    last4: value.last4, style: value.style, network: value.network, updated_at: new Date().toISOString(),
  };
  if (isId(input.id)) {
    const { error } = await supabase.from("budget_accounts").update(fields).eq("id", input.id).eq("user_id", user.id);
    if (error) return budgetFail(error);
    revalidateBudgetViews();
    return { error: null, id: input.id };
  }
  // A new card goes in front of the pile, even after cards were reordered or deleted.
  const { data: last } = await supabase.from("budget_accounts").select("position").eq("user_id", user.id).order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("budget_accounts")
    .insert({ ...fields, user_id: user.id, position: (last?.position ?? -1) + 1 })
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

/** Changes a movement in place: amount, account, category, note, date. Its kind stays the same. */
export async function updateMovement(id: string, input: Record<string, unknown>): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const value = validateMovementInput(input, latestAllowed());
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data, error } = await supabase.from("budget_transactions").update({
    account_id: value.accountId, to_account_id: value.toAccountId, amount: value.amount, to_amount: value.toAmount,
    fee: value.fee, category: value.category, note: value.note, occurred_on: value.date,
  }).eq("id", id).eq("user_id", user.id).eq("kind", value.kind).select("id");
  if (error) return budgetFail(error);
  if (!data?.length) return fail("validation");
  revalidateBudgetViews();
  return ok;
}

/** Puts back a movement just deleted ("Undo"), with its id and its template link. */
export async function restoreMovement(movement: Record<string, unknown>): Promise<ActionResult> {
  if (!isId(movement.id)) return fail("validation");
  const value = validateMovementInput({
    kind: movement.kind, accountId: movement.account_id, toAccountId: movement.to_account_id, amount: movement.amount,
    toAmount: movement.to_amount ?? undefined, fee: movement.fee, category: movement.category, note: movement.note, date: movement.occurred_on,
  }, latestAllowed());
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const row = {
    id: movement.id as string, user_id: user.id, kind: value.kind, account_id: value.accountId, to_account_id: value.toAccountId,
    amount: value.amount, to_amount: value.toAmount, fee: value.fee, category: value.category, note: value.note, occurred_on: value.date,
  };
  const templateId = value.kind === "income" && isId(movement.template_id) ? movement.template_id : null;
  const linked: typeof row & { template_id?: string } = templateId ? { ...row, template_id: templateId } : row;
  let { error } = await supabase.from("budget_transactions").insert(linked);
  if (error && templateId && (error.code === "23505" || error.code === "PGRST204" || error.code === "42703")) ({ error } = await supabase.from("budget_transactions").insert(row));
  // Already back (a double tap on "Undo"): nothing to do.
  if (error && error.code === "23505") return ok;
  if (error) return budgetFail(error);
  revalidateBudgetViews();
  return ok;
}

/** Saves the order of the cards in the pile: the first id is the card at the back, the last one in front. */
export async function saveAccountOrder(ids: unknown): Promise<ActionResult> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every(isId) || new Set(ids).size !== ids.length) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const results = await Promise.all(ids.map((id, position) => supabase.from("budget_accounts").update({ position }).eq("id", id).eq("user_id", user.id)));
  const failed = results.find((result) => result.error);
  if (failed?.error) return budgetFail(failed.error);
  revalidateBudgetViews();
  return ok;
}
