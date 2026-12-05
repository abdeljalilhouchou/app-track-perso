import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getBudgetSettings, getCurrentUser } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { monthBudgets, monthTotals, toGoal, toLimit, toLimitMove, toPlan, toTemplate, type Goal, type IncomeTemplate, type Limit, type LimitMove, type SavingsPlan } from "@/lib/budget-plan";
import { toLoan, toLoanPayment, type Loan, type LoanPayment } from "@/lib/budget-more";
import { balances, monthFlows, orderAccounts, sanitizeSettings, toAccount, toMovement, totalIn, type Account, type BudgetSettings, type CardStyle, type Currency, type Movement } from "@/lib/budget";

/**
 * Step 2 (migration 0028): budgets, their moves, income templates, savings plans and goals.
 * Step 4 (migration 0031): `fixed`, the fixed expenses, kept in the same table as the incomes.
 */
export type PlanData = { limits: Limit[]; moves: LimitMove[]; templates: IncomeTemplate[]; fixed: IncomeTemplate[]; plans: SavingsPlan[]; goals: Goal[] };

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
    const all = templates.map(toTemplate);
    return {
      limits: limits.map(toLimit), moves: moves.map(toLimitMove), plans: plans.map(toPlan), goals: goals.map(toGoal),
      templates: all.filter((template) => template.kind === "income"), fixed: all.filter((template) => template.kind === "expense"),
    };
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

/** Step 4 (migration 0031): loans and their repayments; null while the migration has not been run. */
export type LoansData = { loans: Loan[]; payments: LoanPayment[] } | null;

export async function loadLoans(): Promise<LoansData> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  try {
    const [loans, payments] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_loans").select("*").eq("user_id", user.id).order("created_at").order("id").range(from, to)),
      fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("budget_loan_payments").select("*").eq("user_id", user.id).order("paid_on").order("created_at").order("id").range(from, to)),
    ]);
    return { loans: loans.map(toLoan), payments: payments.map(toLoanPayment) };
  } catch {
    return null;
  }
}

/** What the other modules noted over the last days, for "what your modules tell". Each part is empty when its module has nothing. */
export type LinksData = { since: string; until: string; moods: { date: string; score: number }[]; sessions: string[]; meals: string[]; habits: string[] };

export async function loadLinks(today: string, days = 90): Promise<LinksData> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const start = new Date(`${today}T12:00:00Z`);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const since = start.toISOString().slice(0, 10);
  // Each module is read on its own: one missing table must not hide the others.
  const read = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) => { try { return await fetchAllRows<T>(page); } catch { return [] as T[]; } };
  const [moods, workouts, meals, habits] = await Promise.all([
    read<{ entry_date: string; mood_score: number }>((from, to) => supabase.from("mood_entries").select("entry_date, mood_score").eq("user_id", user.id).gte("entry_date", since).lte("entry_date", today).order("entry_date").range(from, to)),
    read<{ workout_date: string }>((from, to) => supabase.from("workouts").select("workout_date").eq("user_id", user.id).gte("workout_date", since).lte("workout_date", today).order("workout_date").range(from, to)),
    read<{ entry_date: string }>((from, to) => supabase.from("meal_entries").select("entry_date").eq("user_id", user.id).gte("entry_date", since).lte("entry_date", today).order("entry_date").range(from, to)),
    read<{ log_date: string; is_joker?: boolean | null }>((from, to) => supabase.from("habit_logs").select("log_date, is_joker").eq("user_id", user.id).gte("log_date", since).lte("log_date", today).order("log_date").range(from, to)),
  ]);
  return {
    since, until: today,
    moods: moods.map((row) => ({ date: row.entry_date, score: Number(row.mood_score) })),
    sessions: workouts.map((row) => row.workout_date),
    meals: [...new Set(meals.map((row) => row.entry_date))],
    habits: [...new Set(habits.filter((row) => !row.is_joker).map((row) => row.log_date))],
  };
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
