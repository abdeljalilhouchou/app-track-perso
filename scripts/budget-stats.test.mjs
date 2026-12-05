import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const stats = load("src/lib/budget-stats.ts");
const budget = load("src/lib/budget.ts");

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";
const S = "aaaaaaaa-0000-4000-8000-000000000003";
const account = (id, kind = "current", currency = "MAD", opening = 0, created = "2026-01-01T00:00:00Z") => ({ id, name: id.slice(-1), kind, currency, opening_balance: opening, last4: null, style: "indigo", position: 0, archived: false, created_at: created });
let n = 0;
const move = (kind, account_id, amount, occurred_on, extra = {}) => ({ id: `m${++n}`, kind, account_id, to_account_id: null, amount, to_amount: null, fee: 0, category: null, note: null, occurred_on, created_at: `${occurred_on}T10:00:00Z`, ...extra });
const rates = { MAD: 1, EUR: 10, USD: 9 };
const accounts = [account(A, "current", "MAD", 1000), account(B, "current", "EUR", 100), account(S, "savings", "MAD", 0)];
const scope = { accounts, currency: "MAD", rates };

const movements = [
  move("income", A, 10000, "2026-11-01", { category: "salary" }),
  move("expense", A, 300, "2026-11-03", { category: "groceries" }),
  move("expense", A, 200, "2026-11-10", { category: "entertainment" }),
  move("income", A, 10000, "2026-12-01", { category: "salary" }),
  move("expense", A, 400, "2026-12-02", { category: "groceries" }),
  move("expense", B, 50, "2026-12-02", { category: "family" }), // 500 MAD
  move("expense", A, 120, "2026-12-05", { category: "entertainment" }),
  move("transfer", A, 2000, "2026-12-03", { to_account_id: S, to_amount: 2000, fee: 10 }),
  move("expense", A, 900, "2026-12-20", { category: "education" }),
];

test("monthStats: spending by category, savings, daily average, previous month", () => {
  const month = stats.monthStats(movements, "2026-12", "2026-12-10", scope);
  // 400 + 500 + 120 + 10 (transfer fee); the education expense is later in the month but still counts.
  assert.equal(month.spent, 1930);
  assert.equal(month.received, 10000);
  assert.equal(month.saved, 2000);
  assert.equal(month.days, 10);
  assert.equal(month.perDay, 193);
  assert.deepEqual(month.categories.map((item) => item.category), ["education", "family", "groceries", "entertainment", "other"]);
  assert.deepEqual(month.previous, { spent: 500, received: 10000 });
  // A past month counts all its days.
  assert.equal(stats.monthStats(movements, "2026-11", "2026-12-10", scope).days, 30);
});

test("percentChange: rounded, null without a base", () => {
  assert.equal(stats.percentChange(1930, 500), 286);
  assert.equal(stats.percentChange(450, 500), -10);
  assert.equal(stats.percentChange(10, 0), null);
});

test("evolution: income, spending, kept and the total of the accounts at each month's end", () => {
  const points = stats.evolution(movements, stats.lastMonths("2026-12", 3), scope);
  assert.deepEqual(points.map((point) => point.month), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(points.map((point) => point.kept), [0, 9500, 8070]);
  // Opening balances: 1000 MAD + 100 € (1000 MAD) = 2000.
  assert.equal(points[0].total, 2000);
  assert.equal(points[1].total, 11500);
  assert.equal(points[2].total, 19570);
  const summary = stats.evolutionSummary(points);
  assert.equal(summary.months, 2);
  assert.equal(summary.best.month, "2026-11");
  assert.equal(summary.tightest.month, "2026-12");
  assert.equal(summary.keptShare, 88);
});

test("evolution: an account opened later is not counted before it existed", () => {
  const late = [account(A, "current", "MAD", 1000, "2026-01-01T00:00:00Z"), account(B, "current", "MAD", 5000, "2026-12-15T00:00:00Z")];
  const points = stats.evolution([], ["2026-11", "2026-12"], { accounts: late, currency: "MAD", rates });
  assert.deepEqual(points.map((point) => point.total), [1000, 6000]);
});

test("categoryDeltas: same days of both months, biggest change first, new categories without a percentage", () => {
  const deltas = stats.categoryDeltas(movements, "2026-12", "2026-12-10", scope);
  const by = Object.fromEntries(deltas.map((item) => [item.category, item]));
  assert.equal(deltas[0].category, "family");
  assert.equal(by.family.percent, null);
  assert.equal(by.groceries.change, 100);
  assert.equal(by.groceries.percent, 33);
  // 10 Nov is within "1st → 10th", the 20 Dec education expense is not.
  assert.equal(by.entertainment.before, 200);
  assert.equal(by.education, undefined);
});

test("dailySpending and heatLevel", () => {
  const days = stats.dailySpending(movements, "2026-12", scope);
  assert.equal(days.length, 31);
  assert.equal(days[1], 900);
  assert.equal(days[2], 10);
  assert.equal(stats.heatLevel(0, 900), 0);
  assert.equal(stats.heatLevel(10, 900), 1);
  assert.equal(stats.heatLevel(300, 900), 2);
  assert.equal(stats.heatLevel(600, 900), 3);
  assert.equal(stats.heatLevel(900, 900), 4);
});

test("biggestExpenses: expenses only, largest first", () => {
  const big = stats.biggestExpenses(movements, "2026-12", scope);
  assert.deepEqual(big.map((item) => item.amount), [900, 500, 400]);
});

test("moveItem and applyOrder: the order chosen on screen, new accounts kept after", () => {
  assert.deepEqual(budget.moveItem(["a", "b", "c", "d"], 0, 3), ["b", "c", "d", "a"]);
  assert.deepEqual(budget.moveItem(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(budget.moveItem(["a", "b"], 5, 0), ["a", "b"]);
  const list = [account(A), account(B), account(S)];
  assert.deepEqual(budget.applyOrder(list, [S, A]).map((item) => item.id), [S, A, B]);
  assert.equal(budget.applyOrder(list, null), list);
});

test("the four new spending categories exist", () => {
  for (const category of ["entertainment", "family", "purchases", "education"]) assert.ok(budget.EXPENSE_CATEGORIES.includes(category));
  const value = budget.validateMovementInput({ kind: "expense", accountId: A, amount: "640", category: "family", date: "2026-12-05" }, "2026-12-31");
  assert.equal(value.category, "family");
});
