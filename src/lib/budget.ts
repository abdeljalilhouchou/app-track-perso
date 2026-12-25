/**
 * Budget: the person's own accounts and the money that comes in, goes out or moves between
 * them. Pure helpers, so the pages, the sheets and the server actions agree and can be tested.
 * Amounts are kept in cents while computing, so 0.1 + 0.2 stays 0.30.
 */

export const CURRENCIES = ["MAD", "EUR", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const ACCOUNT_KINDS = ["current", "savings", "cash", "other"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export const CARD_STYLES = ["indigo", "emerald", "graphite", "sand", "rose", "ocean", "gold", "silver", "black", "rosegold", "amethyst", "aurora"] as const;
/** The logo printed on the card; null draws none (cash, or not a card). */
export const CARD_NETWORKS = ["visa", "mastercard", "amex", "cmi"] as const;
export type CardNetwork = (typeof CARD_NETWORKS)[number];
export const isCardNetwork = (value: unknown): value is CardNetwork => typeof value === "string" && (CARD_NETWORKS as readonly string[]).includes(value);
export type CardStyle = (typeof CARD_STYLES)[number];

/** The card a new account gets, before the person picks another colour. */
export const DEFAULT_STYLE: Record<AccountKind, CardStyle> = { current: "indigo", savings: "emerald", cash: "sand", other: "graphite" };

export const EXPENSE_CATEGORIES = ["groceries", "restaurant", "transport", "housing", "bills", "health", "family", "education", "entertainment", "leisure", "purchases", "shopping", "sport", "other"] as const;
export const INCOME_CATEGORIES = ["salary", "bonus", "sale", "gift", "refund", "other"] as const;

export const MOVEMENT_KINDS = ["expense", "income", "transfer"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/** Dirhams for one unit of each currency. */
export type Rates = Record<Currency, number>;
export const DEFAULT_RATES: Rates = { MAD: 1, EUR: 10.8, USD: 9.9 };

export type Account = {
  id: string; name: string; kind: AccountKind; currency: Currency; opening_balance: number;
  last4: string | null; style: CardStyle; network: CardNetwork | null; position: number; archived: boolean; created_at: string;
};

export type Movement = {
  id: string; kind: MovementKind; account_id: string; to_account_id: string | null;
  amount: number; to_amount: number | null; fee: number; category: string | null; note: string | null;
  occurred_on: string; created_at: string;
  /** The income template it came from (migration 0028); null otherwise. */
  template_id?: string | null;
  /** The loan it belongs to (migration 0031): money lent, borrowed or paid back. */
  loan_id?: string | null;
};

/** The category of money lent, borrowed or paid back: not spending, not income. */
export const LOAN_CATEGORY = "loan";
/** Loans and their repayments move money between the person and someone else: kept out of spending and income. */
export const isLoanMovement = (movement: Pick<Movement, "category" | "kind">) => movement.kind !== "transfer" && movement.category === LOAN_CATEGORY;

export type BudgetSettings = { enabled: boolean; currency: Currency; rates: Rates };

export const MAX_AMOUNT = 999_999_999;
export const MAX_NOTE = 120;
export const MAX_NAME = 40;

const cents = (value: number) => Math.round(value * 100);
const fromCents = (value: number) => value / 100;
const num = (value: unknown) => { const n = typeof value === "string" ? Number(value) : value; return typeof n === "number" && Number.isFinite(n) ? n : 0; };

export const isCurrency = (value: unknown): value is Currency => typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
export const isAccountKind = (value: unknown): value is AccountKind => typeof value === "string" && (ACCOUNT_KINDS as readonly string[]).includes(value);
export const isCardStyle = (value: unknown): value is CardStyle => typeof value === "string" && (CARD_STYLES as readonly string[]).includes(value);
export const isMovementKind = (value: unknown): value is MovementKind => typeof value === "string" && (MOVEMENT_KINDS as readonly string[]).includes(value);

export function categoriesFor(kind: MovementKind): readonly string[] {
  return kind === "expense" ? EXPENSE_CATEGORIES : kind === "income" ? INCOME_CATEGORIES : [];
}

/** Rates as stored (jsonb), checked: anything odd falls back to the default. */
export function sanitizeRates(value: unknown): Rates {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const pick = (key: "EUR" | "USD") => { const n = num(raw[key]); return n > 0 && n < 10_000 ? n : DEFAULT_RATES[key]; };
  return { MAD: 1, EUR: pick("EUR"), USD: pick("USD") };
}

export function sanitizeSettings(row: unknown): BudgetSettings {
  const value = row && typeof row === "object" ? row as Record<string, unknown> : {};
  return { enabled: value.enabled === true, currency: isCurrency(value.currency) ? value.currency : "MAD", rates: sanitizeRates(value.rates) };
}

/** The columns `toAccount` reads: a column left out comes back empty, and saving the form would then erase it. */
export const ACCOUNT_COLUMNS = "id, name, kind, currency, opening_balance, last4, style, network, position, archived, created_at";

/** Rows from the database (numeric columns may come back as strings). */
export function toAccount(row: Record<string, unknown>): Account {
  return {
    id: String(row.id), name: String(row.name ?? ""), kind: isAccountKind(row.kind) ? row.kind : "other",
    currency: isCurrency(row.currency) ? row.currency : "MAD", opening_balance: num(row.opening_balance),
    last4: typeof row.last4 === "string" && /^\d{4}$/.test(row.last4) ? row.last4 : null,
    style: isCardStyle(row.style) ? row.style : "indigo", network: isCardNetwork(row.network) ? row.network : null, position: num(row.position), archived: row.archived === true,
    created_at: String(row.created_at ?? ""),
  };
}

export function toMovement(row: Record<string, unknown>): Movement {
  return {
    id: String(row.id), kind: isMovementKind(row.kind) ? row.kind : "expense", account_id: String(row.account_id),
    to_account_id: typeof row.to_account_id === "string" ? row.to_account_id : null,
    amount: num(row.amount), to_amount: row.to_amount === null || row.to_amount === undefined ? null : num(row.to_amount), fee: num(row.fee),
    category: typeof row.category === "string" ? row.category : null, note: typeof row.note === "string" ? row.note : null,
    occurred_on: String(row.occurred_on ?? ""), created_at: String(row.created_at ?? ""),
    template_id: typeof row.template_id === "string" ? row.template_id : null,
    loan_id: typeof row.loan_id === "string" ? row.loan_id : null,
  };
}

/** What a movement changes on one account, in that account's currency (0 when it does not touch it). */
export function effectOn(movement: Movement, accountId: string): number {
  let total = 0;
  if (movement.account_id === accountId) {
    if (movement.kind === "income") total += cents(movement.amount);
    else total -= cents(movement.amount) + (movement.kind === "transfer" ? cents(movement.fee) : 0);
  }
  if (movement.kind === "transfer" && movement.to_account_id === accountId) total += cents(movement.to_amount ?? 0);
  return fromCents(total);
}

/** Every account's balance today: what was on it at the start, plus everything since. */
export function balances(accounts: Account[], movements: Movement[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const account of accounts) result[account.id] = cents(account.opening_balance);
  for (const movement of movements) {
    if (movement.account_id in result) {
      if (movement.kind === "income") result[movement.account_id] += cents(movement.amount);
      else result[movement.account_id] -= cents(movement.amount) + (movement.kind === "transfer" ? cents(movement.fee) : 0);
    }
    if (movement.kind === "transfer" && movement.to_account_id && movement.to_account_id in result) result[movement.to_account_id] += cents(movement.to_amount ?? 0);
  }
  for (const key of Object.keys(result)) result[key] = fromCents(result[key]);
  return result;
}

/** An amount from one currency to another, through the dirham, rounded to the cent. */
export function convert(amount: number, from: Currency, to: Currency, rates: Rates): number {
  if (from === to) return amount;
  return Math.round((amount * rates[from]) / rates[to] * 100) / 100;
}

/** How many units of `to` one unit of `from` buys. */
export function rateBetween(from: Currency, to: Currency, rates: Rates): number {
  return from === to ? 1 : Math.round((rates[from] / rates[to]) * 10_000) / 10_000;
}

/** The sum of all the accounts, shown in one currency. */
export function totalIn(accounts: Account[], balanceById: Record<string, number>, currency: Currency, rates: Rates): number {
  let total = 0;
  for (const account of accounts) total += cents(convert(balanceById[account.id] ?? 0, account.currency, currency, rates));
  return fromCents(total);
}

/** Money in and out over a month ("YYYY-MM"), in one currency. Transfers are not counted; their fees are spending. */
export function monthFlows(movements: Movement[], accounts: Account[], month: string, currency: Currency, rates: Rates, accountId?: string) {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  let income = 0, expense = 0;
  for (const movement of movements) {
    if (!movement.occurred_on.startsWith(month)) continue;
    if (accountId && movement.account_id !== accountId && movement.to_account_id !== accountId) continue;
    if (isLoanMovement(movement)) continue;
    const from = byId.get(movement.account_id)?.currency ?? currency;
    if (movement.kind === "income" && (!accountId || movement.account_id === accountId)) income += cents(convert(movement.amount, from, currency, rates));
    else if (movement.kind === "expense" && (!accountId || movement.account_id === accountId)) expense += cents(convert(movement.amount, from, currency, rates));
    else if (movement.kind === "transfer" && movement.fee > 0 && (!accountId || movement.account_id === accountId)) expense += cents(convert(movement.fee, from, currency, rates));
  }
  return { income: fromCents(income), expense: fromCents(expense) };
}

/** Newest first: by day, then by when it was typed. */
export function sortMovements(movements: Movement[]): Movement[] {
  return [...movements].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
}

export function movementsOf(movements: Movement[], accountId: string): Movement[] {
  return movements.filter((movement) => movement.account_id === accountId || movement.to_account_id === accountId);
}

/** Movements grouped by day, newest day first. */
export function groupByDay(movements: Movement[]): { date: string; items: Movement[] }[] {
  const groups: { date: string; items: Movement[] }[] = [];
  for (const movement of sortMovements(movements)) {
    const last = groups[groups.length - 1];
    if (last && last.date === movement.occurred_on) last.items.push(movement);
    else groups.push({ date: movement.occurred_on, items: [movement] });
  }
  return groups;
}

const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** The account's balance at the end of each of the last `days` days (oldest first), for a small chart. */
export function balanceSeries(accountId: string, current: number, movements: Movement[], today: string, days = 30): number[] {
  const own = movementsOf(movements, accountId);
  const series: number[] = [];
  let balance = cents(current);
  for (let offset = 0; offset < days; offset++) {
    const day = addDays(today, -offset);
    series.push(fromCents(balance));
    for (const movement of own) if (movement.occurred_on === day) balance -= cents(effectOn(movement, accountId));
  }
  return series.reverse();
}

/**
 * "1 500,50", "1500.5", "1 500" → 1500.5. Null when it is not a positive amount with at most
 * two decimals (or is too large).
 */
export function parseAmount(text: unknown): number | null {
  if (typeof text === "number") return Number.isFinite(text) && text > 0 && text <= MAX_AMOUNT && Math.abs(cents(text) - text * 100) < 1e-6 ? text : null;
  if (typeof text !== "string") return null;
  const clean = text.replace(/[\s  ']/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const value = Number(clean);
  return value > 0 && value <= MAX_AMOUNT ? value : null;
}

/** Like parseAmount, but 0 and negative balances are fine (a starting balance, an overdraft). */
export function parseBalance(text: unknown): number | null {
  if (typeof text === "number") return Number.isFinite(text) && Math.abs(text) <= MAX_AMOUNT ? Math.round(text * 100) / 100 : null;
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (trimmed === "" ) return 0;
  const negative = /^[-−]/.test(trimmed);
  const rest = trimmed.replace(/^[-−]/, "");
  if (/^0+([.,]0{0,2})?$/.test(rest.replace(/\s/g, ""))) return 0;
  const value = parseAmount(rest);
  return value === null ? null : negative ? -value : value;
}

const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export type AccountInput = { name: string; kind: AccountKind; currency: Currency; opening: number; last4: string | null; style: CardStyle; network: CardNetwork | null };

export function validateAccountInput(input: Record<string, unknown>): AccountInput | null {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > MAX_NAME) return null;
  if (!isAccountKind(input.kind) || !isCurrency(input.currency)) return null;
  const opening = parseBalance(input.opening);
  if (opening === null) return null;
  const last4 = input.last4 === null || input.last4 === undefined || input.last4 === "" ? null : String(input.last4);
  if (last4 !== null && !/^\d{4}$/.test(last4)) return null;
  const style = isCardStyle(input.style) ? input.style : DEFAULT_STYLE[input.kind];
  const network = input.kind !== "cash" && isCardNetwork(input.network) ? input.network : null;
  return { name, kind: input.kind, currency: input.currency, opening, last4, style, network };
}

export type MovementInput = {
  kind: MovementKind; accountId: string; toAccountId: string | null; amount: number; toAmount: number | null;
  fee: number; category: string | null; note: string | null; date: string;
};

/** A movement as typed in the sheet, checked; `latest` is the last allowed date (today, with a margin). */
export function validateMovementInput(input: Record<string, unknown>, latest: string): MovementInput | null {
  if (!isMovementKind(input.kind) || !isId(input.accountId)) return null;
  const amount = parseAmount(input.amount);
  if (amount === null) return null;
  if (!isIsoDate(input.date) || input.date > latest || input.date < "2000-01-01") return null;
  const note = typeof input.note === "string" ? input.note.trim().slice(0, MAX_NOTE) || null : null;
  if (input.kind === "transfer") {
    if (!isId(input.toAccountId) || input.toAccountId === input.accountId) return null;
    const toAmount = parseAmount(input.toAmount ?? amount);
    if (toAmount === null) return null;
    const fee = input.fee === undefined || input.fee === null || input.fee === "" || input.fee === 0 ? 0 : parseAmount(input.fee);
    if (fee === null) return null;
    return { kind: "transfer", accountId: input.accountId, toAccountId: input.toAccountId, amount, toAmount, fee, category: null, note, date: input.date };
  }
  // A loan's movement keeps its category when it is edited.
  const category = typeof input.category === "string" && (categoriesFor(input.kind).includes(input.category) || input.category === LOAN_CATEGORY) ? input.category : "other";
  return { kind: input.kind, accountId: input.accountId, toAccountId: null, amount, toAmount: null, fee: 0, category, note, date: input.date };
}

export const SYMBOL: Record<Currency, string> = { MAD: "MAD", EUR: "€", USD: "$" };

const localeOf = (language: string) => (language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR");

/** "18 400,00 MAD", "340,00 €", "$12.00" — with a sign when asked ("+12 500,00", "−180,00"). */
export function formatMoney(amount: number, currency: Currency, language = "fr", options: { sign?: boolean; symbol?: boolean; decimals?: boolean } = {}): string {
  const { sign = false, symbol = true, decimals = true } = options;
  const number = new Intl.NumberFormat(localeOf(language), { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0, numberingSystem: "latn" }).format(Math.abs(amount));
  const prefix = amount < 0 ? "−" : sign && amount > 0 ? "+" : "";
  if (!symbol) return `${prefix}${number}`;
  if (currency === "USD" && language === "en") return `${prefix}$${number}`;
  return `${prefix}${number} ${SYMBOL[currency]}`;
}

/** "YYYY-MM" of a "YYYY-MM-DD". */
export const monthOf = (iso: string) => iso.slice(0, 7);

/** The other accounts, ordered as in the wallet: by position, then by creation. */
/** `list` with the item at `from` moved to `to` (both clamped). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}

/** The accounts in a chosen order of ids (back of the pile first); accounts not in it keep their place after. */
export function applyOrder(accounts: Account[], order: readonly string[] | null): Account[] {
  if (!order) return accounts;
  const rank = new Map(order.map((id, index) => [id, index]));
  return accounts.map((account, index) => ({ account, index }))
    .sort((a, b) => (rank.get(a.account.id) ?? order.length + a.index) - (rank.get(b.account.id) ?? order.length + b.index))
    .map(({ account }) => account);
}

export function orderAccounts(accounts: Account[]): Account[] {
  return [...accounts].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}
