import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const more = load("src/lib/budget-more.ts");
const plan = load("src/lib/budget-plan.ts");
const budget = load("src/lib/budget.ts");

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const E = "aaaaaaaa-0000-4000-8000-000000000002";
const S = "aaaaaaaa-0000-4000-8000-000000000003";
const L = "bbbbbbbb-0000-4000-8000-000000000001";
const rates = { MAD: 1, EUR: 10, USD: 10 };
const account = (id, currency, kind = "current", name = id) => ({ id, name, kind, currency, opening_balance: 0, last4: null, style: "indigo", position: 0, archived: false, created_at: "" });
const accounts = [account(A, "MAD", "current", "Compte courant"), account(E, "EUR", "other", "Compte en euros"), account(S, "MAD", "savings", "Épargne")];
let serial = 0;
const move = (kind, account_id, amount, occurred_on, extra = {}) => ({ id: `m${serial++}`, kind, account_id, to_account_id: null, amount, to_amount: null, fee: 0, category: kind === "expense" ? "groceries" : kind === "income" ? "salary" : null, note: null, occurred_on, created_at: "", template_id: null, loan_id: null, ...extra });
const template = (id, name, amount, day, extra = {}) => plan.toTemplate({ id, name, kind: "expense", category: "housing", amount, account_id: A, day_of_month: day, mode: "remind", position: 0, ...extra });

test("fixed expenses of a month: paid, late, due today, to come, and the money to keep aside", () => {
  const templates = [
    template("rent", "Loyer", 3000, 1), template("net", "Internet", 300, 18, { category: "bills" }), template("gym", "Salle", 25, 20, { account_id: E, category: "sport" }),
    template("power", "Électricité", null, 10, { category: "bills" }), template("salary", "Salaire", 12500, 1, { kind: "income", category: "salary" }),
  ];
  const movements = [move("expense", A, 3000, "2026-12-01", { template_id: "rent", category: "housing" }), move("expense", A, 410, "2026-11-10", { template_id: "power" })];
  const month = more.fixedOfMonth(templates, movements, accounts, "2026-12", "2026-12-18", "MAD", rates);
  assert.deepEqual(month.items.map((item) => [item.template.id, item.status]), [["rent", "paid"], ["power", "late"], ["net", "due"], ["gym", "upcoming"]]);
  assert.equal(month.count, 4, "incomes are not fixed expenses");
  assert.equal(month.total, 3000 + 300 + 250);
  assert.equal(month.paid, 3000);
  assert.equal(month.left, 550, "the euro subscription converted");
  assert.equal(month.variable, 1, "a bill that varies is counted apart");
  assert.equal(more.fixedPerYear(month), (3000 + 300 + 250) * 12);
  const free = more.freeToSpend(accounts, { [A]: 5000, [E]: 100, [S]: 20000 }, month.left, "MAD", rates);
  assert.deepEqual(free, { available: 6000, free: 5450 }, "savings are not money to spend");
  // Next month nothing is paid yet; last month's unpaid ones are late.
  assert.ok(more.fixedOfMonth(templates, movements, accounts, "2027-01", "2026-12-18", "MAD", rates).items.every((item) => item.status === "upcoming"));
  assert.equal(more.fixedOfMonth(templates, movements, accounts, "2026-11", "2026-12-18", "MAD", rates).items.find((item) => item.template.id === "power").status, "paid");
});

test("fixed expenses due today and those added by themselves", () => {
  const templates = [template("net", "Internet", 300, 18, { category: "bills" }), template("rent", "Loyer", 3000, 18, { mode: "auto" }), template("salary", "Salaire", 1, 18, { kind: "income", category: "salary" })];
  assert.deepEqual(more.fixedDueToday(templates, [], "2026-12-18").map((item) => item.id), ["net"]);
  assert.deepEqual(more.fixedDueToday(templates, [move("expense", A, 300, "2026-12-18", { template_id: "net" })], "2026-12-18"), []);
  const added = more.fixedAddedToday(templates, [move("expense", A, 3000, "2026-12-18", { template_id: "rent" })], "2026-12-18");
  assert.deepEqual(added.map((item) => item.name), ["Loyer"]);
  // The automatic income job adds expenses as expenses.
  assert.equal(plan.toMovementTemplateRow(templates[1], "u", "2026-12-18").kind, "expense");
  assert.equal(plan.toMovementTemplateRow(templates[2], "u", "2026-12-18").kind, "income");
  // Incomes due today ignore fixed expenses.
  assert.deepEqual(plan.incomesDueToday(templates, [], "2026-12-18").map((item) => item.id), ["salary"]);
});

test("templates: an expense keeps an expense category, an income an income one", () => {
  assert.equal(plan.toTemplate({ id: "x", kind: "expense", category: "housing" }).category, "housing");
  assert.equal(plan.toTemplate({ id: "x", category: "housing" }).category, "other", "incomes have no housing");
  assert.equal(plan.toTemplate({ id: "x" }).kind, "income", "older rows are incomes");
  const valid = plan.validateTemplateInput({ name: " Netflix ", kind: "expense", category: "entertainment", amount: "65", accountId: A, day: 5, mode: "auto" });
  assert.deepEqual(valid, { name: "Netflix", icon: "entertainment", category: "entertainment", amount: 65, accountId: A, day: 5, mode: "auto", kind: "expense" });
  assert.equal(plan.validateTemplateInput({ name: "x", kind: "expense", category: "salary", amount: "1", accountId: A, day: 1, mode: "keep" }).category, "other");
});

test("loans: paid back, left, late, settled, and the totals both ways", () => {
  const loans = [
    more.toLoan({ id: "k", person: "Karim", direction: "lent", amount: "500", currency: "MAD", started_on: "2026-11-02", due_on: "2026-12-15" }),
    more.toLoan({ id: "y", person: "Youssef", direction: "lent", amount: 1200, currency: "MAD", started_on: "2026-10-03", due_on: "2026-11-30" }),
    more.toLoan({ id: "s", person: "Salma", direction: "borrowed", amount: 20, currency: "EUR", started_on: "2026-12-01", due_on: "2026-12-20" }),
    more.toLoan({ id: "m", person: "Mehdi", direction: "lent", amount: 150, currency: "MAD", started_on: "2026-11-01", due_on: null, settled_on: "2026-12-02" }),
  ];
  const payments = [more.toLoanPayment({ id: "p1", loan_id: "k", amount: 300, paid_on: "2026-11-20", account_id: A })];
  const today = "2026-12-08";
  assert.deepEqual(more.loanState(loans[0], payments, today), { paid: 300, left: 200, share: 0.6, settled: false, late: false, daysLate: 0, daysLeft: 7 });
  const late = more.loanState(loans[1], payments, today);
  assert.equal(late.late, true);
  assert.equal(late.daysLate, 8);
  assert.equal(more.loanState(loans[3], payments, today).settled, true);
  assert.equal(more.loanState(loans[0], [...payments, { id: "p2", loan_id: "k", amount: 200, paid_on: today, account_id: null }], today).settled, true, "paid in full");
  const totals = more.loanTotals(loans, payments, "MAD", rates, today);
  assert.deepEqual(totals, { owedToMe: 1400, iOwe: 200, owing: 2, owed: 1, nextDebt: { person: "Salma", due_on: "2026-12-20", days: 12 } });
  assert.deepEqual(more.sortLoans(loans, payments, today).map((loan) => loan.id), ["y", "k", "s", "m"]);
  assert.deepEqual(more.loansDueToday(loans, payments, "2026-12-15").map((loan) => loan.id), ["k"]);
  // Lending takes money out; being paid back brings it in; borrowing the other way round.
  assert.equal(more.loanMovementKind("lent", false), "expense");
  assert.equal(more.loanMovementKind("lent", true), "income");
  assert.equal(more.loanMovementKind("borrowed", false), "income");
  assert.equal(more.loanMovementKind("borrowed", true), "expense");
});

test("loan input is checked", () => {
  const ok = more.validateLoanInput({ person: "  Karim  ", direction: "lent", amount: "500", currency: "MAD", start: "2026-12-01", due: "2026-12-15", accountId: A, note: " Billet " }, "2026-12-08");
  assert.deepEqual(ok, { person: "Karim", direction: "lent", amount: 500, currency: "MAD", note: "Billet", start: "2026-12-01", due: "2026-12-15", accountId: A });
  assert.equal(more.validateLoanInput({ ...ok, person: "" , start: "2026-12-01" }, "2026-12-08"), null);
  assert.equal(more.validateLoanInput({ person: "K", direction: "given", amount: "5", currency: "MAD", start: "2026-12-01" }, "2026-12-08"), null);
  assert.equal(more.validateLoanInput({ person: "K", direction: "lent", amount: "5", currency: "MAD", start: "2026-12-01", due: "2026-11-01" }, "2026-12-08"), null, "due before the start");
  assert.equal(more.validateLoanInput({ person: "K", direction: "lent", amount: "5", currency: "MAD", start: "2027-01-01" }, "2026-12-08"), null, "not in the future");
  assert.deepEqual(more.validatePaymentInput({ loanId: L, amount: "200", date: "2026-12-08", accountId: "nope" }, "2026-12-08"), { loanId: L, amount: 200, date: "2026-12-08", accountId: null });
  assert.equal(more.validatePaymentInput({ loanId: "x", amount: "200", date: "2026-12-08" }, "2026-12-08"), null);
});

test("loan movements are neither spending nor income", () => {
  const movements = [move("expense", A, 500, "2026-12-02", { category: "loan", loan_id: "k" }), move("income", A, 300, "2026-12-05", { category: "loan", loan_id: "k" }), move("expense", A, 100, "2026-12-03")];
  assert.deepEqual(budget.monthFlows(movements, accounts, "2026-12", "MAD", rates), { income: 0, expense: 100 });
  assert.deepEqual(plan.spentByCategory(movements, accounts, "2026-12", "MAD", rates), { groceries: 100 });
  assert.equal(budget.balances(accounts, movements)[A], -300, "but they do move the balance");
  const edited = budget.validateMovementInput({ kind: "expense", accountId: A, amount: "500", category: "loan", date: "2026-12-02" }, "2026-12-08");
  assert.equal(edited.category, "loan", "editing keeps it a loan");
});

test("search: words without accents, in notes, categories, accounts and amounts; filters; highlight", () => {
  const movements = [
    move("expense", A, 1800, "2026-11-22", { category: "purchases", note: "Machine à laver" }),
    move("expense", E, 24, "2026-11-09", { category: "purchases", note: "Pièce machine café" }),
    move("expense", A, 300, "2026-08-14", { category: "bills", note: "Réparation machine" }),
    move("income", S, 50, "2026-12-01", { category: "gift", note: null }),
    move("transfer", A, 1000, "2026-12-02", { to_account_id: S, to_amount: 1000, fee: 0 }),
  ];
  const name = (category) => ({ purchases: "Achats", bills: "Factures", gift: "Cadeau" })[category] ?? category;
  const search = (filter) => more.searchMovements(movements, accounts, { ...more.EMPTY_FILTER, ...filter }, "2026-12-08", name);
  assert.equal(search({ query: "MACHINE" }).length, 3);
  assert.equal(search({ query: "machine", period: "3m" }).length, 2, "since October");
  assert.equal(search({ query: "reparation" }).length, 1, "accents ignored");
  assert.equal(search({ query: "epargne" }).length, 2, "account names (also the transfer's)");
  assert.equal(search({ query: "1800" }).length, 1);
  assert.equal(search({ query: "1 800" }).length, 1);
  assert.equal(search({ query: "achats" }).length, 2, "category names");
  assert.equal(search({ category: "bills" }).length, 1);
  assert.equal(search({ kind: "income" }).length, 1);
  assert.equal(search({ accountId: E }).length, 1);
  assert.deepEqual(search({ query: "machine" }).map((item) => item.occurred_on), ["2026-11-22", "2026-11-09", "2026-08-14"], "newest first");
  const totals = more.searchTotals(search({ query: "machine" }), accounts, "MAD", rates);
  assert.deepEqual(totals, { count: 3, spent: 2340, received: 0, months: 2, perMonth: 1170 });
  assert.deepEqual(more.highlightParts("Réparation machine", "MACHINE"), [{ text: "Réparation ", hit: false }, { text: "machine", hit: true }]);
  assert.deepEqual(more.highlightParts("Épargne", "epar"), [{ text: "Épar", hit: true }, { text: "gne", hit: false }]);
  assert.equal(more.periodStart("6m", "2026-12-08"), "2026-07-01");
  assert.equal(more.periodStart("year", "2026-12-08"), "2026-01-01");
  assert.equal(more.periodStart("all", "2026-12-08"), null);
});

test("saved filters are read safely", () => {
  const saved = more.parseSavedFilters([{ name: "Machine", query: "machine", period: "6m", kind: "expense", category: "purchases", accountId: A }, { name: "" }, "x", { name: "Bad", period: "forever", accountId: "x" }]);
  assert.equal(saved.length, 2);
  assert.equal(saved[1].period, "all");
  assert.equal(saved[1].accountId, null);
  assert.deepEqual(more.parseSavedFilters("nope"), []);
});

test("CSV export: signed amounts, the decimal comma, quotes, and no formula", () => {
  const movements = [move("expense", A, 1800.5, "2026-11-22", { category: "purchases", note: "Machine; \"lave\"" }), move("income", A, 12500, "2026-11-01", { note: "=HYPERLINK()" }), move("transfer", A, 100, "2026-11-02", { to_account_id: S, to_amount: 100, fee: 2 })];
  const labels = { headers: ["Date", "Type", "Catégorie", "Note", "Compte", "Vers", "Montant", "Devise"], kind: (kind) => kind, category: (category) => category };
  const csv = more.movementsCsv(movements, accounts, labels, true);
  const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
  assert.ok(csv.startsWith("﻿"));
  assert.equal(lines[0], "Date;Type;Catégorie;Note;Compte;Vers;Montant;Devise");
  assert.equal(lines[1], "2026-11-22;expense;purchases;\"Machine; \"\"lave\"\"\";Compte courant;;-1800,50;MAD");
  assert.equal(lines[2], "2026-11-01;income;salary;'=HYPERLINK();Compte courant;;12500,00;MAD");
  assert.equal(lines[3], "2026-11-02;transfer;;;Compte courant;Épargne;-102,00;MAD");
  assert.ok(more.movementsCsv(movements, accounts, labels, false).includes(",-1800.50,"));
});

test("links: mood, sport, meals and habits against spending", () => {
  const since = "2026-11-02", until = "2026-11-29";
  const movements = [];
  const moods = [];
  // Four good days with 50 spent, four low days with 150 (of which restaurants).
  for (let i = 0; i < 4; i++) {
    const good = `2026-11-${String(3 + i).padStart(2, "0")}`, low = `2026-11-${String(10 + i).padStart(2, "0")}`;
    moods.push({ date: good, score: 4 }, { date: low, score: 2 });
    movements.push(move("expense", A, 50, good), move("expense", A, 150, low, { category: "restaurant" }));
  }
  const mood = more.moodSpending(moods, movements, accounts, since, until, "MAD", rates);
  assert.equal(mood.ratio, 3);
  assert.equal(mood.topLow, "restaurant");
  assert.deepEqual(mood.buckets.map((item) => item.bucket), ["good", "low"]);
  assert.equal(more.moodSpending(moods.slice(0, 2), movements, accounts, since, until, "MAD", rates), null, "not enough days");

  // Weeks from Monday 2 Nov to Sunday 29 Nov: two with 3 sessions, two without.
  const sessions = ["2026-11-02", "2026-11-04", "2026-11-06", "2026-11-16", "2026-11-17", "2026-11-18"];
  const sport = more.sportSpending(sessions, movements, accounts, since, until, "MAD", rates);
  assert.equal(sport.withDays, 2);
  assert.equal(sport.withoutDays, 2);
  assert.equal(sport.withAverage, 0, "restaurants were only in the quiet week");
  assert.equal(sport.change, -100);

  const meals = more.mealSpending(["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-20", "2026-11-21"], movements, accounts, since, until, "MAD", rates);
  assert.equal(meals.withAverage, 0);
  assert.ok(meals.withoutAverage > 0);
  assert.equal(more.mealSpending([], movements, accounts, since, until, "MAD", rates), null);
  const habits = more.habitSpending(["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-20"], movements, accounts, since, until, "MAD", rates);
  assert.equal(habits.withAverage, 40);
  assert.equal(more.weekOf("2026-11-29"), "2026-11-23");
});

test("the monthly recap: saved, its share of income, rank, top categories, the calmest day", () => {
  const movements = [
    move("income", A, 10000, "2026-11-01"), move("transfer", A, 3000, "2026-11-02", { to_account_id: S, to_amount: 3000 }),
    move("expense", A, 2800, "2026-11-01", { category: "housing", note: "Loyer" }), move("expense", A, 1620, "2026-11-10"), move("expense", A, 1200, "2026-11-11", { category: "family" }),
    move("expense", A, 500, "2026-11-12", { category: "loan" }),
    move("income", A, 9000, "2026-10-01"), move("transfer", A, 2200, "2026-10-02", { to_account_id: S, to_amount: 2200 }), move("expense", A, 1840, "2026-10-10"),
    move("income", A, 9000, "2026-09-01"), move("transfer", A, 3500, "2026-09-02", { to_account_id: S, to_amount: 3500 }),
  ];
  const recap = more.monthRecap(movements, accounts, "2026-11", "MAD", rates);
  assert.equal(recap.saved, 3000);
  assert.equal(recap.rate, 30);
  assert.equal(recap.savedChange, 800);
  assert.equal(recap.rank, 2, "September saved more");
  assert.equal(recap.months, 3);
  assert.deepEqual(recap.top.map((item) => [item.category, item.amount, item.change]), [["housing", 2800, null], ["groceries", 1620, -12], ["family", 1200, null]]);
  assert.equal(recap.expense, 5620, "the loan is not spending");
  assert.equal(recap.biggest.note, "Loyer");
  assert.ok(recap.calmest.average === 0);
  assert.equal(more.monthRecap([], accounts, "2026-11", "MAD", rates).hasData, false);
  const text = more.recapShareText(recap, { title: "Mon mois", rate: (rate) => `${rate} % mis de côté`, top: (names) => `Surtout : ${names}`, footer: "track.perso" }, (category) => category);
  assert.equal(text, "Mon mois\n30 % mis de côté\nSurtout : housing, groceries, family\ntrack.perso");
  assert.ok(!/\d{3,}/.test(text), "no amount is shared");
});

test("a person's colour stays the same", () => {
  assert.equal(more.personHue("Karim"), more.personHue("karim"));
  assert.ok(more.personHue("Salma") >= 0 && more.personHue("Salma") < 360);
});
