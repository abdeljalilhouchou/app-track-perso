// Budget, step 4: fixed expenses, loans and debts, search and export, links with the other
// modules, and the monthly recap. Pure functions (no I/O), so they can be tested and used on
// both sides.

import {
  convert, isCurrency, isLoanMovement, parseAmount,
  type Account, type Currency, type Movement, type MovementKind, type Rates,
} from "./budget";
import { dayIn, daysInMonth, savedInMonth, shiftMonth, type IncomeTemplate } from "./budget-plan";

const round2 = (value: number) => Math.round(value * 100) / 100;
const num = (value: unknown) => { const n = typeof value === "string" ? Number(value) : value; return typeof n === "number" && Number.isFinite(n) ? n : 0; };
const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/* ---------- Fixed expenses ---------- */

export type FixedStatus = "paid" | "late" | "due" | "upcoming" | "nodate";
export type FixedItem = {
  template: IncomeTemplate; date: string | null; status: FixedStatus;
  /** What was paid this month (in the account's currency), when it was. */
  paid: number | null; movementId: string | null;
  /** The amount in the main currency: what was paid, else the usual amount (null when it varies). */
  amount: number | null;
};
export type FixedMonth = { items: FixedItem[]; total: number; paid: number; left: number; count: number; paidCount: number; variable: number };

/**
 * The month's fixed expenses: when each one falls, whether it is paid, and the totals. `left`
 * is what is still to be paid this month: the money to keep aside.
 */
export function fixedOfMonth(templates: IncomeTemplate[], movements: Movement[], accounts: Account[], month: string, today: string, currency: Currency, rates: Rates): FixedMonth {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const fixed = templates.filter((template) => template.kind === "expense");
  const paidBy = new Map<string, Movement>();
  for (const movement of movements) if (movement.template_id && movement.kind === "expense" && movement.occurred_on.startsWith(month)) paidBy.set(movement.template_id, movement);
  const thisMonth = today.slice(0, 7);
  const items: FixedItem[] = fixed.map((template) => {
    const date = template.day_of_month ? dayIn(month, template.day_of_month) : null;
    const movement = paidBy.get(template.id) ?? null;
    const accountCurrency = byId.get(movement?.account_id ?? template.account_id)?.currency ?? currency;
    const raw = movement ? movement.amount : template.amount;
    const status: FixedStatus = movement ? "paid" : !date ? "nodate"
      : month < thisMonth ? "late" : month > thisMonth ? "upcoming"
      : date < today ? "late" : date === today ? "due" : "upcoming";
    return { template, date, status, paid: movement ? movement.amount : null, movementId: movement?.id ?? null, amount: raw === null ? null : convert(raw, accountCurrency, currency, rates) };
  }).sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.template.position - b.template.position || a.template.name.localeCompare(b.template.name));
  let total = 0, paid = 0, left = 0, variable = 0;
  for (const item of items) {
    if (item.amount === null) { variable += 1; continue; }
    total += item.amount;
    if (item.status === "paid") paid += item.amount; else left += item.amount;
  }
  return { items, total: round2(total), paid: round2(paid), left: round2(left), count: items.length, paidCount: items.filter((item) => item.status === "paid").length, variable };
}

/** What the fixed expenses cost over a year, at their usual amounts, in the main currency. */
export function fixedPerYear(month: FixedMonth): number {
  return round2(month.items.reduce((sum, item) => sum + (item.template.amount === null ? 0 : (item.amount ?? 0)), 0) * 12);
}

/**
 * The money really free to spend: what is on the everyday accounts (savings set aside) minus
 * the fixed expenses still to pay this month.
 */
export function freeToSpend(accounts: Account[], balanceById: Record<string, number>, fixedLeft: number, currency: Currency, rates: Rates): { available: number; free: number } {
  let available = 0;
  for (const account of accounts) if (account.kind !== "savings") available += convert(balanceById[account.id] ?? 0, account.currency, currency, rates);
  available = round2(available);
  return { available, free: round2(available - fixedLeft) };
}

/** Fixed expenses whose day is today and that are still to pay (reminded ones). */
export function fixedDueToday(templates: IncomeTemplate[], movements: Movement[], today: string): IncomeTemplate[] {
  const month = today.slice(0, 7);
  const paid = new Set(movements.filter((movement) => movement.template_id && movement.occurred_on.startsWith(month)).map((movement) => movement.template_id));
  return templates.filter((template) => template.kind === "expense" && template.mode === "remind" && template.day_of_month !== null && !paid.has(template.id) && dayIn(month, template.day_of_month) === today);
}

/** Fixed expenses added by themselves today, for the notification. */
export function fixedAddedToday(templates: IncomeTemplate[], movements: Movement[], today: string): { name: string; movement: Movement }[] {
  const auto = new Map(templates.filter((template) => template.kind === "expense" && template.mode === "auto").map((template) => [template.id, template]));
  return movements.filter((movement) => movement.kind === "expense" && movement.template_id && auto.has(movement.template_id) && movement.occurred_on === today)
    .map((movement) => ({ name: auto.get(movement.template_id as string)!.name, movement }));
}

/* ---------- Loans and debts ---------- */

export const LOAN_DIRECTIONS = ["lent", "borrowed"] as const;
export type LoanDirection = (typeof LOAN_DIRECTIONS)[number];
export type Loan = {
  id: string; person: string; direction: LoanDirection; amount: number; currency: Currency; note: string | null;
  started_on: string; due_on: string | null; settled_on: string | null; created_at: string;
};
export type LoanPayment = { id: string; loan_id: string; amount: number; paid_on: string; account_id: string | null; created_at: string };

export function toLoan(row: Record<string, unknown>): Loan {
  return {
    id: String(row.id), person: String(row.person ?? ""), direction: row.direction === "borrowed" ? "borrowed" : "lent", amount: num(row.amount),
    currency: isCurrency(row.currency) ? row.currency : "MAD", note: typeof row.note === "string" && row.note ? row.note : null,
    started_on: String(row.started_on ?? ""), due_on: typeof row.due_on === "string" ? row.due_on : null,
    settled_on: typeof row.settled_on === "string" ? row.settled_on : null, created_at: String(row.created_at ?? ""),
  };
}
export function toLoanPayment(row: Record<string, unknown>): LoanPayment {
  return { id: String(row.id), loan_id: String(row.loan_id ?? ""), amount: num(row.amount), paid_on: String(row.paid_on ?? ""), account_id: typeof row.account_id === "string" ? row.account_id : null, created_at: String(row.created_at ?? "") };
}

export type LoanState = { paid: number; left: number; share: number; settled: boolean; late: boolean; daysLate: number; daysLeft: number | null };

/** Where a loan stands on `today`: paid back, still due, and whether its date has passed. */
export function loanState(loan: Loan, payments: LoanPayment[], today: string): LoanState {
  const paid = round2(payments.filter((payment) => payment.loan_id === loan.id).reduce((sum, payment) => sum + payment.amount, 0));
  const left = round2(Math.max(0, loan.amount - paid));
  const settled = loan.settled_on !== null || left <= 0;
  const daysLeft = loan.due_on ? daysBetween(today, loan.due_on) : null;
  const late = !settled && daysLeft !== null && daysLeft < 0;
  return { paid, left: settled ? 0 : left, share: loan.amount > 0 ? Math.min(1, paid / loan.amount) : 0, settled, late, daysLate: late ? -(daysLeft as number) : 0, daysLeft };
}

export type LoanTotals = { owedToMe: number; iOwe: number; owing: number; owed: number; nextDebt: { person: string; due_on: string; days: number } | null };

/** What people owe the person and what the person owes, in the main currency. */
export function loanTotals(loans: Loan[], payments: LoanPayment[], currency: Currency, rates: Rates, today: string): LoanTotals {
  let owedToMe = 0, iOwe = 0;
  const owing = new Set<string>(), owed = new Set<string>();
  let nextDebt: LoanTotals["nextDebt"] = null;
  for (const loan of loans) {
    const state = loanState(loan, payments, today);
    if (state.settled) continue;
    const value = convert(state.left, loan.currency, currency, rates);
    if (loan.direction === "lent") { owedToMe += value; owing.add(loan.person.toLowerCase()); }
    else {
      iOwe += value; owed.add(loan.person.toLowerCase());
      if (loan.due_on && (!nextDebt || loan.due_on < nextDebt.due_on)) nextDebt = { person: loan.person, due_on: loan.due_on, days: daysBetween(today, loan.due_on) };
    }
  }
  return { owedToMe: round2(owedToMe), iOwe: round2(iOwe), owing: owing.size, owed: owed.size, nextDebt };
}

/** Open loans first (late ones on top, then by date), settled ones last. */
export function sortLoans(loans: Loan[], payments: LoanPayment[], today: string): Loan[] {
  const rank = (loan: Loan) => { const state = loanState(loan, payments, today); return state.settled ? 2 : state.late ? 0 : 1; };
  return [...loans].sort((a, b) => rank(a) - rank(b) || (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999") || b.started_on.localeCompare(a.started_on) || a.id.localeCompare(b.id));
}

/** Loans due today and still open, for the reminder. */
export function loansDueToday(loans: Loan[], payments: LoanPayment[], today: string): Loan[] {
  return loans.filter((loan) => loan.due_on === today && !loanState(loan, payments, today).settled);
}

/** The movement a loan (or a repayment) makes on an account: money out or in, never spending. */
export function loanMovementKind(direction: LoanDirection, repayment: boolean): MovementKind {
  // Lending takes money out; being paid back brings it in. Borrowing is the other way round.
  return (direction === "lent") !== repayment ? "expense" : "income";
}

export type LoanInput = { person: string; direction: LoanDirection; amount: number; currency: Currency; note: string | null; start: string; due: string | null; accountId: string | null };
export function validateLoanInput(input: Record<string, unknown>, latest: string): LoanInput | null {
  const person = typeof input.person === "string" ? input.person.trim().replace(/\s+/g, " ") : "";
  if (!person || person.length > 40) return null;
  if (!(LOAN_DIRECTIONS as readonly unknown[]).includes(input.direction)) return null;
  const amount = parseAmount(input.amount);
  if (amount === null || !isCurrency(input.currency)) return null;
  if (!isIsoDate(input.start) || input.start > latest || input.start < "2000-01-01") return null;
  const due = input.due === null || input.due === undefined || input.due === "" ? null : input.due;
  if (due !== null && (!isIsoDate(due) || due < input.start)) return null;
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 120) || null : null;
  const accountId = isId(input.accountId) ? input.accountId : null;
  return { person, direction: input.direction as LoanDirection, amount, currency: input.currency, note, start: input.start, due, accountId };
}

export type PaymentInput = { loanId: string; amount: number; date: string; accountId: string | null };
export function validatePaymentInput(input: Record<string, unknown>, latest: string): PaymentInput | null {
  if (!isId(input.loanId)) return null;
  const amount = parseAmount(input.amount);
  if (amount === null) return null;
  if (!isIsoDate(input.date) || input.date > latest || input.date < "2000-01-01") return null;
  return { loanId: input.loanId, amount, date: input.date, accountId: isId(input.accountId) ? input.accountId : null };
}

/** A soft colour for a person's initial, always the same for the same name. */
export function personHue(name: string): number {
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  return hash;
}

/* ---------- Search and export ---------- */

/** Lower case without accents: "Épargne" and "epargne" match. */
export const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const SEARCH_PERIODS = ["all", "month", "3m", "6m", "year"] as const;
export type SearchPeriod = (typeof SEARCH_PERIODS)[number];
export type SearchFilter = { query: string; category: string | null; kind: MovementKind | null; period: SearchPeriod; accountId: string | null };
export const EMPTY_FILTER: SearchFilter = { query: "", category: null, kind: null, period: "all", accountId: null };

/** The first day a period covers on `today` (null: since always). */
export function periodStart(period: SearchPeriod, today: string): string | null {
  const month = today.slice(0, 7);
  if (period === "month") return `${month}-01`;
  if (period === "3m") return `${shiftMonth(month, -2)}-01`;
  if (period === "6m") return `${shiftMonth(month, -5)}-01`;
  if (period === "year") return `${today.slice(0, 4)}-01-01`;
  return null;
}

/**
 * Movements matching a search: the words are looked for in the note, the category's name, the
 * account's name and the amount ("1800", "1 800", "1800,5"). Newest first.
 */
export function searchMovements(movements: Movement[], accounts: Account[], filter: SearchFilter, today: string, categoryName: (category: string) => string): Movement[] {
  const names = new Map(accounts.map((account) => [account.id, fold(account.name)]));
  const words = fold(filter.query).trim().split(/\s+/).filter(Boolean);
  const start = periodStart(filter.period, today);
  return movements.filter((movement) => {
    if (start && movement.occurred_on < start) return false;
    if (filter.kind && movement.kind !== filter.kind) return false;
    if (filter.category && (movement.kind === "transfer" || (movement.category ?? "other") !== filter.category)) return false;
    if (filter.accountId && movement.account_id !== filter.accountId && movement.to_account_id !== filter.accountId) return false;
    if (!words.length) return true;
    const amount = movement.amount.toFixed(2);
    const haystack = [
      fold(movement.note ?? ""), movement.kind === "transfer" ? "" : fold(categoryName(movement.category ?? "other")),
      names.get(movement.account_id) ?? "", movement.to_account_id ? names.get(movement.to_account_id) ?? "" : "",
      amount, amount.replace(".", ","), amount.replace(/\.00$/, ""),
    ].join(" ");
    return words.every((word) => haystack.includes(word.replace(/\s/g, "")));
  }).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
}

/** A text cut where the search words appear, so they can be highlighted. */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const words = fold(query).trim().split(/\s+/).filter((word) => word.length > 0);
  if (!words.length || !text) return [{ text, hit: false }];
  const folded = fold(text);
  // Folding keeps one character per character for the Latin letters used here.
  if (folded.length !== text.length) return [{ text, hit: false }];
  const marks = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    let from = 0;
    for (let at = folded.indexOf(word, from); at !== -1; at = folded.indexOf(word, from)) { marks.fill(true, at, at + word.length); from = at + word.length; }
  }
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.hit === marks[i]) last.text += text[i]; else parts.push({ text: text[i], hit: marks[i] });
  }
  return parts;
}

export type SearchTotals = { count: number; spent: number; received: number; months: number; perMonth: number };
/** What the found movements add up to, in the main currency (loans and transfers apart). */
export function searchTotals(results: Movement[], accounts: Account[], currency: Currency, rates: Rates): SearchTotals {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  let spent = 0, received = 0;
  const months = new Set<string>();
  for (const movement of results) {
    months.add(movement.occurred_on.slice(0, 7));
    if (isLoanMovement(movement)) continue;
    const from = byId.get(movement.account_id)?.currency ?? currency;
    if (movement.kind === "expense") spent += convert(movement.amount, from, currency, rates);
    else if (movement.kind === "income") received += convert(movement.amount, from, currency, rates);
    else if (movement.fee > 0) spent += convert(movement.fee, from, currency, rates);
  }
  return { count: results.length, spent: round2(spent), received: round2(received), months: months.size, perMonth: months.size ? round2(spent / months.size) : 0 };
}

/** Saved searches, kept on the phone only. */
export function parseSavedFilters(raw: unknown): (SearchFilter & { name: string })[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 12).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const value = item as Record<string, unknown>;
    const name = typeof value.name === "string" ? value.name.slice(0, 40) : "";
    if (!name) return [];
    return [{
      name, query: typeof value.query === "string" ? value.query.slice(0, 60) : "",
      category: typeof value.category === "string" && value.category.length <= 30 ? value.category : null,
      kind: value.kind === "expense" || value.kind === "income" || value.kind === "transfer" ? value.kind : null,
      period: (SEARCH_PERIODS as readonly unknown[]).includes(value.period) ? value.period as SearchPeriod : "all",
      accountId: isId(value.accountId) ? value.accountId : null,
    }];
  });
}

/** One CSV cell: quoted when it has to be, and never read as a formula by a spreadsheet. */
export function csvCell(value: string | number, separator = ";"): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text) && typeof value === "string") text = `'${text}`;
  return /["\n\r]/.test(text) || text.includes(separator) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The movements as a CSV file that opens in a spreadsheet: one line each, the signed amount in
 * the account's currency. French and Arabic use the decimal comma (and ";" between cells).
 */
export function movementsCsv(movements: Movement[], accounts: Account[], labels: { headers: string[]; kind: (kind: MovementKind) => string; category: (category: string) => string }, decimalComma: boolean): string {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const separator = decimalComma ? ";" : ",";
  const money = (value: number) => { const text = value.toFixed(2); return decimalComma ? text.replace(".", ",") : text; };
  const lines = [labels.headers.map((header) => csvCell(header, separator)).join(separator)];
  for (const movement of movements) {
    const account = byId.get(movement.account_id);
    const signed = movement.kind === "income" ? movement.amount : -(movement.amount + (movement.kind === "transfer" ? movement.fee : 0));
    lines.push([
      movement.occurred_on, labels.kind(movement.kind), movement.kind === "transfer" ? "" : labels.category(movement.category ?? "other"),
      movement.note ?? "", account?.name ?? "", movement.kind === "transfer" ? byId.get(movement.to_account_id ?? "")?.name ?? "" : "",
    ].map((cell) => csvCell(cell, separator)).concat(money(signed), account?.currency ?? "").join(separator));
  }
  // The byte-order mark lets spreadsheets read the accents right.
  return `﻿${lines.join("\r\n")}\r\n`;
}

/* ---------- Links with the other modules ---------- */

/** Spending per day (expenses and transfer fees, loans apart), in the main currency, from `since`. */
export function dailySpending(movements: Movement[], accounts: Account[], since: string, until: string, currency: Currency, rates: Rates, categories?: readonly string[]): Map<string, number> {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const days = new Map<string, number>();
  for (const movement of movements) {
    if (movement.occurred_on < since || movement.occurred_on > until || isLoanMovement(movement)) continue;
    const value = movement.kind === "expense" ? movement.amount : movement.kind === "transfer" ? movement.fee : 0;
    if (!value) continue;
    const category = movement.kind === "expense" ? movement.category ?? "other" : "other";
    if (categories && !categories.includes(category)) continue;
    days.set(movement.occurred_on, (days.get(movement.occurred_on) ?? 0) + convert(value, byId.get(movement.account_id)?.currency ?? currency, currency, rates));
  }
  return days;
}

export const MOOD_BUCKETS = ["great", "good", "meh", "low"] as const;
export type MoodBucket = (typeof MOOD_BUCKETS)[number];
const bucketOf = (score: number): MoodBucket => (score >= 5 ? "great" : score === 4 ? "good" : score === 3 ? "meh" : "low");
/** Days needed in a group before its average means something. */
export const MIN_DAYS = 3;

export type MoodLink = { buckets: { bucket: MoodBucket; days: number; average: number }[]; ratio: number | null; topLow: string | null };

/** Average spending on the days of each mood; how many times more on the low days than on the good ones. */
export function moodSpending(moods: { date: string; score: number }[], movements: Movement[], accounts: Account[], since: string, until: string, currency: Currency, rates: Rates): MoodLink | null {
  const spend = dailySpending(movements, accounts, since, until, currency, rates);
  const groups = new Map<MoodBucket, number[]>();
  const lowDays = new Set<string>();
  for (const mood of moods) {
    if (mood.date < since || mood.date > until) continue;
    const bucket = bucketOf(mood.score);
    groups.set(bucket, [...(groups.get(bucket) ?? []), spend.get(mood.date) ?? 0]);
    if (bucket === "low") lowDays.add(mood.date);
  }
  const buckets = MOOD_BUCKETS.flatMap((bucket) => {
    const values = groups.get(bucket) ?? [];
    return values.length >= MIN_DAYS ? [{ bucket, days: values.length, average: round2(values.reduce((sum, value) => sum + value, 0) / values.length) }] : [];
  });
  if (buckets.length < 2) return null;
  const low = buckets.find((item) => item.bucket === "low") ?? buckets.find((item) => item.bucket === "meh");
  const good = buckets.filter((item) => item.bucket === "great" || item.bucket === "good");
  const goodDays = good.reduce((sum, item) => sum + item.days, 0);
  const goodAverage = goodDays ? good.reduce((sum, item) => sum + item.average * item.days, 0) / goodDays : 0;
  const ratio = low && goodAverage > 0 ? Math.round((low.average / goodAverage) * 10) / 10 : null;
  // The category that weighs most on the low days.
  const byCategory = new Map<string, number>();
  for (const movement of movements) if (lowDays.has(movement.occurred_on) && movement.kind === "expense" && !isLoanMovement(movement)) byCategory.set(movement.category ?? "other", (byCategory.get(movement.category ?? "other") ?? 0) + movement.amount);
  const topLow = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { buckets, ratio, topLow };
}

/** Monday of the week of `iso`. */
export const weekOf = (iso: string) => { const day = new Date(`${iso}T12:00:00Z`).getUTCDay(); return addDays(iso, -((day + 6) % 7)); };

/** Spending that goes out with friends: restaurants, outings, leisure. */
export const OUTING_CATEGORIES = ["restaurant", "entertainment", "leisure"] as const;

export type SplitLink = { withDays: number; withoutDays: number; withAverage: number; withoutAverage: number; change: number };
const split = (withValues: number[], withoutValues: number[], min: number): SplitLink | null => {
  if (withValues.length < min || withoutValues.length < min) return null;
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const withAverage = average(withValues), withoutAverage = average(withoutValues);
  return { withDays: withValues.length, withoutDays: withoutValues.length, withAverage: round2(withAverage), withoutAverage: round2(withoutAverage), change: withoutAverage > 0 ? Math.round(((withAverage - withoutAverage) / withoutAverage) * 100) : 0 };
};

/** Outings spending in the weeks with 3 sessions or more, against the other weeks (full weeks only). */
export function sportSpending(sessionDates: string[], movements: Movement[], accounts: Account[], since: string, until: string, currency: Currency, rates: Rates): SplitLink | null {
  const spend = dailySpending(movements, accounts, since, until, currency, rates, OUTING_CATEGORIES);
  const firstWeek = weekOf(since) < since ? addDays(weekOf(since), 7) : weekOf(since);
  const sessions = new Map<string, number>();
  for (const date of new Set(sessionDates)) if (date >= since && date <= until) sessions.set(weekOf(date), (sessions.get(weekOf(date)) ?? 0) + 1);
  const active: number[] = [], quiet: number[] = [];
  for (let week = firstWeek; addDays(week, 6) <= until; week = addDays(week, 7)) {
    let total = 0;
    for (let i = 0; i < 7; i++) total += spend.get(addDays(week, i)) ?? 0;
    ((sessions.get(week) ?? 0) >= 3 ? active : quiet).push(total);
  }
  return split(active, quiet, 2);
}

/** Restaurant spending on the days meals were noted (cooked or eaten at home), against the others. */
export function mealSpending(mealDates: string[], movements: Movement[], accounts: Account[], since: string, until: string, currency: Currency, rates: Rates): SplitLink | null {
  const spend = dailySpending(movements, accounts, since, until, currency, rates, ["restaurant"]);
  const noted = new Set(mealDates);
  const withValues: number[] = [], withoutValues: number[] = [];
  for (let day = since; day <= until; day = addDays(day, 1)) (noted.has(day) ? withValues : withoutValues).push(spend.get(day) ?? 0);
  // Without any meal noted, there is nothing to compare.
  if (!noted.size) return null;
  return split(withValues, withoutValues, 5);
}

/** Spending on the days with at least one habit done, against the days with none. */
export function habitSpending(habitDates: string[], movements: Movement[], accounts: Account[], since: string, until: string, currency: Currency, rates: Rates): SplitLink | null {
  const spend = dailySpending(movements, accounts, since, until, currency, rates);
  const done = new Set(habitDates);
  if (!done.size) return null;
  const withValues: number[] = [], withoutValues: number[] = [];
  for (let day = since; day <= until; day = addDays(day, 1)) (done.has(day) ? withValues : withoutValues).push(spend.get(day) ?? 0);
  return split(withValues, withoutValues, 5);
}

/* ---------- Monthly recap ---------- */

export type RecapCategory = { category: string; amount: number; previous: number; change: number | null };
export type MonthRecap = {
  month: string; income: number; expense: number; kept: number; saved: number;
  /** Saved (or kept) as a share of the month's income (null without income). */
  rate: number | null; previousSaved: number; savedChange: number;
  /** Where this month stands among the last 12 months with activity (1: the best). */
  rank: number | null; months: number;
  top: RecapCategory[]; calmest: { weekday: number; average: number } | null;
  biggest: { note: string | null; category: string; amount: number } | null;
  hasData: boolean;
};

function flows(movements: Movement[], accounts: Account[], month: string, currency: Currency, rates: Rates) {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  let income = 0, expense = 0;
  const categories = new Map<string, number>();
  for (const movement of movements) {
    if (!movement.occurred_on.startsWith(month) || isLoanMovement(movement)) continue;
    const from = byId.get(movement.account_id)?.currency ?? currency;
    if (movement.kind === "income") income += convert(movement.amount, from, currency, rates);
    const value = movement.kind === "expense" ? movement.amount : movement.kind === "transfer" ? movement.fee : 0;
    if (!value) continue;
    const amount = convert(value, from, currency, rates);
    expense += amount;
    const category = movement.kind === "expense" ? movement.category ?? "other" : "other";
    categories.set(category, (categories.get(category) ?? 0) + amount);
  }
  return { income: round2(income), expense: round2(expense), categories };
}

/** "Saved" for the recap: what went to savings, else what was left of the income. */
const savedOf = (movements: Movement[], accounts: Account[], month: string, currency: Currency, rates: Rates) => {
  const toSavings = savedInMonth(movements, accounts, month, currency, rates);
  if (toSavings > 0) return toSavings;
  const { income, expense } = flows(movements, accounts, month, currency, rates);
  return round2(Math.max(0, income - expense));
};

/** The month told in a few lines: what was put aside, where the money went, the calmest day. */
export function monthRecap(movements: Movement[], accounts: Account[], month: string, currency: Currency, rates: Rates): MonthRecap {
  const now = flows(movements, accounts, month, currency, rates);
  const before = flows(movements, accounts, shiftMonth(month, -1), currency, rates);
  const saved = savedOf(movements, accounts, month, currency, rates);
  const previousSaved = savedOf(movements, accounts, shiftMonth(month, -1), currency, rates);
  const active = new Set(movements.map((movement) => movement.occurred_on.slice(0, 7)));
  const window = Array.from({ length: 12 }, (_, i) => shiftMonth(month, -i)).filter((item) => active.has(item));
  const ranked = window.map((item) => ({ item, value: savedOf(movements, accounts, item, currency, rates) })).sort((a, b) => b.value - a.value);
  const rankIndex = ranked.findIndex((entry) => entry.item === month);
  const top = [...now.categories.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([category, amount]) => {
    const previous = round2(before.categories.get(category) ?? 0);
    return { category, amount: round2(amount), previous, change: previous > 0 ? Math.round(((amount - previous) / previous) * 100) : null };
  });
  // The weekday with the lowest average spending (each weekday counted as often as it occurs).
  const perWeekday = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));
  const daily = dailySpending(movements, accounts, `${month}-01`, `${month}-${String(daysInMonth(month)).padStart(2, "0")}`, currency, rates);
  for (let day = 1; day <= daysInMonth(month); day++) {
    const iso = `${month}-${String(day).padStart(2, "0")}`;
    const weekday = new Date(`${iso}T12:00:00Z`).getUTCDay();
    perWeekday[weekday].total += daily.get(iso) ?? 0;
    perWeekday[weekday].count += 1;
  }
  const calm = perWeekday.map((item, weekday) => ({ weekday, average: item.count ? round2(item.total / item.count) : 0 })).sort((a, b) => a.average - b.average)[0];
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const biggest = movements.filter((movement) => movement.kind === "expense" && movement.occurred_on.startsWith(month) && !isLoanMovement(movement))
    .map((movement) => ({ note: movement.note, category: movement.category ?? "other", amount: convert(movement.amount, byId.get(movement.account_id)?.currency ?? currency, currency, rates) }))
    .sort((a, b) => b.amount - a.amount)[0] ?? null;
  const hasData = now.income > 0 || now.expense > 0;
  return {
    month, income: now.income, expense: now.expense, kept: round2(now.income - now.expense), saved,
    rate: now.income > 0 ? Math.round((saved / now.income) * 100) : null, previousSaved, savedChange: round2(saved - previousSaved),
    rank: rankIndex >= 0 && window.length >= 2 ? rankIndex + 1 : null, months: window.length,
    top, calmest: hasData ? calm : null, biggest, hasData,
  };
}

/** The recap as words only, to share without any amount. */
export function recapShareText(recap: MonthRecap, words: { title: string; rate: (rate: number) => string; top: (names: string) => string; footer: string }, categoryName: (category: string) => string): string {
  const lines = [words.title];
  if (recap.rate !== null) lines.push(words.rate(recap.rate));
  if (recap.top.length) lines.push(words.top(recap.top.map((item) => categoryName(item.category)).join(", ")));
  lines.push(words.footer);
  return lines.join("\n");
}
