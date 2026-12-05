import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The Budget module, Edge headless against the fixture mock: the wallet and its total, hidden
 * amounts, a card opening, an expense with its coins, a transfer between currencies with its
 * animation, an account's page, the new-account form, Profile > My modules (on and off), the
 * + menu and the home tile. Saves reach the mock, which answers without storing anything.
 */
export async function checkBudget({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, requests, output, appPort }) {
  const result = results.budget = { screenshots: [], saved: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const shot = async (name, wait = 700) => {
    await pause(wait);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `budget-${name}.webp`));
    result.screenshots.push(`budget-${name}.webp`);
  };
  const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ' + ${JSON.stringify(selector)}); el.click(); })()`);
  const type = (selector, value) => evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const noOverflow = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${label}`);
  const posts = (table) => requests.filter((request) => request.method === "POST" && request.resource === `/rest/v1/${table}`).length;
  const [savings, euros, , current] = tables.budget_accounts.map((account) => account.id);

  // The wallet, French dark phone: four cards, the total in dirhams (euros converted at 10.8).
  profile.language = "fr"; profile.theme = "dark";
  await size(390); await go("/budget");
  await until(() => evaluate("document.querySelectorAll('[data-budget-slot]').length === 4"), "four cards");
  assert.equal(await evaluate("document.querySelector('[data-budget-total] [role=img]').getAttribute('aria-label').replace(/\\s/g, ' ')"), "53 676,90 MAD", "total across accounts");
  assert.equal(await evaluate("document.querySelector('.bk-slot.is-front').dataset.budgetSlot"), current, "the current account in front");
  assert.ok(await evaluate("document.querySelectorAll('[data-budget-movement]').length >= 5"), "latest movements listed");
  await noOverflow("wallet 390");
  await shot("wallet-fr-dark-390", 2000);

  // Amounts hidden in one tap, remembered on the phone.
  await click("[data-budget-eye]");
  await until(() => evaluate("document.querySelectorAll('.budget-amount.is-hidden').length > 5"), "amounts blurred");
  assert.equal(await evaluate("localStorage.getItem('budget-hide-amounts')"), "1");
  await shot("hidden-fr-dark-390");
  await click("[data-budget-eye]");
  await until(() => evaluate("!document.querySelector('.budget-amount.is-hidden')"), "amounts shown");

  // A card opens: it rises to the top, the others tuck under it, the panel appears.
  await click(`[data-budget-slot="${euros}"]`);
  await until(() => evaluate(`!!document.querySelector('[data-budget-panel="${euros}"]') && document.querySelector('.bk-pile').classList.contains('is-open')`), "card opened");
  assert.ok(await evaluate("document.querySelector('.bk-fold').classList.contains('is-folded')"), "total folded away");
  assert.ok(await evaluate(`document.querySelector('[data-budget-panel="${euros}"]').querySelectorAll('[data-budget-movement]').length === 1`), "the account's movements");
  await shot("open-card-fr-dark-390", 1100);
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('.bk-pile.is-open')"), "Escape closes the card");

  // An expense: the sheet, a category, then the coins.
  await click("[data-budget-action=expense]");
  await until(() => evaluate("document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'expense'"), "expense sheet");
  await type("[data-budget-amount]", "180,50");
  await click("[data-budget-category=restaurant]");
  assert.match(await text("[data-budget-sheet] label"), /Solde après/, "balance after shown");
  await shot("expense-sheet-fr-dark-390");
  const before = posts("budget_transactions");
  await click("[data-budget-save]");
  await until(() => evaluate("!!document.querySelector('.bk-burst')"), "coins after saving");
  await shot("expense-coins-fr-dark-390", 350);
  await until(() => evaluate("!document.querySelector('[data-budget-sheet], .bk-burst')"), "sheet closed after the coins");
  assert.equal(posts("budget_transactions"), before + 1, "expense sent once");
  result.saved.push("expense");

  // A transfer from euros to dirhams: the received amount at the rate, then the animation.
  await click("[data-budget-action=transfer]");
  await until(() => evaluate("document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'transfer'"), "transfer sheet");
  await evaluate(`[...document.querySelectorAll('[data-budget-sheet] fieldset')][0].querySelectorAll('button').forEach((button) => { if (button.textContent.includes('Compte en euros')) button.click(); })`);
  await evaluate(`[...document.querySelectorAll('[data-budget-sheet] fieldset')][1].querySelectorAll('button').forEach((button) => { if (button.textContent.includes('Compte courant')) button.click(); })`);
  await type("[data-budget-amount]", "200");
  await until(() => evaluate("document.querySelector('[data-budget-received]')?.textContent.replace(/\\s/g, ' ') === '2 160,00 MAD'"), "received at 10.8");
  await shot("transfer-sheet-fr-dark-390");
  await click("[data-budget-save]");
  await until(() => evaluate("!!document.querySelector('[data-budget-transfer-show]')"), "transfer animation");
  await shot("transfer-flying-fr-dark-390", 900);
  await until(() => evaluate("!!document.querySelector('[data-budget-transfer-done]')"), "transfer done", 8000);
  await shot("transfer-done-fr-dark-390", 900);
  await click("[data-budget-transfer-finish]");
  await until(() => evaluate("!document.querySelector('[data-budget-transfer-show]')"), "transfer closed");
  result.saved.push("transfer");

  // An account's page: balance line and history by day.
  await go(`/budget/compte/${current}`);
  await until(() => evaluate("document.querySelectorAll('[data-budget-movement]').length === 5"), "five movements on the current account");
  assert.ok(await evaluate("!!document.querySelector('.bk-line')"), "balance line drawn");
  await noOverflow("account 390");
  await shot("account-fr-dark-390", 1600);

  // The new-account form with its live card.
  await go("/budget/nouveau-compte");
  await type("[data-budget-name]", "Carte voyage");
  await click("[data-budget-kind-choice=savings]");
  await type("[data-budget-opening]", "3 000");
  await type("[data-budget-last4]", "5521");
  await until(() => evaluate("document.querySelector('[data-budget-account-form] [data-budget-card]')?.textContent.includes('Carte voyage')"), "preview follows");
  assert.ok(await evaluate("document.querySelector('[data-budget-account-form] .bk-card').classList.contains('bk-emerald')"), "savings default to emerald");
  await shot("new-account-fr-dark-390");

  // ---- Step 3: the Budget tour, asked again from the Guide ----
  await go("/budget?tour=1", "/budget");
  await until(() => evaluate("document.querySelector('[data-guided-tour]')?.dataset.guidedTour === 'budget' && !!document.querySelector('[data-tour-spot]')"), "budget tour");
  await shot("tour-1-fr-dark-390", 900);
  await click("[data-tour-next]");
  await pause(500);
  await click("[data-tour-next]");
  await shot("tour-3-fr-dark-390", 900);
  await click("[data-tour-next]");
  await shot("tour-4-fr-dark-390", 900);
  await click("[data-tour-skip]");
  await until(() => evaluate("!document.querySelector('[data-guided-tour]')"), "tour closed");

  // ---- Step 2: budgets, the month, alerts, templates, savings ----
  // The wallet shows the expected salary (a reminder template), the month entry and the first alert.
  await go("/budget");
  await until(() => evaluate("!!document.querySelector('[data-budget-month-entry]')"), "month entry on the wallet");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-expected=\"22222220-0000-4000-8000-000000000000\"]')"), "expected salary banner");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-wallet-alert]')"), "first alert on the wallet");
  await noOverflow("wallet with plan 390");
  await shot("wallet-plan-fr-dark-390", 1500);

  // The expected salary opens the income sheet filled from its template.
  await click("[data-budget-expected-add]");
  await until(() => evaluate("document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'income' && !!document.querySelector('[data-budget-template-filled]')"), "income filled from the template");
  assert.equal(await evaluate("document.querySelector('[data-budget-amount]').value.replace(/\\s/g, '')"), "12500", "template amount");
  await shot("income-template-fr-dark-390");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-budget-sheet]')"), "income sheet closed");

  // An expense that goes past a budget set to "ask first": the question, then take it from Transport.
  await click("[data-budget-action=expense]");
  await until(() => evaluate("document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'expense'"), "expense sheet (ask)");
  await type("[data-budget-amount]", "900");
  await click("[data-budget-category=groceries]");
  const beforeAsk = posts("budget_transactions");
  await click("[data-budget-save]");
  await until(() => evaluate("!!document.querySelector('[data-budget-ask]')"), "ask panel");
  assert.equal(posts("budget_transactions"), beforeAsk, "nothing saved before the answer");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-take=transport]')"), "Transport offered as donor");
  await shot("ask-fr-dark-390");
  await click("[data-budget-take=transport]");
  await until(() => evaluate("!!document.querySelector('.bk-burst')"), "coins after taking from Transport");
  assert.equal(posts("budget_limit_moves"), 1, "budget moved once");
  assert.equal(posts("budget_transactions"), beforeAsk + 1, "expense saved after the answer");
  await until(() => evaluate("!document.querySelector('[data-budget-sheet], .bk-burst')"), "sheet closed after ask");
  result.saved.push("ask-take");

  // The month: three budgets, alerts, the previous month.
  await go("/budget/mois");
  await until(() => evaluate("document.querySelectorAll('[data-budget-limit-row]').length === 3"), "three budgets in the month");
  await noOverflow("month 390");
  await shot("month-fr-dark-390", 1500);
  await click("[data-budget-month-prev]");
  await until(() => evaluate("location.search.includes('m=')"), "previous month");
  await shot("month-prev-fr-dark-390", 1200);

  // One budget in detail: the restaurant one is over.
  await go("/budget/budgets/restaurant");
  await until(() => evaluate("!!document.querySelector('[data-budget-limit=restaurant]')"), "restaurant budget");
  assert.ok(await evaluate("!!document.querySelector('.bk-line') && !!document.querySelector('[data-budget-limit=restaurant] [data-budget-movement]')"), "pace line and expenses");
  await noOverflow("limit 390");
  await shot("limit-fr-dark-390", 1500);

  // A new budget: Shopping, 800, ask first.
  await go("/budget/budgets/nouveau");
  assert.ok(await evaluate("document.querySelector('[data-budget-limit-category=restaurant]').disabled"), "taken categories disabled");
  await click("[data-budget-limit-category=shopping]");
  await type("[data-budget-limit-amount]", "800");
  await click("[data-budget-exceed=ask]");
  await noOverflow("limit form 390");
  await shot("limit-form-fr-dark-390");
  await click("[data-budget-limit-save]");
  await until(() => evaluate("location.pathname === '/budget/budgets/shopping'"), "to the new budget");
  assert.equal(posts("budget_limits"), 1, "budget sent once");
  result.saved.push("limit");

  // Income templates: the list, then a new one.
  await go("/budget/modeles");
  await until(() => evaluate("document.querySelectorAll('[data-budget-template-row]').length === 2"), "two templates");
  await shot("templates-fr-dark-390", 1200);
  await click("[data-budget-template-new]");
  await until(() => evaluate("!!document.querySelector('[data-budget-template-sheet]')"), "template sheet");
  await type("[data-budget-template-name]", "Prime");
  await type("[data-budget-template-amount]", "2000");
  await click("[data-budget-template-mode=keep]");
  await shot("template-sheet-fr-dark-390");
  await click("[data-budget-template-save]");
  await until(() => evaluate("!document.querySelector('[data-budget-template-sheet]')"), "template sheet closed");
  assert.equal(posts("budget_income_templates"), 1, "template sent once");
  result.saved.push("template");

  // The savings account: its monthly plan and a goal, then put money aside.
  await go(`/budget/compte/${savings}`);
  await until(() => evaluate("!!document.querySelector('[data-budget-savings] [data-budget-plan]') && document.querySelectorAll('[data-budget-goal]').length === 1"), "plan and goal");
  await noOverflow("savings 390");
  await shot("savings-fr-dark-390", 1500);
  await click("[data-budget-goal-add]");
  await until(() => evaluate("!!document.querySelector('[data-budget-form-sheet]')"), "goal sheet");
  await type("[data-budget-goal-name]", "Voiture");
  await type("[data-budget-goal-target]", "60000");
  await shot("goal-sheet-fr-dark-390");
  await click("[data-budget-goal-save]");
  await until(() => evaluate("!document.querySelector('[data-budget-form-sheet]')"), "goal sheet closed");
  assert.equal(posts("budget_goals"), 1, "goal sent once");
  result.saved.push("goal");
  await click("[data-budget-put-aside]");
  await until(() => evaluate("document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'transfer'"), "put aside opens a transfer");
  await shot("put-aside-fr-dark-390");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-budget-sheet]')"), "transfer closed");

  // The + menu: Money first, and a tile opens the income sheet on the wallet.
  await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-home-tile=budget]')"), "home tile");
  await evaluate("document.querySelector('[data-home-tile=budget]').scrollIntoView({ block: 'center' })");
  assert.equal(await evaluate("document.querySelector('[data-home-tile=budget]').getAttribute('href')"), "/budget/mois", "the tile opens the month when budgets are set");
  assert.match(await text("[data-home-tile=budget]"), /Reste à dépenser ce mois/, "what is left this month");
  assert.equal(await evaluate("document.querySelectorAll('[data-home-tile=budget] .bk-tile-cards > span').length"), 2, "two cards");
  await shot("home-tile-fr-dark-390", 2200);
  await click("[data-quick-add]");
  await until(() => evaluate("document.querySelectorAll('[data-quick-budget]').length === 3"), "money tiles");
  await shot("quick-add-fr-dark-390");
  await click("[data-quick-budget=income]");
  await until(() => evaluate("location.pathname === '/budget' && document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'income'"), "income sheet from the + menu");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-budget-sheet]') && location.search === ''"), "sheet closed and address cleaned");

  // Profile > My modules, on.
  await go("/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-budget-switch]').getAttribute('aria-checked')"), "true");
  await shot("modules-on-fr-dark-390");

  // Off: the Budget pages send to My modules; the switch opens the activation sheet.
  tables.budget_settings[0].enabled = false;
  await go("/budget", "/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-budget-switch]').getAttribute('aria-checked')"), "false", "off");
  assert.ok(!(await evaluate("!!document.querySelector('a[href=\"/budget\"]')")), "no Budget link when off");
  await click("[data-budget-switch]");
  await until(() => evaluate("!!document.querySelector('[data-budget-activate]')"), "activation sheet");
  await click("[data-budget-main-currency=EUR]");
  await shot("activate-fr-dark-390");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-budget-activate]')"), "activation closed");
  await go("/dashboard");
  assert.ok(!(await evaluate("!!document.querySelector('[data-home-tile=budget]')")), "no home tile when off");
  tables.budget_settings[0].enabled = true;

  // Arabic (right to left) and light, then the desktop with the sidebar link.
  profile.language = "ar"; profile.theme = "light";
  await size(360); await go("/budget");
  await until(() => evaluate("document.querySelectorAll('[data-budget-slot]').length === 4"), "arabic wallet");
  await noOverflow("wallet ar 360");
  await shot("wallet-ar-light-360", 2000);
  await go("/budget/mois");
  await until(() => evaluate("document.querySelectorAll('[data-budget-limit-row]').length === 3"), "arabic month");
  await noOverflow("month ar 360");
  await shot("month-ar-light-360", 1500);
  profile.language = "fr";
  await size(320); await go("/budget");
  await noOverflow("wallet 320");
  await size(1440); await go("/budget");
  assert.ok(await evaluate("[...document.querySelectorAll('aside a[href=\"/budget\"]')].some((link) => link.getClientRects().length)"), "sidebar link on desktop");
  await click(`[data-budget-slot="${savings}"]`);
  await until(() => evaluate(`!!document.querySelector('[data-budget-panel="${savings}"]')`), "desktop card open");
  await shot("open-card-fr-light-1440", 1100);
  profile.theme = "light";
  await size(390);
}
