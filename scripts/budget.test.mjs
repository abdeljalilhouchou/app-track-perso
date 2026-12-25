import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const budget = sourceLoader()("src/lib/budget.ts");

test("every field of an account is asked from the database", () => {
  const asked = budget.ACCOUNT_COLUMNS.split(", ").sort();
  assert.deepEqual(asked, Object.keys(budget.toAccount({ id: "a" })).sort());
  assert.equal(budget.toAccount({ id: "a", network: "visa" }).network, "visa");
});

const account = (id, currency, opening = 0, extra = {}) => ({ id, name: id, kind: "current", currency, opening_balance: opening, last4: null, style: "indigo", position: 0, archived: false, created_at: "2026-12-01T00:00:00Z", ...extra });
const move = (id, kind, account_id, amount, extra = {}) => ({ id, kind, account_id, to_account_id: null, amount, to_amount: null, fee: 0, category: null, note: null, occurred_on: "2026-12-03", created_at: `2026-12-03T10:00:0${id.length % 10}Z`, ...extra });

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";
const C = "aaaaaaaa-0000-4000-8000-000000000003";

test("balances: income, spending, a transfer between currencies with a fee, in cents", () => {
  const accounts = [account(A, "MAD", 1000), account(B, "EUR", 340), account(C, "MAD", 0.1)];
  const movements = [
    move("m1", "income", A, 12500),
    move("m2", "expense", A, 180.35),
    move("m3", "transfer", B, 200, { to_account_id: A, to_amount: 2160, fee: 1.5 }),
    move("m4", "income", C, 0.2),
  ];
  const result = budget.balances(accounts, movements);
  assert.equal(result[A], 1000 + 12500 - 180.35 + 2160);
  assert.equal(result[B], 340 - 200 - 1.5);
  assert.equal(result[C], 0.3);
  assert.equal(budget.effectOn(movements[2], B), -201.5);
  assert.equal(budget.effectOn(movements[2], A), 2160);
  assert.equal(budget.effectOn(movements[2], C), 0);
});

test("totals and conversion go through the dirham", () => {
  const rates = { MAD: 1, EUR: 10.8, USD: 9.9 };
  assert.equal(budget.convert(100, "EUR", "MAD", rates), 1080);
  assert.equal(budget.convert(1080, "MAD", "EUR", rates), 100);
  assert.equal(budget.convert(10, "EUR", "USD", rates), 10.91);
  assert.equal(budget.rateBetween("EUR", "MAD", rates), 10.8);
  const accounts = [account(A, "MAD"), account(B, "EUR")];
  assert.equal(budget.totalIn(accounts, { [A]: 18400, [B]: 340 }, "MAD", rates), 18400 + 3672);
});

test("month flows ignore transfers but count their fees", () => {
  const rates = { MAD: 1, EUR: 10, USD: 10 };
  const accounts = [account(A, "MAD"), account(B, "EUR")];
  const movements = [
    move("m1", "income", A, 12500),
    move("m2", "expense", B, 4),
    move("m3", "transfer", A, 2000, { to_account_id: B, to_amount: 200, fee: 10 }),
    move("m4", "expense", A, 999, { occurred_on: "2026-11-30" }),
  ];
  assert.deepEqual(budget.monthFlows(movements, accounts, "2026-12", "MAD", rates), { income: 12500, expense: 50 });
  assert.deepEqual(budget.monthFlows(movements, accounts, "2026-12", "MAD", rates, B), { income: 0, expense: 40 });
});

test("amounts typed the way people type them", () => {
  assert.equal(budget.parseAmount("1 500,50"), 1500.5);
  assert.equal(budget.parseAmount("1500.5"), 1500.5);
  assert.equal(budget.parseAmount("12 500"), 12500);
  assert.equal(budget.parseAmount("0"), null);
  assert.equal(budget.parseAmount("-5"), null);
  assert.equal(budget.parseAmount("1,234"), null);
  assert.equal(budget.parseAmount("abc"), null);
  assert.equal(budget.parseAmount("2000000000"), null);
  assert.equal(budget.parseBalance(""), 0);
  assert.equal(budget.parseBalance("−250,5"), -250.5);
  assert.equal(budget.parseBalance("0,00"), 0);
});

test("a movement is checked before it is saved", () => {
  const ok = budget.validateMovementInput({ kind: "expense", accountId: A, amount: "180", category: "restaurant", note: "  Dîner  ", date: "2026-12-03" }, "2026-12-04");
  assert.deepEqual(ok, { kind: "expense", accountId: A, toAccountId: null, amount: 180, toAmount: null, fee: 0, category: "restaurant", note: "Dîner", date: "2026-12-03" });
  assert.equal(budget.validateMovementInput({ kind: "expense", accountId: A, amount: "180", category: "salary", date: "2026-12-03" }, "2026-12-04").category, "other");
  assert.equal(budget.validateMovementInput({ kind: "expense", accountId: A, amount: "180", date: "2026-12-09" }, "2026-12-04"), null, "future date");
  assert.equal(budget.validateMovementInput({ kind: "transfer", accountId: A, toAccountId: A, amount: "10", date: "2026-12-03" }, "2026-12-04"), null, "to itself");
  const transfer = budget.validateMovementInput({ kind: "transfer", accountId: B, toAccountId: A, amount: "200", toAmount: "2 160", fee: "1,5", date: "2026-12-03" }, "2026-12-04");
  assert.deepEqual([transfer.amount, transfer.toAmount, transfer.fee, transfer.category], [200, 2160, 1.5, null]);
  assert.equal(budget.validateMovementInput({ kind: "refund", accountId: A, amount: "1", date: "2026-12-03" }, "2026-12-04"), null);
});

test("an account is checked before it is saved", () => {
  assert.deepEqual(budget.validateAccountInput({ name: "  Compte   courant ", kind: "current", currency: "MAD", opening: "18 400", last4: "4821" }),
    { name: "Compte courant", kind: "current", currency: "MAD", opening: 18400, last4: "4821", style: "indigo", network: null });
  assert.equal(budget.validateAccountInput({ name: "X", kind: "savings", currency: "EUR", opening: "" }).style, "emerald");
  assert.equal(budget.validateAccountInput({ name: "", kind: "current", currency: "MAD", opening: "0" }), null);
  assert.equal(budget.validateAccountInput({ name: "X", kind: "current", currency: "GBP", opening: "0" }), null);
  assert.equal(budget.validateAccountInput({ name: "X", kind: "current", currency: "MAD", opening: "0", last4: "48211" }), null);
  const gold = budget.validateAccountInput({ name: "X", kind: "current", currency: "MAD", opening: "0", style: "gold", network: "visa" });
  assert.deepEqual([gold.style, gold.network], ["gold", "visa"]);
  // Cash has no network; an unknown one is dropped.
  assert.equal(budget.validateAccountInput({ name: "X", kind: "cash", currency: "MAD", opening: "0", network: "mastercard" }).network, null);
  assert.equal(budget.validateAccountInput({ name: "X", kind: "current", currency: "MAD", opening: "0", network: "diners" }).network, null);
});

test("history by day and the 30-day balance line", () => {
  const movements = [
    move("m1", "expense", A, 100, { occurred_on: "2026-12-03" }),
    move("m2", "income", A, 500, { occurred_on: "2026-12-01" }),
    move("m3", "expense", A, 50, { occurred_on: "2026-12-03", created_at: "2026-12-03T20:00:00Z" }),
  ];
  const groups = budget.groupByDay(movements);
  assert.deepEqual(groups.map((group) => [group.date, group.items.map((item) => item.id)]), [["2026-12-03", ["m3", "m1"]], ["2026-12-01", ["m2"]]]);
  const series = budget.balanceSeries(A, 1350, movements, "2026-12-04", 5);
  assert.deepEqual(series, [1000, 1500, 1500, 1350, 1350]);
});

test("money is written the local way", () => {
  assert.equal(budget.formatMoney(18400, "MAD", "fr").replace(/\s/g, " "), "18 400,00 MAD");
  assert.equal(budget.formatMoney(-180, "MAD", "fr", { sign: true }).replace(/\s/g, " "), "−180,00 MAD");
  assert.equal(budget.formatMoney(12500, "MAD", "fr", { sign: true, symbol: false }).replace(/\s/g, " "), "+12 500,00");
  assert.equal(budget.formatMoney(12, "USD", "en"), "$12.00");
  assert.equal(budget.formatMoney(340, "EUR", "en"), "340.00 €");
});

test("settings read from the database fall back safely", () => {
  assert.deepEqual(budget.sanitizeSettings(null), { enabled: false, currency: "MAD", rates: { MAD: 1, EUR: 10.8, USD: 9.9 } });
  assert.deepEqual(budget.sanitizeSettings({ enabled: true, currency: "EUR", rates: { EUR: "11", USD: -1 } }), { enabled: true, currency: "EUR", rates: { MAD: 1, EUR: 11, USD: 9.9 } });
});
