import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const plan = sourceLoader()("src/lib/budget-plan.ts");

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const E = "aaaaaaaa-0000-4000-8000-000000000002";
const S = "aaaaaaaa-0000-4000-8000-000000000003";
const rates = { MAD: 1, EUR: 10, USD: 10 };
const account = (id, currency, kind = "current") => ({ id, name: id, kind, currency, opening_balance: 0, last4: null, style: "indigo", position: 0, archived: false, created_at: "" });
const accounts = [account(A, "MAD"), account(E, "EUR"), account(S, "MAD", "savings")];
let serial = 0;
const move = (kind, account_id, amount, occurred_on, extra = {}) => ({ id: `m${serial++}`, kind, account_id, to_account_id: null, amount, to_amount: null, fee: 0, category: kind === "expense" ? "groceries" : null, note: null, occurred_on, created_at: "", template_id: null, ...extra });
const limit = (category, amount, extra = {}) => plan.toLimit({ id: category, category, amount, on_exceed: "warn", alert_at: [80, 100], pace_alert: true, carry_over: false, ...extra });

test("months: length, shifting, a day that does not exist, days lived", () => {
  assert.equal(plan.daysInMonth("2026-02"), 28);
  assert.equal(plan.daysInMonth("2028-02"), 29);
  assert.equal(plan.shiftMonth("2026-12", 1), "2027-01");
  assert.equal(plan.shiftMonth("2026-01", -1), "2025-12");
  assert.equal(plan.dayIn("2026-11", 31), "2026-11-30");
  assert.equal(plan.daysElapsed("2026-12", "2026-12-18"), 18);
  assert.equal(plan.daysElapsed("2026-11", "2026-12-18"), 30);
  assert.equal(plan.daysElapsed("2027-01", "2026-12-18"), 0);
});

test("spending per category, converted, with transfer fees in other", () => {
  const movements = [
    move("expense", A, 420, "2026-12-03"), move("expense", E, 10, "2026-12-04", { category: "restaurant" }),
    move("expense", A, 999, "2026-11-30"), move("income", A, 5000, "2026-12-01"),
    move("transfer", A, 100, "2026-12-05", { to_account_id: S, to_amount: 100, fee: 5 }),
  ];
  assert.deepEqual(plan.spentByCategory(movements, accounts, "2026-12", "MAD", rates), { groceries: 420, restaurant: 100, other: 5 });
});

test("a budget's month: carried over, then moved", () => {
  const groceries = limit("groceries", 1500, { carry_over: true });
  const moves = [{ id: "x", month: "2026-12", from_category: "transport", to_category: "groceries", amount: 60 }];
  assert.equal(plan.limitFor(groceries, "2026-12", moves, 1300), 1500 + 200 + 60);
  assert.equal(plan.limitFor(groceries, "2026-12", moves, 1800), 1560, "nothing carried after an overspent month");
  assert.equal(plan.limitFor(limit("transport", 1000), "2026-12", moves, null), 940);
  assert.equal(plan.limitFor(limit("transport", 1000), "2027-01", moves, null), 1000, "a move is for one month only");
});

test("monthly budgets: left, per day, the pace and the status", () => {
  const limits = [limit("groceries", 1500), limit("restaurant", 800), limit("transport", 1000)];
  const movements = [
    move("expense", A, 1240, "2026-12-10"),
    move("expense", A, 980, "2026-12-12", { category: "restaurant" }),
    move("expense", A, 300, "2026-12-15", { category: "transport" }),
  ];
  const rows = plan.monthBudgets(limits, [], movements, accounts, "2026-12", "2026-12-18", "MAD", rates);
  assert.deepEqual(rows.map((row) => [row.category, row.status]), [["restaurant", "over"], ["groceries", "near"], ["transport", "ok"]]);
  const groceries = rows.find((row) => row.category === "groceries");
  assert.equal(groceries.left, 260);
  assert.equal(groceries.daysLeft, 14);
  assert.equal(groceries.perDay, 18.57);
  assert.equal(groceries.projected, 2135.56);
  const totals = plan.monthTotals(rows);
  assert.deepEqual([totals.amount, totals.spent, totals.left], [3300, 2520, 780]);
});

test("spending too fast is noticed before the budget is reached", () => {
  const rows = plan.monthBudgets([limit("leisure", 1200)], [], [move("expense", A, 600, "2026-12-08", { category: "leisure" })], accounts, "2026-12", "2026-12-10", "MAD", rates);
  assert.equal(rows[0].status, "fast");
  assert.deepEqual(plan.budgetAlerts(rows).map((alert) => alert.kind), ["pace"]);
  const quiet = plan.monthBudgets([limit("leisure", 1200, { pace_alert: false })], [], [move("expense", A, 600, "2026-12-08", { category: "leisure" })], accounts, "2026-12", "2026-12-10", "MAD", rates);
  assert.equal(quiet[0].status, "ok");
});

test("alerts: over first, then the level reached, as chosen", () => {
  const limits = [limit("groceries", 1500), limit("restaurant", 800), limit("transport", 1000, { alert_at: [50] })];
  const movements = [move("expense", A, 1240, "2026-12-10"), move("expense", A, 980, "2026-12-12", { category: "restaurant" }), move("expense", A, 560, "2026-12-15", { category: "transport" })];
  const alerts = plan.budgetAlerts(plan.monthBudgets(limits, [], movements, accounts, "2026-12", "2026-12-18", "MAD", rates));
  assert.deepEqual(alerts.map((alert) => [alert.kind, alert.category, alert.kind === "level" ? alert.level : alert.kind === "over" ? alert.over : null]),
    [["over", "restaurant", 180], ["level", "groceries", 80], ["level", "transport", 50]]);
});

test("an expense checked before saving: the level crossed, the overrun, who can cover it", () => {
  const limits = [limit("groceries", 1500), limit("transport", 1000), limit("leisure", 200)];
  const rows = plan.monthBudgets(limits, [], [move("expense", A, 1240, "2026-12-10"), move("expense", A, 560, "2026-12-11", { category: "transport" }), move("expense", A, 190, "2026-12-11", { category: "leisure" })], accounts, "2026-12", "2026-12-18", "MAD", rates);
  const check = plan.checkExpense(rows, "groceries", 320);
  assert.deepEqual([check.after, check.over, check.level], [1560, 60, 100]);
  assert.deepEqual(check.donors, [{ category: "transport", room: 440 }]);
  assert.equal(plan.checkExpense(rows, "groceries", 10).level, null);
  assert.equal(plan.checkExpense(rows, "health", 10), null, "no budget, no check");
});

test("savings plan: payments so far, the next one, the balance at the end", () => {
  const savings = { account_id: S, amount: 3000, day_of_month: 6, start_on: "2026-10-01", end_on: "2029-06-06" };
  const progress = plan.planProgress(savings, "2026-12-18", 25000);
  assert.equal(progress.done, 3);
  assert.equal(progress.total, 33);
  assert.equal(progress.next, "2027-01-06");
  assert.equal(progress.finalAmount, 25000 + 30 * 3000);
  const open = plan.planProgress({ ...savings, end_on: null }, "2026-12-18", 25000);
  assert.deepEqual([open.total, open.finalAmount, open.next], [null, null, "2027-01-06"]);
});

test("what went into savings this month", () => {
  const movements = [
    move("transfer", A, 2000, "2026-12-06", { to_account_id: S, to_amount: 2000 }),
    move("income", S, 50, "2026-12-31", { category: "other" }),
    move("transfer", S, 500, "2026-12-09", { to_account_id: A, to_amount: 500 }),
    move("transfer", A, 900, "2026-11-06", { to_account_id: S, to_amount: 900 }),
  ];
  assert.equal(plan.savedInMonth(movements, accounts, "2026-12", "MAD", rates), 2050);
});

test("goals: with a date, the monthly amount; without, just the share", () => {
  const trip = plan.goalState({ id: "g", name: "Voyage", target: 12000, saved: 7000, due_on: "2027-08-01", account_id: null, position: 0 }, "2026-12-18");
  assert.deepEqual([trip.left, trip.perMonth, trip.onTrack], [5000, 625, true]);
  const cushion = plan.goalState({ id: "c", name: "Coussin", target: 18000, saved: 15000, due_on: null, account_id: null, position: 0 }, "2026-12-18");
  assert.deepEqual([cushion.share, cushion.perMonth, cushion.onTrack], [15000 / 18000, null, null]);
});

test("templates due this month and not used yet", () => {
  const templates = [
    plan.toTemplate({ id: "t1", name: "Salaire", amount: 12500, account_id: A, day_of_month: 1, mode: "auto" }),
    plan.toTemplate({ id: "t2", name: "Loyer reçu", amount: 3000, account_id: A, day_of_month: 25, mode: "remind" }),
    plan.toTemplate({ id: "t3", name: "Prime", amount: null, account_id: A, day_of_month: null, mode: "keep" }),
    plan.toTemplate({ id: "t4", name: "Vente", amount: 100, account_id: A, day_of_month: 5, mode: "remind" }),
  ];
  const movements = [move("income", A, 100, "2026-12-05", { template_id: "t4" })];
  assert.deepEqual(plan.dueTemplates(templates, movements, "2026-12-18").map((t) => t.id), ["t1"]);
  assert.deepEqual(plan.dueTemplates(templates, movements, "2026-12-26").map((t) => t.id), ["t1", "t2"]);
});

test("inputs are checked", () => {
  assert.deepEqual(plan.validateLimitInput({ category: "groceries", amount: "1 500", on_exceed: "ask", alert_at: [100, 80, 80], pace_alert: true }),
    { category: "groceries", amount: 1500, on_exceed: "ask", alert_at: [80, 100], pace_alert: true, carry_over: false });
  assert.equal(plan.validateLimitInput({ category: "salary", amount: "100" }), null);
  assert.equal(plan.validateLimitInput({ category: "groceries", amount: "100", alert_at: [90] }), null);
  assert.equal(plan.validateTemplateInput({ name: "Salaire", accountId: A, amount: "", day: 1, mode: "auto" }), null, "automatic needs an amount");
  assert.deepEqual(plan.validateTemplateInput({ name: " Prime ", accountId: A, amount: "", category: "bonus", mode: "keep" }),
    { name: "Prime", icon: "bonus", category: "bonus", amount: null, accountId: A, day: null, mode: "keep", kind: "income" });
  assert.equal(plan.validatePlanInput({ accountId: S, amount: "3000", day: 6, start: "2026-10-01", end: "2026-09-01" }), null);
  assert.deepEqual(plan.validatePlanInput({ accountId: S, amount: "3 000", day: "6", start: "2026-10-01", end: "" }), { accountId: S, amount: 3000, day: 6, start: "2026-10-01", end: null });
  assert.deepEqual(plan.validateGoalInput({ name: "Voyage", target: "12 000", saved: "7000", due: "2027-08-01" }), { name: "Voyage", target: 12000, saved: 7000, due: "2027-08-01", accountId: null });
});

test("push: each budget alert once a month, incomes on their very day", () => {
  const p = plan;
  const limits = [p.toLimit({ id: "l1", category: "restaurant", amount: 100, alert_at: [50, 80, 100] }), p.toLimit({ id: "l2", category: "groceries", amount: 1000, alert_at: [80, 100] })];
  const accounts = [{ id: "a", name: "A", kind: "current", currency: "MAD", opening_balance: 0, last4: null, style: "indigo", position: 0, archived: false }];
  const spend = (category, amount, date) => ({ id: `${category}${amount}`, kind: "expense", account_id: "a", to_account_id: null, amount, to_amount: null, fee: 0, category, note: null, occurred_on: date, created_at: `${date}T10:00:00Z` });
  const movements = [spend("restaurant", 120, "2026-12-02"), spend("groceries", 850, "2026-12-03")];
  const rows = p.monthBudgets(limits, [], movements, accounts, "2026-12", "2026-12-04", "MAD", { MAD: 1, EUR: 10.8, USD: 9.9 });
  const alerts = p.budgetAlerts(rows);
  assert.deepEqual(alerts.map(p.alertKey), ["over", "level-80"]);
  assert.equal(p.nextBudgetAlert(alerts, []).category, "restaurant", "going over first");
  assert.equal(p.nextBudgetAlert(alerts, [{ category: "restaurant", alert: "over" }]).category, "groceries", "then the next one");
  assert.equal(p.nextBudgetAlert(alerts, [{ category: "restaurant", alert: "over" }, { category: "groceries", alert: "level-80" }]), null, "never twice");

  const templates = [
    p.toTemplate({ id: "t1", name: "Salaire", category: "salary", amount: 9000, account_id: "a", day_of_month: 4, mode: "remind" }),
    p.toTemplate({ id: "t2", name: "Prime", category: "bonus", amount: null, account_id: "a", day_of_month: 1, mode: "remind" }),
    p.toTemplate({ id: "t3", name: "Loyer", category: "other", amount: 3000, account_id: "a", day_of_month: 31, mode: "keep" }),
  ];
  assert.deepEqual(p.incomesDueToday(templates, [], "2026-12-04").map((t) => t.name), ["Salaire"], "only today's");
  assert.deepEqual(p.incomesDueToday(templates, [{ ...spend("salary", 9000, "2026-12-04"), kind: "income", template_id: "t1" }], "2026-12-04"), [], "already added");
  const short = [p.toTemplate({ id: "t4", name: "Fin de mois", category: "salary", amount: 1, account_id: "a", day_of_month: 31, mode: "remind" })];
  assert.deepEqual(p.incomesDueToday(short, [], "2026-02-28").map((t) => t.name), ["Fin de mois"], "the 31st falls on the last day");
});

test("automatic incomes added today, for the notification", () => {
  const p = plan;
  const templates = [
    p.toTemplate({ id: "t1", name: "Salaire", category: "salary", amount: 9000, account_id: "a", day_of_month: 4, mode: "auto" }),
    p.toTemplate({ id: "t2", name: "Prime", category: "bonus", amount: 500, account_id: "a", day_of_month: 4, mode: "remind" }),
  ];
  const income = (template_id, occurred_on) => ({ id: `${template_id}${occurred_on}`, kind: "income", account_id: "a", to_account_id: null, amount: 9000, to_amount: null, fee: 0, category: "salary", note: null, occurred_on, created_at: `${occurred_on}T00:05:00Z`, template_id });
  assert.deepEqual(p.incomesAddedToday(templates, [income("t1", "2026-12-04"), income("t2", "2026-12-04"), income("t1", "2026-11-04")], "2026-12-04").map((item) => item.name), ["Salaire"], "only automatic ones, only today");
  assert.deepEqual(p.dueTemplates(templates, [income("t1", "2026-12-04")], "2026-12-04").map((t) => t.id), ["t2"], "added once a month");
});
