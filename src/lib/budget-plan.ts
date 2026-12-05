// Budget, step 2: monthly budgets per category and their alerts, income templates, the savings
// plan and goals. Pure functions (no I/O), so they can be tested and used on both sides.

import {
  convert, EXPENSE_CATEGORIES, INCOME_CATEGORIES, isLoanMovement, parseAmount,
  type Account, type Currency, type Movement, type Rates,
} from "./budget";

export const ALERT_LEVELS = [50, 80, 100] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];
export const TEMPLATE_MODES = ["remind", "auto", "keep"] as const;
export type TemplateMode = (typeof TEMPLATE_MODES)[number];

export type Limit = {
  id: string; category: string; amount: number; on_exceed: "warn" | "ask";
  alert_at: AlertLevel[]; pace_alert: boolean; carry_over: boolean;
};
export type LimitMove = { id: string; month: string; from_category: string; to_category: string; amount: number };
export const TEMPLATE_KINDS = ["income", "expense"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];
/** A recurring income (salary…) or, since migration 0031, a fixed expense (rent, subscription…). */
export type IncomeTemplate = {
  id: string; name: string; icon: string; category: string; amount: number | null; account_id: string;
  day_of_month: number | null; mode: TemplateMode; position: number; kind: TemplateKind;
};
export type SavingsPlan = { account_id: string; amount: number; day_of_month: number; start_on: string; end_on: string | null };
export type Goal = { id: string; name: string; target: number; saved: number; due_on: string | null; account_id: string | null; position: number };

const num = (value: unknown) => { const n = typeof value === "string" ? Number(value) : value; return typeof n === "number" && Number.isFinite(n) ? n : 0; };
const round2 = (value: number) => Math.round(value * 100) / 100;
const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const isExpenseCategory = (value: unknown): value is string => typeof value === "string" && (EXPENSE_CATEGORIES as readonly string[]).includes(value);

/* ---------- Months and days ---------- */

export const daysInMonth = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
/** The day `day` of `month`, moved to the month's last day when it does not exist (31 → 30 Nov). */
export function dayIn(month: string, day: number) {
  return `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
}
/** Days of `month` already lived on `today` (1 to the month's length); 0 for a future month. */
export function daysElapsed(month: string, today: string) {
  if (today.slice(0, 7) < month) return 0;
  if (today.slice(0, 7) > month) return daysInMonth(month);
  return Number(today.slice(8, 10));
}

/* ---------- Rows from the database ---------- */

export function toLimit(row: Record<string, unknown>): Limit {
  const levels = Array.isArray(row.alert_at) ? row.alert_at.map(Number).filter((level): level is AlertLevel => (ALERT_LEVELS as readonly number[]).includes(level)) : [];
  return {
    id: String(row.id), category: String(row.category ?? "other"), amount: num(row.amount), on_exceed: row.on_exceed === "ask" ? "ask" : "warn",
    alert_at: [...new Set(levels)].sort((a, b) => a - b), pace_alert: row.pace_alert !== false, carry_over: row.carry_over === true,
  };
}
export function toLimitMove(row: Record<string, unknown>): LimitMove {
  return { id: String(row.id), month: String(row.month ?? ""), from_category: String(row.from_category ?? ""), to_category: String(row.to_category ?? ""), amount: num(row.amount) };
}
export function toTemplate(row: Record<string, unknown>): IncomeTemplate {
  const kind: TemplateKind = row.kind === "expense" ? "expense" : "income";
  const categories: readonly string[] = kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  return {
    id: String(row.id), name: String(row.name ?? ""), icon: String(row.icon ?? "salary"), kind,
    category: typeof row.category === "string" && categories.includes(row.category) ? row.category : "other",
    amount: row.amount === null || row.amount === undefined ? null : num(row.amount), account_id: String(row.account_id ?? ""),
    day_of_month: row.day_of_month === null || row.day_of_month === undefined ? null : num(row.day_of_month),
    mode: (TEMPLATE_MODES as readonly unknown[]).includes(row.mode) ? row.mode as TemplateMode : "keep", position: num(row.position),
  };
}
export function toPlan(row: Record<string, unknown>): SavingsPlan {
  return { account_id: String(row.account_id), amount: num(row.amount), day_of_month: num(row.day_of_month) || 1, start_on: String(row.start_on ?? ""), end_on: typeof row.end_on === "string" ? row.end_on : null };
}
export function toGoal(row: Record<string, unknown>): Goal {
  return { id: String(row.id), name: String(row.name ?? ""), target: num(row.target), saved: num(row.saved), due_on: typeof row.due_on === "string" ? row.due_on : null, account_id: typeof row.account_id === "string" ? row.account_id : null, position: num(row.position) };
}

/* ---------- Monthly budgets ---------- */

/** What was spent per category in `month`, in the main currency (transfer fees count as "other"). */
export function spentByCategory(movements: Movement[], accounts: Account[], month: string, currency: Currency, rates: Rates): Record<string, number> {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const result: Record<string, number> = {};
  for (const movement of movements) {
    if (!movement.occurred_on.startsWith(month)) continue;
    const account = byId.get(movement.account_id);
    if (!account || isLoanMovement(movement)) continue;
    const value = movement.kind === "expense" ? movement.amount : movement.kind === "transfer" ? movement.fee : 0;
    if (!value) continue;
    const category = movement.kind === "expense" ? movement.category ?? "other" : "other";
    result[category] = round2((result[category] ?? 0) + convert(value, account.currency, currency, rates));
  }
  return result;
}

/** A budget's amount for one month: the base, what was carried over from last month, and the month's moves. */
export function limitFor(limit: Limit, month: string, moves: LimitMove[], previousSpent: number | null): number {
  let total = limit.amount;
  if (limit.carry_over && previousSpent !== null) total += Math.max(0, limit.amount - previousSpent);
  for (const move of moves) {
    if (move.month !== month) continue;
    if (move.to_category === limit.category) total += move.amount;
    if (move.from_category === limit.category) total -= move.amount;
  }
  return round2(Math.max(0, total));
}

export type BudgetStatus = "ok" | "fast" | "near" | "over";
export type BudgetRow = {
  limit: Limit; category: string; amount: number; spent: number; left: number; share: number;
  /** What the month will cost at this pace (null before the month starts). */
  projected: number | null; perDay: number; daysLeft: number; status: BudgetStatus;
};

/**
 * Every budget of `month` with where it stands on `today`: spent, left, the share used, what
 * the month will cost at this pace, and how much per day keeps it on track.
 */
export function monthBudgets(limits: Limit[], moves: LimitMove[], movements: Movement[], accounts: Account[], month: string, today: string, currency: Currency, rates: Rates): BudgetRow[] {
  const spent = spentByCategory(movements, accounts, month, currency, rates);
  const previous = spentByCategory(movements, accounts, shiftMonth(month, -1), currency, rates);
  const days = daysInMonth(month);
  const elapsed = daysElapsed(month, today);
  const daysLeft = Math.max(0, days - elapsed + (elapsed > 0 && elapsed < days ? 1 : 0));
  return limits.map((limit) => {
    const amount = limitFor(limit, month, moves, limit.carry_over ? previous[limit.category] ?? 0 : null);
    const used = spent[limit.category] ?? 0;
    const left = round2(amount - used);
    const share = amount > 0 ? used / amount : used > 0 ? Infinity : 0;
    // A pace is only meaningful after a few days.
    const projected = elapsed >= 5 ? round2((used / elapsed) * days) : elapsed > 0 ? used : null;
    const perDay = daysLeft > 0 ? round2(Math.max(0, left) / daysLeft) : 0;
    const status: BudgetStatus = used > amount ? "over" : share >= 0.8 ? "near" : limit.pace_alert && projected !== null && elapsed >= 5 && elapsed < days && projected > amount * 1.05 ? "fast" : "ok";
    return { limit, category: limit.category, amount, spent: used, left, share, projected, perDay, daysLeft, status };
  }).sort((a, b) => b.share - a.share || a.category.localeCompare(b.category));
}

export type MonthTotals = { amount: number; spent: number; left: number; share: number; perDay: number; daysLeft: number };
export function monthTotals(rows: BudgetRow[]): MonthTotals {
  const amount = round2(rows.reduce((sum, row) => sum + row.amount, 0));
  const spent = round2(rows.reduce((sum, row) => sum + row.spent, 0));
  const daysLeft = rows[0]?.daysLeft ?? 0;
  const left = round2(amount - spent);
  return { amount, spent, left, share: amount > 0 ? spent / amount : 0, perDay: daysLeft > 0 ? round2(Math.max(0, left) / daysLeft) : 0, daysLeft };
}

/* ---------- Alerts ---------- */

export type BudgetAlert =
  | { kind: "level"; category: string; level: AlertLevel; left: number; perDay: number; daysLeft: number }
  | { kind: "over"; category: string; over: number; daysLeft: number }
  | { kind: "pace"; category: string; projected: number; extra: number; perDay: number };

/** What the month's budgets have to say today, the most urgent first. */
export function budgetAlerts(rows: BudgetRow[]): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];
  for (const row of rows) {
    if (row.spent > row.amount && row.limit.alert_at.includes(100)) { alerts.push({ kind: "over", category: row.category, over: round2(row.spent - row.amount), daysLeft: row.daysLeft }); continue; }
    const reached = [...row.limit.alert_at].reverse().find((level) => level < 100 ? row.share * 100 >= level : row.spent >= row.amount);
    if (reached) { alerts.push({ kind: "level", category: row.category, level: reached, left: Math.max(0, row.left), perDay: row.perDay, daysLeft: row.daysLeft }); continue; }
    if (row.status === "fast" && row.projected !== null) alerts.push({ kind: "pace", category: row.category, projected: row.projected, extra: round2(row.projected - row.amount), perDay: row.perDay });
  }
  const rank = { over: 0, level: 1, pace: 2 } as const;
  return alerts.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** The alert level an expense makes the budget cross (null when none). */
export function crossedLevel(row: BudgetRow, added: number): AlertLevel | null {
  const before = row.spent, after = row.spent + added;
  if (row.amount <= 0) return null;
  const hit = row.limit.alert_at.filter((level) => before < (row.amount * level) / 100 && after >= (row.amount * level) / 100);
  return hit.length ? hit[hit.length - 1] : null;
}

export type ExpenseCheck = { row: BudgetRow; after: number; over: number; level: AlertLevel | null; donors: { category: string; room: number }[] };

/**
 * Before an expense is saved: which budget it falls in, where that budget will be, and when it
 * goes over, the budgets that have enough room left to cover the difference.
 */
export function checkExpense(rows: BudgetRow[], category: string, amountInMain: number): ExpenseCheck | null {
  const row = rows.find((item) => item.category === category);
  if (!row) return null;
  const after = round2(row.spent + amountInMain);
  const over = round2(Math.max(0, after - Math.max(row.amount, row.spent)));
  const donors = over > 0 ? rows.filter((item) => item.category !== category && item.left >= over).map((item) => ({ category: item.category, room: item.left })).sort((a, b) => b.room - a.room) : [];
  return { row, after, over, level: crossedLevel(row, amountInMain), donors };
}

/* ---------- Savings plan and goals ---------- */

/** Dates of the plan's payments, from its start to its end (or to `until` when it has none). */
export function planDates(plan: SavingsPlan, until: string): string[] {
  const end = plan.end_on && plan.end_on < until ? plan.end_on : until;
  const dates: string[] = [];
  let month = plan.start_on.slice(0, 7);
  for (let i = 0; i < 600; i++) {
    const date = dayIn(month, plan.day_of_month);
    if (date > end) break;
    if (date >= plan.start_on) dates.push(date);
    month = shiftMonth(month, 1);
  }
  return dates;
}

export type PlanProgress = { done: number; total: number | null; next: string | null; finalAmount: number | null };

/** How far the plan is on `today`: payments due so far, the total, the next one, and the balance at the end. */
export function planProgress(plan: SavingsPlan, today: string, balance: number): PlanProgress {
  const due = planDates(plan, today);
  const all = plan.end_on ? planDates(plan, plan.end_on) : null;
  const next = planDates(plan, plan.end_on ?? dayIn(shiftMonth(today.slice(0, 7), 2), 31)).find((date) => date > today) ?? null;
  const remaining = all ? all.length - due.length : 0;
  return { done: due.length, total: all ? all.length : null, next, finalAmount: all ? round2(balance + remaining * plan.amount) : null };
}

/** What went into savings accounts in `month` (transfers in, incomes on them), in the main currency. */
export function savedInMonth(movements: Movement[], accounts: Account[], month: string, currency: Currency, rates: Rates): number {
  const savings = new Map(accounts.filter((account) => account.kind === "savings").map((account) => [account.id, account]));
  let total = 0;
  for (const movement of movements) {
    if (!movement.occurred_on.startsWith(month)) continue;
    if (movement.kind === "transfer" && movement.to_account_id && savings.has(movement.to_account_id) && !savings.has(movement.account_id)) {
      total += convert(movement.to_amount ?? 0, savings.get(movement.to_account_id)!.currency, currency, rates);
    }
    if (movement.kind === "income" && savings.has(movement.account_id) && !isLoanMovement(movement)) total += convert(movement.amount, savings.get(movement.account_id)!.currency, currency, rates);
  }
  return round2(total);
}

export type GoalState = { share: number; left: number; perMonth: number | null; onTrack: boolean | null };

/** A goal's progress; with a date, what is needed each month and whether the pace holds. */
export function goalState(goal: Goal, today: string): GoalState {
  const left = round2(Math.max(0, goal.target - goal.saved));
  const share = goal.target > 0 ? Math.min(1, goal.saved / goal.target) : 0;
  if (!goal.due_on) return { share, left, perMonth: null, onTrack: null };
  const months = Math.max(1, (Number(goal.due_on.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(goal.due_on.slice(5, 7)) - Number(today.slice(5, 7)));
  return { share, left, perMonth: goal.due_on > today ? round2(left / months) : left, onTrack: left === 0 ? true : goal.due_on > today };
}

/* ---------- Income templates ---------- */

/** Templates whose day has come this month and that were not used yet (for "expected" and automatic incomes). */
export function dueTemplates(templates: IncomeTemplate[], movements: Movement[], today: string): IncomeTemplate[] {
  const month = today.slice(0, 7);
  const used = new Set(movements.filter((movement) => movement.template_id && movement.occurred_on.startsWith(month)).map((movement) => movement.template_id));
  return templates.filter((template) => template.mode !== "keep" && template.day_of_month !== null && !used.has(template.id) && dayIn(month, template.day_of_month) <= today);
}

/* ---------- Input checks ---------- */

export type LimitInput = { category: string; amount: number; on_exceed: "warn" | "ask"; alert_at: AlertLevel[]; pace_alert: boolean; carry_over: boolean };
export function validateLimitInput(input: Record<string, unknown>): LimitInput | null {
  if (!isExpenseCategory(input.category)) return null;
  const amount = parseAmount(input.amount);
  if (amount === null) return null;
  const levels = Array.isArray(input.alert_at) ? input.alert_at.map(Number) : [];
  if (levels.some((level) => !(ALERT_LEVELS as readonly number[]).includes(level))) return null;
  return {
    category: input.category, amount, on_exceed: input.on_exceed === "ask" ? "ask" : "warn",
    alert_at: [...new Set(levels)].sort((a, b) => a - b) as AlertLevel[], pace_alert: input.pace_alert !== false, carry_over: input.carry_over === true,
  };
}

export type TemplateInput = { name: string; icon: string; category: string; amount: number | null; accountId: string; day: number | null; mode: TemplateMode; kind: TemplateKind };
export function validateTemplateInput(input: Record<string, unknown>): TemplateInput | null {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 40 || !isId(input.accountId)) return null;
  const kind: TemplateKind = input.kind === "expense" ? "expense" : "income";
  const categories: readonly string[] = kind === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const category = typeof input.category === "string" && categories.includes(input.category) ? input.category : "other";
  const amount = input.amount === null || input.amount === undefined || input.amount === "" ? null : parseAmount(input.amount);
  if (input.amount !== null && input.amount !== undefined && input.amount !== "" && amount === null) return null;
  const day = input.day === null || input.day === undefined || input.day === "" ? null : Number(input.day);
  if (day !== null && !(Number.isInteger(day) && day >= 1 && day <= 31)) return null;
  const mode = (TEMPLATE_MODES as readonly unknown[]).includes(input.mode) ? input.mode as TemplateMode : "keep";
  // An automatic income needs its amount and its day.
  if (mode === "auto" && (amount === null || day === null)) return null;
  if (mode === "remind" && day === null) return null;
  const icon = typeof input.icon === "string" && /^[a-z]{1,20}$/.test(input.icon) ? input.icon : category;
  return { name, icon, category, amount, accountId: input.accountId, day, mode, kind };
}

export type PlanInput = { accountId: string; amount: number; day: number; start: string; end: string | null };
export function validatePlanInput(input: Record<string, unknown>): PlanInput | null {
  if (!isId(input.accountId)) return null;
  const amount = parseAmount(input.amount);
  const day = Number(input.day);
  if (amount === null || !Number.isInteger(day) || day < 1 || day > 31 || !isIsoDate(input.start)) return null;
  const end = input.end === null || input.end === undefined || input.end === "" ? null : input.end;
  if (end !== null && (!isIsoDate(end) || end <= input.start)) return null;
  return { accountId: input.accountId, amount, day, start: input.start, end };
}

export type GoalInput = { name: string; target: number; saved: number; due: string | null; accountId: string | null };
export function validateGoalInput(input: Record<string, unknown>): GoalInput | null {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 40) return null;
  const target = parseAmount(input.target);
  if (target === null) return null;
  const saved = input.saved === undefined || input.saved === null || input.saved === "" || input.saved === "0" || input.saved === 0 ? 0 : parseAmount(input.saved);
  if (saved === null) return null;
  const due = input.due === null || input.due === undefined || input.due === "" ? null : input.due;
  if (due !== null && !isIsoDate(due)) return null;
  const accountId = isId(input.accountId) ? input.accountId : null;
  return { name, target, saved, due, accountId };
}


/** The movement an automatic income (or fixed expense) adds on its day. */
export function toMovementTemplateRow(template: IncomeTemplate, userId: string, date: string) {
  return { user_id: userId, kind: template.kind, account_id: template.account_id, amount: template.amount ?? 0, category: template.category, note: template.name, occurred_on: date, template_id: template.id };
}

/* ---------- Push notifications ---------- */

/** How an alert is remembered once sent: each one goes out once per category and month. */
export function alertKey(alert: BudgetAlert): string {
  return alert.kind === "level" ? `level-${alert.level}` : alert.kind;
}

/**
 * The budget alert worth a notification now: the most urgent one not sent yet this month.
 * Going over makes the lower levels of the same category old news.
 */
export function nextBudgetAlert(alerts: BudgetAlert[], sent: readonly { category: string; alert: string }[]): BudgetAlert | null {
  const done = new Set(sent.map((item) => `${item.category}:${item.alert}`));
  return alerts.find((alert) => !done.has(`${alert.category}:${alertKey(alert)}`)) ?? null;
}

/** Incomes expected exactly today (reminded or automatic) and not added yet this month. */
export function incomesDueToday(templates: IncomeTemplate[], movements: Movement[], today: string): IncomeTemplate[] {
  return dueTemplates(templates.filter((template) => template.kind === "income"), movements, today).filter((template) => template.day_of_month !== null && dayIn(today.slice(0, 7), template.day_of_month) === today);
}

/** Automatic incomes added on today's date (by the server or when Budget opened), for the notification. */
export function incomesAddedToday(templates: IncomeTemplate[], movements: Movement[], today: string): { name: string; movement: Movement }[] {
  const auto = new Map(templates.filter((template) => template.mode === "auto" && template.kind === "income").map((template) => [template.id, template]));
  return movements.filter((movement) => movement.kind === "income" && movement.template_id && auto.has(movement.template_id) && movement.occurred_on === today)
    .map((movement) => ({ name: auto.get(movement.template_id as string)!.name, movement }));
}
