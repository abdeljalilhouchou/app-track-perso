"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { LOAN_CATEGORY, parseAmount } from "@/lib/budget";
import { toTemplate } from "@/lib/budget-plan";
import { loanMovementKind, loanState, toLoan, toLoanPayment, validateLoanInput, validatePaymentInput } from "@/lib/budget-more";

// The phone's date is sent by the page; half a day of margin covers time zones ahead of the server.
const latestAllowed = () => new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10);
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

function moreFail(error: { message: string; code?: string }): ActionResult {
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

/* ---------- Fixed expenses ---------- */

/**
 * "Paid": adds this month's movement for a fixed expense, linked to it so it counts as paid.
 * The amount and the account may differ from the usual ones (a bill that varies).
 */
export async function payFixed(input: { templateId: unknown; amount: unknown; accountId: unknown; date: unknown }): Promise<ActionResult & { id?: string }> {
  const amount = parseAmount(input.amount);
  if (!isId(input.templateId) || !isId(input.accountId) || amount === null || !isDay(input.date) || input.date > latestAllowed()) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data: row, error: readError } = await supabase.from("budget_income_templates").select("*").eq("id", input.templateId).eq("user_id", user.id).maybeSingle();
  if (readError) return moreFail(readError);
  if (!row) return fail("validation");
  const template = toTemplate(row);
  if (template.kind !== "expense") return fail("validation");
  const { data, error } = await supabase.from("budget_transactions").insert({
    user_id: user.id, kind: "expense", account_id: input.accountId, amount, category: template.category, note: template.name,
    occurred_on: input.date, template_id: template.id,
  }).select("id").single();
  // Already paid this month (a unique index keeps it to once a month).
  if (error?.code === "23505") return fail("already");
  if (error) return moreFail(error);
  refresh();
  return { error: null, id: data?.id };
}

/* ---------- Loans and debts ---------- */

/** Creates a loan (or a debt); with an account, the money leaves or reaches it at once. */
export async function saveLoan(input: Record<string, unknown>): Promise<ActionResult & { id?: string }> {
  const value = validateLoanInput(input, latestAllowed());
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  if (value.accountId) {
    // The movement is in the account's currency: the loan must use the same one.
    const { data: account } = await supabase.from("budget_accounts").select("currency").eq("id", value.accountId).eq("user_id", user.id).maybeSingle();
    if (!account || account.currency !== value.currency) return fail("validation");
  }
  const { data, error } = await supabase.from("budget_loans").insert({
    user_id: user.id, person: value.person, direction: value.direction, amount: value.amount, currency: value.currency,
    note: value.note, started_on: value.start, due_on: value.due,
  }).select("id").single();
  if (error) return moreFail(error);
  if (value.accountId && data?.id) {
    const { error: moveError } = await supabase.from("budget_transactions").insert({
      user_id: user.id, kind: loanMovementKind(value.direction, false), account_id: value.accountId, amount: value.amount,
      category: LOAN_CATEGORY, note: value.person, occurred_on: value.start, loan_id: data.id,
    });
    if (moveError) {
      await supabase.from("budget_loans").delete().eq("id", data.id).eq("user_id", user.id);
      return moreFail(moveError);
    }
  }
  refresh();
  return { error: null, id: data?.id };
}

/** Changes what can change on a loan: the person's name, the note, the date it is due. */
export async function updateLoan(id: unknown, input: { person?: unknown; note?: unknown; due?: unknown }): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const person = typeof input.person === "string" ? input.person.trim().replace(/\s+/g, " ") : "";
  if (!person || person.length > 40) return fail("validation");
  const due = input.due === null || input.due === undefined || input.due === "" ? null : input.due;
  if (due !== null && !isDay(due)) return fail("validation");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 120) || null : null;
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_loans").update({ person, note, due_on: due, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  if (error) return moreFail(error);
  refresh();
  return ok;
}

/** Deletes a loan with its repayments and the movements it made on the accounts. */
export async function deleteLoan(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_loans").delete().eq("id", id).eq("user_id", user.id);
  if (error) return moreFail(error);
  refresh();
  return ok;
}

/**
 * A repayment: noted on the loan and, with an account, added to it. Once everything is paid
 * back the loan is settled. Returns whether it is.
 */
export async function addLoanPayment(input: Record<string, unknown>): Promise<ActionResult & { settled?: boolean }> {
  const value = validatePaymentInput(input, latestAllowed());
  if (!value) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const [{ data: loanRow, error: loanError }, { data: paymentRows, error: paymentsError }] = await Promise.all([
    supabase.from("budget_loans").select("*").eq("id", value.loanId).eq("user_id", user.id).maybeSingle(),
    supabase.from("budget_loan_payments").select("*").eq("loan_id", value.loanId).eq("user_id", user.id),
  ]);
  if (loanError || paymentsError) return moreFail((loanError ?? paymentsError)!);
  if (!loanRow) return fail("validation");
  const loan = toLoan(loanRow);
  const before = loanState(loan, (paymentRows ?? []).map(toLoanPayment), value.date);
  if (before.settled || value.amount > before.left + 0.001) return fail("validation");
  if (value.accountId) {
    const { data: account } = await supabase.from("budget_accounts").select("currency").eq("id", value.accountId).eq("user_id", user.id).maybeSingle();
    if (!account || account.currency !== loan.currency) return fail("validation");
  }
  const { data: payment, error } = await supabase.from("budget_loan_payments").insert({ loan_id: loan.id, user_id: user.id, amount: value.amount, paid_on: value.date, account_id: value.accountId }).select("id").single();
  if (error) return moreFail(error);
  if (value.accountId) {
    const { error: moveError } = await supabase.from("budget_transactions").insert({
      user_id: user.id, kind: loanMovementKind(loan.direction, true), account_id: value.accountId, amount: value.amount,
      category: LOAN_CATEGORY, note: loan.person, occurred_on: value.date, loan_id: loan.id,
    });
    if (moveError) {
      if (payment?.id) await supabase.from("budget_loan_payments").delete().eq("id", payment.id).eq("user_id", user.id);
      return moreFail(moveError);
    }
  }
  const settled = value.amount >= before.left - 0.001;
  if (settled) await supabase.from("budget_loans").update({ settled_on: value.date, updated_at: new Date().toISOString() }).eq("id", loan.id).eq("user_id", user.id);
  refresh();
  return { error: null, settled };
}

/** Marks a loan settled without a repayment ("forget it"), or opens it again. */
export async function settleLoan(id: unknown, date: unknown): Promise<ActionResult> {
  if (!isId(id) || (date !== null && (!isDay(date) || date > latestAllowed()))) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("budget_loans").update({ settled_on: date, updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  if (error) return moreFail(error);
  refresh();
  return ok;
}

/** Removes a repayment typed by mistake, with its movement; the loan opens again if it was settled. */
export async function deleteLoanPayment(id: unknown): Promise<ActionResult> {
  if (!isId(id)) return fail("validation");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data: row, error: readError } = await supabase.from("budget_loan_payments").select("*").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (readError) return moreFail(readError);
  if (!row) return fail("validation");
  const payment = toLoanPayment(row);
  const { error } = await supabase.from("budget_loan_payments").delete().eq("id", payment.id).eq("user_id", user.id);
  if (error) return moreFail(error);
  const { data: loanRow } = await supabase.from("budget_loans").select("*").eq("id", payment.loan_id).eq("user_id", user.id).maybeSingle();
  if (payment.account_id && loanRow) {
    // The repayment's movement: same loan, account, day and amount, and the repayment's direction.
    const { data: twins } = await supabase.from("budget_transactions").select("id").eq("user_id", user.id).eq("loan_id", payment.loan_id)
      .eq("kind", loanMovementKind(toLoan(loanRow).direction, true)).eq("account_id", payment.account_id).eq("occurred_on", payment.paid_on).eq("amount", payment.amount).limit(1);
    const target = twins?.[0]?.id;
    if (target) await supabase.from("budget_transactions").delete().eq("id", target).eq("user_id", user.id);
  }
  await supabase.from("budget_loans").update({ settled_on: null, updated_at: new Date().toISOString() }).eq("id", payment.loan_id).eq("user_id", user.id);
  refresh();
  return ok;
}
