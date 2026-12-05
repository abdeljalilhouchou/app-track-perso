// Budget statistics: where the money went this month, six months side by side, and what moved
// compared with last month. Everything is computed on the phone from the movements already loaded.
// Transfers are not spending: only their fee counts as an expense, as in the rest of Budget.

import { balances, convert, isLoanMovement, monthFlows, totalIn, type Account, type Currency, type Movement, type Rates } from "@/lib/budget";
import { daysInMonth, savedInMonth, shiftMonth } from "@/lib/budget-plan";

/** The three statistics screens: the month, six months side by side, what moved. */
export const STATS_VIEWS = ["month", "evolution", "trends"] as const;
export type StatsView = (typeof STATS_VIEWS)[number];

const cents = (value: number) => Math.round(value * 100);
const fromCents = (value: number) => value / 100;

export { daysInMonth, shiftMonth };

/** The `count` months ending with `last`, oldest first. */
export const lastMonths = (last: string, count: number) => Array.from({ length: count }, (_, i) => shiftMonth(last, i - count + 1));

type Scope = { accounts: Account[]; currency: Currency; rates: Rates };

/** Each expense of a month, in the chosen currency, with its category (a transfer fee counts as "other", as in the budgets). */
function spending(movements: Movement[], month: string, { accounts, currency, rates }: Scope, untilDay = 31) {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const out: { movement: Movement; category: string; amount: number; day: number }[] = [];
  for (const movement of movements) {
    if (!movement.occurred_on.startsWith(month)) continue;
    const day = Number(movement.occurred_on.slice(8, 10));
    if (day > untilDay || isLoanMovement(movement)) continue;
    const from = byId.get(movement.account_id)?.currency ?? currency;
    if (movement.kind === "expense") out.push({ movement, category: movement.category ?? "other", amount: convert(movement.amount, from, currency, rates), day });
    else if (movement.kind === "transfer" && movement.fee > 0) out.push({ movement, category: "other", amount: convert(movement.fee, from, currency, rates), day });
  }
  return out;
}

/** Spent per category, largest first. */
export function byCategory(movements: Movement[], month: string, scope: Scope, untilDay = 31): { category: string; amount: number }[] {
  const totals = new Map<string, number>();
  for (const item of spending(movements, month, scope, untilDay)) totals.set(item.category, (totals.get(item.category) ?? 0) + cents(item.amount));
  return [...totals].map(([category, total]) => ({ category, amount: fromCents(total) })).sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
}

export type MonthStats = {
  month: string; spent: number; received: number; saved: number; perDay: number; days: number;
  categories: { category: string; amount: number }[];
  previous: { spent: number; received: number };
};

/** The month at a glance. For the current month the daily average counts the days gone so far. */
export function monthStats(movements: Movement[], month: string, today: string, scope: Scope): MonthStats {
  const flows = monthFlows(movements, scope.accounts, month, scope.currency, scope.rates);
  const before = monthFlows(movements, scope.accounts, shiftMonth(month, -1), scope.currency, scope.rates);
  const days = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : daysInMonth(month);
  return {
    month, spent: flows.expense, received: flows.income, saved: savedInMonth(movements, scope.accounts, month, scope.currency, scope.rates),
    perDay: days > 0 ? Math.round(flows.expense / days) : 0, days,
    categories: byCategory(movements, month, scope),
    previous: { spent: before.expense, received: before.income },
  };
}

/** Change from `before` to `now` as a whole percentage; null when there was nothing before. */
export const percentChange = (now: number, before: number): number | null => before > 0 ? Math.round(((now - before) / before) * 100) : null;

export type MonthPoint = { month: string; received: number; spent: number; kept: number; total: number };

/** Received, spent, kept and the total of all accounts at the end of each month. */
export function evolution(movements: Movement[], months: string[], scope: Scope): MonthPoint[] {
  return months.map((month) => {
    const flows = monthFlows(movements, scope.accounts, month, scope.currency, scope.rates);
    const end = `${month}-31`;
    const upTo = movements.filter((movement) => movement.occurred_on <= end);
    // An account opened later does not count yet (its opening balance is not known for that time).
    const existing = scope.accounts.filter((account) => account.created_at.slice(0, 7) <= month);
    return {
      month, received: flows.income, spent: flows.expense, kept: fromCents(cents(flows.income) - cents(flows.expense)),
      total: totalIn(existing, balances(existing, upTo), scope.currency, scope.rates),
    };
  });
}

/** Averages over the months that had any movement, the share kept, and the best and tightest months. */
export function evolutionSummary(points: MonthPoint[]) {
  const active = points.filter((point) => point.received > 0 || point.spent > 0);
  const sum = (pick: (point: MonthPoint) => number) => active.reduce((total, point) => total + cents(pick(point)), 0);
  const n = active.length || 1;
  const received = sum((point) => point.received), spent = sum((point) => point.spent);
  const best = active.length ? active.reduce((a, b) => (b.kept > a.kept ? b : a)) : null;
  const tightest = active.length > 1 ? active.reduce((a, b) => (b.kept < a.kept ? b : a)) : null;
  return {
    months: active.length,
    received: Math.round(fromCents(received) / n), spent: Math.round(fromCents(spent) / n), kept: Math.round(fromCents(received - spent) / n),
    keptShare: received > 0 ? Math.round(((received - spent) / received) * 100) : null,
    best: best && best.kept > 0 ? best : null,
    tightest: tightest && tightest !== best ? tightest : null,
  };
}

export type CategoryDelta = { category: string; now: number; before: number; change: number; percent: number | null };

/**
 * Category by category, this month so far against the same days of last month (1st → today), the
 * biggest changes first.
 */
export function categoryDeltas(movements: Movement[], month: string, today: string, scope: Scope): CategoryDelta[] {
  const day = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : 31;
  const now = new Map(byCategory(movements, month, scope, day).map((item) => [item.category, item.amount]));
  const before = new Map(byCategory(movements, shiftMonth(month, -1), scope, day).map((item) => [item.category, item.amount]));
  return [...new Set([...now.keys(), ...before.keys()])].map((category) => {
    const a = now.get(category) ?? 0, b = before.get(category) ?? 0;
    return { category, now: a, before: b, change: fromCents(cents(a) - cents(b)), percent: percentChange(a, b) };
  }).sort((x, y) => Math.abs(y.change) - Math.abs(x.change) || x.category.localeCompare(y.category));
}

/** Spent on each day of the month (index 0 = the 1st). */
export function dailySpending(movements: Movement[], month: string, scope: Scope): number[] {
  const days = Array.from({ length: daysInMonth(month) }, () => 0);
  for (const item of spending(movements, month, scope)) days[item.day - 1] += cents(item.amount);
  return days.map(fromCents);
}

/** 0 (nothing) to 4 (one of the heaviest days), relative to the month's own heaviest day. */
export function heatLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  const share = value / max;
  return share < 0.15 ? 1 : share < 0.4 ? 2 : share < 0.75 ? 3 : 4;
}

/** The month's largest single expenses. */
export function biggestExpenses(movements: Movement[], month: string, scope: Scope, count = 3) {
  return spending(movements, month, scope).filter((item) => item.movement.kind === "expense")
    .sort((a, b) => b.amount - a.amount || b.movement.occurred_on.localeCompare(a.movement.occurred_on)).slice(0, count);
}
