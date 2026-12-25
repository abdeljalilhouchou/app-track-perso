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
  const patches = (table) => requests.filter((request) => request.method === "PATCH" && request.resource === `/rest/v1/${table}`).length;
  const deletes = (table) => requests.filter((request) => request.method === "DELETE" && request.resource === `/rest/v1/${table}`).length;
  const rect = (selector) => evaluate(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x, y: box.y, w: box.width, h: box.height }; })()`);
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: type === "mouseMoved" ? 0 : 1 });
  const undoButton = "[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Annuler')";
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
  await until(() => evaluate("document.querySelectorAll('[data-budget-movement]').length === 6"), "six movements on the current account (the streaming one paid today)");
  assert.ok(await evaluate("!!document.querySelector('.bk-line')"), "balance line drawn");
  await noOverflow("account 390");
  await shot("account-fr-dark-390", 1600);

  // A tap on a movement opens it filled in; the kind stays, the change is sent as an update.
  const editId = await evaluate("document.querySelector('[data-budget-row-open]').dataset.budgetRowOpen");
  await click(`[data-budget-row-open="${editId}"]`);
  await until(() => evaluate(`document.querySelector('[data-budget-sheet]')?.dataset.budgetEditing === '${editId}'`), "edit sheet");
  assert.ok(await evaluate("document.querySelector('[data-budget-amount]').value !== ''"), "amount filled in");
  assert.ok(await evaluate("!document.querySelector('[data-budget-sheet] [role=tablist]') && !!document.querySelector('[data-budget-sheet-delete]')"), "kind fixed, delete offered");
  await shot("edit-sheet-fr-dark-390");
  await type("[data-budget-amount]", "199");
  const beforeEdit = patches("budget_transactions");
  await click("[data-budget-save]");
  await until(() => evaluate("!document.querySelector('[data-budget-sheet]')"), "edit sheet closed");
  assert.equal(patches("budget_transactions"), beforeEdit + 1, "update sent once");
  assert.equal(posts("budget_transactions"), 2, "no new movement when editing");
  result.saved.push("edit");

  // A swipe to the left shows Edit / Delete; delete is at once, with "Undo" in the toast.
  const swipeId = await evaluate("[...document.querySelectorAll('[data-budget-row-open]')][1].dataset.budgetRowOpen");
  await evaluate(`document.querySelector('[data-budget-row-open="${swipeId}"]').scrollIntoView({ block: 'center' })`);
  await pause(400);
  const row = await rect(`[data-budget-row-open="${swipeId}"]`);
  const rowY = row.y + row.h / 2, rowX = row.x + row.w - 30;
  await mouse("mousePressed", rowX, rowY);
  for (const dx of [12, 30, 60, 100, 140]) { await mouse("mouseMoved", rowX - dx, rowY); await pause(20); }
  await mouse("mouseReleased", rowX - 140, rowY);
  await until(() => evaluate(`document.querySelector('[data-budget-movement="${swipeId}"] [data-budget-delete-movement]')?.tabIndex === 0`), "row swiped open");
  assert.ok(!(await evaluate("!!document.querySelector('[data-budget-sheet]')")), "a swipe does not open the sheet");
  await shot("swipe-fr-dark-390", 600);
  const beforeDelete = deletes("budget_transactions");
  await click(`[data-budget-movement="${swipeId}"] [data-budget-delete-movement]`);
  await until(() => evaluate(`!!${undoButton}`), "undo offered");
  assert.equal(deletes("budget_transactions"), beforeDelete + 1, "deleted without asking");
  await shot("deleted-undo-fr-dark-390", 500);
  const beforeUndo = posts("budget_transactions");
  await evaluate(`${undoButton}.click()`);
  await until(() => posts("budget_transactions") === beforeUndo + 1, "movement put back");
  result.saved.push("delete-undo");

  // The new-account form with its live card.
  await go("/budget/nouveau-compte");
  await type("[data-budget-name]", "Carte voyage");
  await click("[data-budget-kind-choice=savings]");
  await type("[data-budget-opening]", "3 000");
  await type("[data-budget-last4]", "5521");
  await until(() => evaluate("document.querySelector('[data-budget-account-form] [data-budget-card]')?.textContent.includes('Carte voyage')"), "preview follows");
  assert.ok(await evaluate("document.querySelector('[data-budget-account-form] .bk-card').classList.contains('bk-emerald')"), "savings default to emerald");
  await shot("new-account-fr-dark-390");

  // A card's network, once saved, shows on the card and is still chosen when the form opens again.
  const currentRow = tables.budget_accounts.find((account) => account.id === current);
  await go(`/budget/nouveau-compte?id=${current}`, "/budget/nouveau-compte");
  await click("[data-budget-network=visa]");
  await until(() => evaluate("!!document.querySelector('[data-budget-account-form] .bk-card .bk-network-visa')"), "network on the preview");
  const beforeNetwork = patches("budget_accounts");
  await click("[data-budget-account-save]");
  await until(() => patches("budget_accounts") === beforeNetwork + 1, "network sent");
  currentRow.network = "visa";
  await go("/budget");
  await until(() => evaluate(`!!document.querySelector('[data-budget-slot="${current}"] .bk-network-visa')`), "network on the saved card");
  await shot("card-network-fr-dark-390");
  await go(`/budget/nouveau-compte?id=${current}`, "/budget/nouveau-compte");
  assert.equal(await evaluate("document.querySelector('[data-budget-network=visa]').getAttribute('aria-pressed')"), "true", "network still chosen in the form");
  delete currentRow.network;
  result.saved.push("card-network");

  // ---- Card order: hold a card and drag it to the front, the order sheet, "Bring to front" ----
  await go("/budget");
  await until(() => evaluate("document.querySelectorAll('[data-budget-slot]').length === 4 && !!document.querySelector('[data-budget-stats-entry]')"), "wallet with the statistics entry");
  await evaluate(`document.querySelector('[data-budget-slot="${savings}"]').scrollIntoView({ block: 'center' })`);
  await pause(400);
  const back = await rect(`[data-budget-slot="${savings}"]`);
  const holdX = back.x + back.w / 2, holdY = back.y + 18;
  await mouse("mousePressed", holdX, holdY);
  await pause(450);
  for (const dy of [10, 40, 80, 120, 132]) { await mouse("mouseMoved", holdX, holdY + dy); await pause(40); }
  await until(() => evaluate("!!document.querySelector('.bk-slot.is-lifted')"), "card lifted");
  await shot("card-lifted-fr-dark-390", 250);
  const beforeOrder = patches("budget_accounts");
  await mouse("mouseReleased", holdX, holdY + 132);
  await until(() => evaluate(`document.querySelector('.bk-slot.is-front')?.dataset.budgetSlot === '${savings}'`), "savings card in front");
  await until(() => patches("budget_accounts") === beforeOrder + 4, "order saved");
  assert.ok(!(await evaluate("!!document.querySelector('.bk-pile.is-open')")), "the drop does not open the card");
  await shot("card-front-fr-dark-390", 900);

  await click("[data-budget-reorder]");
  await until(() => evaluate("!!document.querySelector('[data-budget-order]')"), "order sheet");
  assert.equal(await evaluate("document.querySelector('[data-budget-order-row]').dataset.budgetOrderRow"), savings, "front card first in the list");
  await click(`[data-budget-order-down="${savings}"]`);
  assert.equal(await evaluate("document.querySelector('[data-budget-order-row]').dataset.budgetOrderRow"), current, "moved down with the arrow");
  await shot("order-sheet-fr-dark-390", 500);
  await click("[data-budget-order-done]");
  await until(() => patches("budget_accounts") === beforeOrder + 8 && evaluate(`document.querySelector('.bk-slot.is-front')?.dataset.budgetSlot === '${current}'`), "order sheet saved");

  await click(`[data-budget-slot="${euros}"]`);
  await until(() => evaluate("!!document.querySelector('[data-budget-panel-front]')"), "bring to front offered");
  await shot("open-card-front-fr-dark-390", 1000);
  await click("[data-budget-panel-front]");
  await until(async () => patches("budget_accounts") === beforeOrder + 12 && !(await evaluate("!!document.querySelector('[data-budget-panel-front]')")), "brought to front");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate(`!document.querySelector('.bk-pile.is-open') && document.querySelector('.bk-slot.is-front')?.dataset.budgetSlot === '${euros}'`), "euros card in front");
  result.saved.push("card-order");

  // ---- Statistics: the month, six months, trends ----
  await go("/budget/statistiques");
  await until(() => evaluate("document.querySelectorAll('[data-budget-stats-kpi]').length === 4 && !!document.querySelector('[data-budget-stats-donut]')"), "statistics of the month");
  assert.ok(await evaluate("document.querySelectorAll('[data-budget-stats-category]').length >= 4"), "spending by category");
  await noOverflow("stats month 390");
  await shot("stats-month-fr-dark-390", 1800);
  await click("[data-budget-stats-part]");
  await pause(300);
  await click("[data-budget-stats-tab=evolution]");
  await until(() => evaluate("!!document.querySelector('[data-budget-stats-bars]') && !!document.querySelector('[data-budget-stats-worth]')"), "evolution");
  assert.equal(await evaluate("document.querySelectorAll('[data-budget-stats-avg]').length"), 3, "three averages");
  await noOverflow("stats evolution 390");
  await shot("stats-evolution-fr-dark-390", 1800);
  await click("[data-budget-stats-tab=trends]");
  await until(() => evaluate("!!document.querySelector('[data-budget-stats-calendar]') && !!document.querySelector('[data-budget-stats-lead]')"), "trends");
  assert.ok(await evaluate("document.querySelectorAll('[data-budget-stats-day]').length >= 28"), "a cell per day");
  await noOverflow("stats trends 390");
  await shot("stats-trends-fr-dark-390", 1500);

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
  await until(() => evaluate("document.querySelectorAll('[data-budget-limit-row]').length === 3 && !!document.querySelector('[data-budget-month-hero]')"), "three budgets in the month");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-month-stats]')"), "statistics from the month");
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
  await until(() => evaluate("document.querySelectorAll('[data-home-tile=budget]').length === 1"), "one home tile");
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

  // ---- Step 4: fixed expenses, search and export, loans, links, the month's recap ----
  const internet = "22222221-0000-4000-8000-000000000000";
  await go("/budget");
  await until(() => evaluate(`!!document.querySelector('[data-budget-fixed-due="${internet}"]') && document.querySelectorAll('[data-budget-tool]').length === 4`), "fixed due banner and tools");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-search-entry]')"), "search from the wallet");
  await evaluate("document.querySelector('[data-budget-tools]').scrollIntoView({ block: 'center' })");
  await noOverflow("wallet tools 390");
  await shot("wallet-tools-fr-dark-390", 1200);
  await evaluate(`document.querySelector('[data-budget-fixed-due="${internet}"]').scrollIntoView({ block: 'center' })`);
  await shot("wallet-fixed-due-fr-dark-390", 800);

  // The fixed expenses: paid, late, due today, to come; the money really free.
  await go("/budget/fixes");
  await until(() => evaluate("document.querySelectorAll('[data-budget-fixed-row]').length === 4 && !!document.querySelector('[data-budget-fixed-summary]')"), "four fixed expenses");
  assert.equal(await evaluate("document.querySelector('[data-budget-fixed-row=\"22222221-0000-4000-8000-000000000003\"]').dataset.status"), "paid", "streaming paid");
  assert.equal(await evaluate(`document.querySelector('[data-budget-fixed-row="${internet}"]').dataset.status`), "due", "internet due today");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-fixed-free]') && !!document.querySelector('[data-budget-fixed-year]')"), "free to spend and per year");
  await noOverflow("fixed 390");
  await shot("fixed-fr-dark-390", 1800);
  await click(`[data-budget-fixed-pay="${internet}"]`);
  await until(() => evaluate("!!document.querySelector('[data-budget-pay-confirm]')"), "pay sheet");
  assert.equal(await evaluate("document.querySelector('[data-budget-pay-amount]').value.replace(/\\s/g, '')"), "349", "usual amount filled in");
  await shot("fixed-pay-fr-dark-390");
  const beforePay = posts("budget_transactions");
  await click("[data-budget-pay-confirm]");
  await until(() => evaluate("!document.querySelector('[data-budget-pay-confirm]')"), "pay sheet closed");
  assert.equal(posts("budget_transactions"), beforePay + 1, "fixed expense paid once");
  result.saved.push("pay-fixed");
  await click("[data-budget-fixed-new]");
  await until(() => evaluate("!!document.querySelector('[data-budget-fixed-save]')"), "fixed sheet");
  await type("[data-budget-fixed-name]", "Assurance auto");
  // The category chips scroll sideways inside the sheet, up to the last one.
  assert.ok(await evaluate("(() => { const row = document.querySelector('[data-budget-fixed-category]').parentElement; const sheet = document.querySelector('[data-budget-fixed-sheet]'); return row.scrollWidth > row.clientWidth && row.getBoundingClientRect().right <= sheet.getBoundingClientRect().right + 1; })()"), "category row fits the sheet and scrolls");
  await evaluate("document.querySelector('[data-budget-fixed-category]').parentElement.scrollLeft = 10000");
  assert.ok(await evaluate("document.querySelector('[data-budget-fixed-category]').parentElement.scrollLeft > 0"), "category row scrolled");
  await evaluate("document.querySelector('[data-budget-fixed-category=other]').scrollIntoView({ inline: 'nearest', block: 'nearest' })");
  assert.ok(await evaluate("(() => { const chip = document.querySelector('[data-budget-fixed-category=other]').getBoundingClientRect(); const sheet = document.querySelector('[data-budget-fixed-sheet]').getBoundingClientRect(); return chip.right <= sheet.right + 1 && chip.left >= sheet.left - 1; })()"), "last category reachable");
  await click("[data-budget-fixed-category=other]");
  await click("[data-budget-fixed-category=bills]");
  await type("[data-budget-fixed-amount]", "420");
  await click("[data-budget-fixed-day=\"12\"]");
  await click("[data-budget-fixed-mode=auto]");
  await shot("fixed-sheet-fr-dark-390");
  const beforeFixed = posts("budget_income_templates");
  await click("[data-budget-fixed-save]");
  await until(() => evaluate("!document.querySelector('[data-budget-fixed-save]')"), "fixed sheet closed");
  assert.equal(posts("budget_income_templates"), beforeFixed + 1, "fixed expense sent once");
  result.saved.push("fixed");

  // The month shows the fixed expenses card.
  await go("/budget/mois");
  await until(() => evaluate("!!document.querySelector('[data-budget-month-fixed]')"), "fixed card in the month");
  await evaluate("document.querySelector('[data-budget-month-fixed]').scrollIntoView({ block: 'center' })");
  await shot("month-fixed-fr-dark-390", 1200);

  // Search: words are found without accents, highlighted, then exported.
  await go("/budget/recherche");
  await until(() => evaluate("!!document.querySelector('[data-budget-search-input]')"), "search screen");
  await type("[data-budget-search-input]", "livraison");
  await until(() => evaluate("!!document.querySelector('[data-budget-search-count]') && !!document.querySelector('.bk-mark')"), "results highlighted");
  assert.match(await text("[data-budget-search-count]"), /\d+ résultats/, "result count");
  await noOverflow("search 390");
  await shot("search-fr-dark-390", 1200);
  await type("[data-budget-search-input]", "cinema");
  await until(() => evaluate("[...document.querySelectorAll('.bk-mark')].some((mark) => mark.textContent === 'Cinéma')"), "accents ignored");
  await type("[data-budget-search-input]", "zzzz");
  await until(() => evaluate("!!document.querySelector('[data-budget-search-none]')"), "nothing found");
  await type("[data-budget-search-input]", "");
  await evaluate("navigator.canShare = () => false; window.__exported = []; const create = URL.createObjectURL; URL.createObjectURL = (blob) => { window.__exported.push({ type: blob.type, size: blob.size }); return create(blob); }");
  await click("[data-budget-search-export]");
  await until(() => evaluate("!!document.querySelector('[data-budget-export-go]')"), "export sheet");
  await shot("export-fr-dark-390", 1400);
  await click("[data-budget-export-format=csv]");
  await click("[data-budget-export-go]");
  await until(() => evaluate("window.__exported.length === 1 && window.__exported[0].size > 200"), "CSV made on the phone");
  result.saved.push("export-csv");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await pause(400);
  if (await evaluate("!document.querySelector('[data-budget-export-go]')")) await click("[data-budget-search-export]");
  await until(() => evaluate("!!document.querySelector('[data-budget-export-go]')"), "export sheet again");
  await click("[data-budget-export-format=pdf]");
  await click("[data-budget-export-go]");
  await until(() => evaluate("window.__exported.length === 2 && window.__exported[1].type === 'application/pdf'"), "PDF made on the phone", 30000);
  result.saved.push("export-pdf");

  // Loans: what people owe and what is owed, a late one on top, then one loan in detail.
  await go("/budget/prets");
  await until(() => evaluate("document.querySelectorAll('[data-budget-loan-row]').length >= 2 && !!document.querySelector('[data-budget-loans-owed]')"), "loans");
  assert.ok(await evaluate("!!document.querySelector('[data-budget-loan-late]')"), "Karim is late");
  await noOverflow("loans 390");
  await shot("loans-fr-dark-390", 1600);
  await click("[data-budget-loan-new]");
  await until(() => evaluate("!!document.querySelector('[data-budget-loan-save]')"), "loan sheet");
  await type("[data-budget-loan-person]", "Nadia");
  await type("[data-budget-loan-amount]", "300");
  await shot("loan-sheet-fr-dark-390");
  const beforeLoan = posts("budget_loans");
  await click("[data-budget-loan-save]");
  await until(() => evaluate("!document.querySelector('[data-budget-loan-save]')"), "loan sheet closed");
  assert.equal(posts("budget_loans"), beforeLoan + 1, "loan sent once");
  result.saved.push("loan");
  await go("/budget/prets/44444440-0000-4000-8000-000000000000");
  await until(() => evaluate("!!document.querySelector('[data-budget-loan-open]') && document.querySelectorAll('[data-budget-loan-event]').length === 2"), "loan detail");
  await noOverflow("loan 390");
  await shot("loan-fr-dark-390", 1600);
  await click("[data-budget-loan-repay]");
  await until(() => evaluate("!!document.querySelector('[data-budget-repay-save]')"), "repay sheet");
  await type("[data-budget-repay-amount]", "400");
  await shot("repay-fr-dark-390");
  const beforeRepay = posts("budget_loan_payments");
  await click("[data-budget-repay-save]");
  await until(() => evaluate("!document.querySelector('[data-budget-repay-save]')"), "repay sheet closed");
  assert.equal(posts("budget_loan_payments"), beforeRepay + 1, "payment sent once");
  result.saved.push("repay");
  await go("/budget/prets/44444440-0000-4000-8000-000000000002");
  await until(() => evaluate("!!document.querySelector('[data-budget-loan-settled]') || document.querySelector('[data-budget-loan]')?.dataset.settled === 'true'"), "settled loan");
  await shot("loan-settled-fr-dark-390", 1800);

  // Links with Mood, Meals, Sport and Habits.
  await go("/budget/liens");
  await until(() => evaluate("!!document.querySelector('[data-budget-link-mood-text]') && document.querySelectorAll('.bk-vbar').length >= 2"), "mood link");
  await noOverflow("links 390");
  await shot("links-fr-dark-390", 1800);

  // The month's recap, as stories.
  await go("/budget/bilan");
  await until(() => evaluate("document.querySelector('[data-budget-recap]')?.dataset.budgetRecap === 'saved'"), "recap first story");
  await shot("recap-1-fr-dark-390", 1800);
  for (const slide of ["where", "numbers", "end"]) {
    await click("[data-budget-recap-next]");
    await until(() => evaluate(`document.querySelector('[data-budget-recap]')?.dataset.budgetRecap === '${slide}'`), `recap ${slide}`);
    await shot(`recap-${slide}-fr-dark-390`, 1500);
  }
  await noOverflow("recap 390");

  // Arabic and light on the new screens.
  profile.language = "ar"; profile.theme = "light";
  await size(360);
  for (const [route, selector, name] of [["/budget/fixes", "[data-budget-fixed-row]", "fixed"], ["/budget/prets", "[data-budget-loan-row]", "loans"], ["/budget/liens", "[data-budget-link-mood-text]", "links"], ["/budget/recherche", "[data-budget-search-input]", "search"]]) {
    await go(route);
    await until(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), `arabic ${name}`);
    await noOverflow(`${name} ar 360`);
    await shot(`${name}-ar-light-360`, 1600);
  }
  await go("/budget/bilan");
  await until(() => evaluate("!!document.querySelector('[data-budget-recap]')"), "arabic recap");
  await shot("recap-ar-light-360", 1800);
  profile.language = "fr"; profile.theme = "dark";
  await size(390);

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
  await go("/budget/statistiques?vue=evolution", "/budget/statistiques");
  await until(() => evaluate("!!document.querySelector('[data-budget-stats-bars]')"), "arabic evolution");
  await noOverflow("stats ar 360");
  await shot("stats-evolution-ar-light-360", 1800);
  profile.language = "fr";
  await go("/budget/budgets/groceries");
  await until(() => evaluate("!!document.querySelector('[data-budget-limit-hero]')"), "light budget detail");
  await shot("limit-fr-light-360", 1500);
  await go("/budget/statistiques?vue=trends", "/budget/statistiques");
  await until(() => evaluate("!!document.querySelector('[data-budget-stats-calendar]')"), "light trends");
  await shot("stats-trends-fr-light-360", 1500);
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

  // Light: every sheet is light too, its text dark enough to read.
  const lightSheet = async (label) => {
    const colors = await evaluate(`(() => { const sheet = document.querySelector('.budget-sheet'); const style = getComputedStyle(sheet); const heading = sheet.querySelector('h2, legend, .budget-field > span') ?? sheet; return { bg: style.backgroundImage, ink: getComputedStyle(heading).color }; })()`);
    assert.match(colors.bg, /rgb\(255, 255, 255\)/, `light sheet background: ${label}`);
    const [r, g, b] = colors.ink.match(/\d+/g).map(Number);
    assert.ok(r + g + b < 300, `dark text on the light sheet: ${label} (${colors.ink})`);
  };
  await go("/budget");
  await until(() => evaluate("document.querySelectorAll('[data-budget-slot]').length === 4"), "light wallet");
  await click("[data-budget-action=expense]");
  await until(() => evaluate("document.querySelector('[data-budget-sheet]')?.dataset.budgetSheet === 'expense'"), "light expense sheet");
  await type("[data-budget-amount]", "42");
  await click("[data-budget-category=restaurant]");
  await lightSheet("expense");
  await shot("expense-sheet-fr-light-390");
  await go("/budget");
  await until(() => evaluate("document.querySelectorAll('[data-budget-slot]').length === 4"), "light wallet again");
  await click("[data-budget-reorder]");
  await until(() => evaluate("!!document.querySelector('[data-budget-order]')"), "light order sheet");
  await lightSheet("order");
  await shot("order-sheet-fr-light-390", 500);
  await go("/budget/fixes");
  await until(() => evaluate(`!!document.querySelector('[data-budget-fixed-pay="${internet}"]')`), "light fixed");
  await shot("fixed-fr-light-390", 1500);
  await click(`[data-budget-fixed-pay="${internet}"]`);
  await until(() => evaluate("!!document.querySelector('[data-budget-pay-confirm]')"), "light pay sheet");
  await lightSheet("pay");
  await shot("fixed-pay-fr-light-390");
  await go("/budget/fixes");
  await until(() => evaluate("!!document.querySelector('[data-budget-fixed-new]')"), "light fixed again");
  await click("[data-budget-fixed-new]");
  await until(() => evaluate("!!document.querySelector('[data-budget-fixed-save]')"), "light fixed sheet open");
  await click("[data-budget-fixed-category=bills]");
  await until(() => evaluate("!!document.querySelector('[data-budget-fixed-sheet]')"), "light fixed sheet");
  await lightSheet("fixed");
  await shot("fixed-sheet-fr-light-390");
  await go("/budget/prets");
  await until(() => evaluate("!!document.querySelector('[data-budget-loan-new]')"), "light loans");
  await click("[data-budget-loan-new]");
  await until(() => evaluate("!!document.querySelector('[data-budget-loan-save]')"), "light loan sheet");
  await lightSheet("loan");
  await shot("loan-sheet-fr-light-390");
  await go("/budget/recherche");
  await until(() => evaluate("!!document.querySelector('[data-budget-search-export]')"), "light search");
  await click("[data-budget-search-export]");
  await until(() => evaluate("!!document.querySelector('[data-budget-export-go]')"), "light export sheet");
  await lightSheet("export");
  await shot("export-fr-light-390", 1000);
}
