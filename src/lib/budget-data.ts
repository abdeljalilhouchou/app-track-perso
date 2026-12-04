import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getBudgetSettings, getCurrentUser } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { balances, monthFlows, orderAccounts, sanitizeSettings, toAccount, toMovement, totalIn, type Account, type BudgetSettings, type Currency, type Movement } from "@/lib/budget";

export type BudgetData =
  | { state: "schema" }
  | { state: "ready"; settings: BudgetSettings; accounts: Account[]; movements: Movement[] };

/**
 * Everything the Budget pages need: the settings, the accounts and every movement (balances are
 * computed from all of them). Sends to Profile > My modules when the module is off.
 */
export async function loadBudget(): Promise<BudgetData> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const raw = await getBudgetSettings();
  if (raw === null) return { state: "schema" };
  const settings = sanitizeSettings(raw);
  if (!settings.enabled) redirect("/profil/modules");

  const supabase = await createClient();
  try {
    const [accountRows, movementRows] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_accounts")
        .select("id, name, kind, currency, opening_balance, last4, style, position, archived, created_at")
        .eq("user_id", user.id).order("position").order("created_at").order("id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_transactions")
        .select("id, kind, account_id, to_account_id, amount, to_amount, fee, category, note, occurred_on, created_at")
        .eq("user_id", user.id).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to)),
    ]);
    return {
      state: "ready", settings,
      accounts: orderAccounts(accountRows.map(toAccount)).filter((account) => !account.archived),
      movements: movementRows.map(toMovement),
    };
  } catch {
    return { state: "schema" };
  }
}

export type BudgetSummary = { currency: Currency; total: number; income: number; expense: number; accounts: number };

/** The home tile: null when the module is off or not available yet. */
export async function loadBudgetSummary(month: string): Promise<BudgetSummary | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const raw = await getBudgetSettings();
  if (raw === null) return null;
  const settings = sanitizeSettings(raw);
  if (!settings.enabled) return null;
  const supabase = await createClient();
  try {
    const [accountRows, movementRows] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_accounts")
        .select("id, name, kind, currency, opening_balance, last4, style, position, archived, created_at").eq("user_id", user.id).order("id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_transactions")
        .select("id, kind, account_id, to_account_id, amount, to_amount, fee, category, note, occurred_on, created_at").eq("user_id", user.id).order("id").range(from, to)),
    ]);
    const accounts = accountRows.map(toAccount).filter((account) => !account.archived);
    const movements = movementRows.map(toMovement);
    const flows = monthFlows(movements, accounts, month, settings.currency, settings.rates);
    return { currency: settings.currency, total: totalIn(accounts, balances(accounts, movements), settings.currency, settings.rates), income: flows.income, expense: flows.expense, accounts: accounts.length };
  } catch {
    return null;
  }
}
