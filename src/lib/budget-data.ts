import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getBudgetSettings, getCurrentUser } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { monthBudgets, monthTotals, toGoal, toLimit, toLimitMove, toPlan, toTemplate, type Goal, type IncomeTemplate, type Limit, type LimitMove, type SavingsPlan } from "@/lib/budget-plan";
import { balances, monthFlows, orderAccounts, sanitizeSettings, toAccount, toMovement, totalIn, type Account, type BudgetSettings, type CardStyle, type Currency, type Movement } from "@/lib/budget";

/** Step 2 (migration 0028): budgets, their moves, income templates, savings plans and goals. */
export type PlanData = { limits: Limit[]; moves: LimitMove[]; templates: IncomeTemplate[]; plans: SavingsPlan[]; goals: Goal[] };

export type BudgetData =
  | { state: "schema" }
  | { state: "ready"; settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan: PlanData | null };

/** Null while migration 0028 has not been run: the step 1 screens keep working without it. */
async function loadPlan(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<PlanData | null> {
  try {
    const [limits, moves, templates, plans, goals] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_limits").select("*").eq("user_id", userId).order("category").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_limit_moves").select("*").eq("user_id", userId).order("created_at").order("id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_income_templates").select("*").eq("user_id", userId).order("position").order("id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_savings_plans").select("*").eq("user_id", userId).order("account_id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_goals").select("*").eq("user_id", userId).order("position").order("id").range(from, to)),
    ]);
    return { limits: limits.map(toLimit), moves: moves.map(toLimitMove), templates: templates.map(toTemplate), plans: plans.map(toPlan), goals: goals.map(toGoal) };
  } catch {
    return null;
  }
}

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
    const [accountRows, movementRows, plan] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_accounts")
        .select("id, name, kind, currency, opening_balance, last4, style, position, archived, created_at")
        .eq("user_id", user.id).order("position").order("created_at").order("id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_transactions")
        .select("*")
        .eq("user_id", user.id).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to)),
      loadPlan(supabase, user.id),
    ]);
    return {
      state: "ready", settings, plan,
      accounts: orderAccounts(accountRows.map(toAccount)).filter((account) => !account.archived),
      movements: movementRows.map(toMovement),
    };
  } catch {
    return { state: "schema" };
  }
}

export type BudgetSummary = {
  currency: Currency; total: number; income: number; expense: number; accounts: number;
  /** The two cards drawn on the tile: the everyday account in front. */
  cards: CardStyle[];
  /** This month's budgets, when some are set (migration 0028). */
  month: { left: number; share: number } | null;
};

/** The home tile: null when the module is off or not available yet. */
export async function loadBudgetSummary(today: string): Promise<BudgetSummary | null> {
  const month = today.slice(0, 7);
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
        .select("*").eq("user_id", user.id).order("id").range(from, to)),
    ]);
    const accounts = accountRows.map(toAccount).filter((account) => !account.archived);
    const movements = movementRows.map(toMovement);
    const flows = monthFlows(movements, accounts, month, settings.currency, settings.rates);
    // The two cards on top of the wallet pile, in the order the person chose.
    const pile = orderAccounts(accounts);
    const front = pile[pile.length - 1];
    const back = pile[pile.length - 2];
    const plan = await loadPlan(supabase, user.id);
    const rows = plan?.limits.length ? monthBudgets(plan.limits, plan.moves, movements, accountRows.map(toAccount), month, today, settings.currency, settings.rates) : [];
    const totals = rows.length ? monthTotals(rows) : null;
    return {
      currency: settings.currency, total: totalIn(accounts, balances(accounts, movements), settings.currency, settings.rates), income: flows.income, expense: flows.expense, accounts: accounts.length,
      cards: [back?.style ?? "emerald", front?.style ?? "indigo"],
      month: totals ? { left: totals.left, share: totals.share } : null,
    };
  } catch {
    return null;
  }
}
