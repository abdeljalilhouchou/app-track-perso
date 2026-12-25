import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Home page, Edge headless against the habits and meals fixtures (plus the base workout).
 * Under the sky: one thing to do at a time (habit, mood, water, usual meal), each done from the
 * card and undone, what waits for later, the week day by day, then the new account.
 */
export async function checkHome({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, today, output, appPort, setFixture }) {
  const result = results.home = { cases: [], screenshots: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route); };
  const shot = async (name) => {
    await pause(300);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `home-${name}.webp`));
    result.screenshots.push(`home-${name}.webp`);
  };
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, " ").trim() ?? null`);
  const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("missing " + ${JSON.stringify(selector)}); el.click(); })()`);
  const full = async (name) => {
    await pause(900);
    const height = await evaluate("Math.min(4000, document.documentElement.scrollHeight)");
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: await evaluate("innerWidth"), height, scale: 1 } });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `home-${name}.webp`));
    result.screenshots.push(`home-${name}.webp`);
  };
  // The phone's clock: a fixed hour read by Date#getHours while "qa-hour" is set.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { const h = localStorage.getItem('qa-hour'); if (h === null) return; Date.prototype.getHours = function () { return Number(h); }; })()" });
  await go("/dashboard");
  await evaluate("localStorage.setItem('qa-hour', '14')");
  const noOverflow = async (context) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `No horizontal overflow (${context})`);

  for (const [language, theme, width] of [["fr", "dark", 375], ["fr", "light", 320], ["ar", "dark", 390], ["en", "light", 1440]]) {
    profile.language = language; profile.theme = theme;
    await size(width); await go("/dashboard");
    await until(() => evaluate("!!document.querySelector('[data-home-day]') && !!document.querySelector('[data-home-week]')"), "home rendered");
    await noOverflow(`${language}/${theme}/${width}`);
    if (language === "en") assert.ok(await evaluate("/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)/i.test(document.querySelector('[data-home] header').innerText)"), "the date follows the language");
    await full(`${language}-${theme}-${width}`);
    assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-home-now] button, [data-home-now] a, [data-home-side] a, [data-home-week] button')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 43.5).map((el) => el.outerHTML.slice(0, 90))"), [], `targets of 44 px (${language} ${width})`);
    result.cases.push({ language, theme, width });
  }

  profile.language = "fr"; profile.theme = "dark";
  await size(375); await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-home-pct]')"), "day ring");
  assert.ok(await evaluate("/\\d+ %/.test(document.querySelector('[data-home-pct]').textContent)"), "a day percentage");
  assert.ok(await evaluate("document.querySelectorAll('.hm-rows [data-home-action]').length <= 4"), "at most four rows before the ones for later");
  assert.equal(await evaluate("document.querySelectorAll('[data-home-day-of]').length"), 7, "seven days");
  assert.ok(await evaluate("!!document.querySelector('[data-home-level]')"), "level strip");
  assert.ok(!(await evaluate("!!document.querySelector('.recharts-wrapper')")), "no big charts on home any more");
  await shot("top-fr-dark-375");

  // In the afternoon: the run of this moment first, the card does it on the spot, and it can be undone.
  const card = () => evaluate("document.querySelector('[data-home-card]').dataset.homeCard");
  const run = "a1a1a1a1-0000-4000-8000-000000000004";
  const logged = (id) => tables.habit_logs.some((row) => row.habit_id === id && row.log_date === today);
  const counter = () => text("[data-home-day] .sky-counter");
  const before = await counter();
  assert.ok(await has(`[data-home-card=habit] [data-home-habit-done="${run}"]`), "the habit of this moment first");
  assert.ok(!(await evaluate("[...document.querySelectorAll('[data-home-habit-done]')].some((el) => el.dataset.homeHabitDone.endsWith('002'))")), "the water habit is not asked twice");
  await click(`[data-home-card=habit] [data-home-habit-done="${run}"]`);
  await until(async () => logged(run) && await has(`[data-home-undo="${run}"]`) && (await counter()) !== before, "ticked, and the ring follows");
  await click(`[data-home-undo="${run}"]`);
  await until(async () => !logged(run) && await has(`[data-home-card=habit] [data-home-habit-done="${run}"]`) && (await counter()) === before, "unticked");
  // Later: the next one comes, and it waits its turn.
  await click("[data-home-later]");
  await until(async () => !(await has(`[data-home-card] [data-home-habit-done="${run}"]`)), "put off");

  // The mood, in one tap.
  await click("[data-home-action=mood] button");
  await until(async () => await card() === "mood" && await has("[data-home-mood]"), "mood card");
  await shot("mood-fr-dark-375");
  await click('[data-home-mood="4"]');
  await until(async () => tables.mood_entries.some((row) => row.entry_date === today && row.mood_score === 4) && await has("[data-home-chip=mood]"), "mood saved");

  // Water: a glass, then the card stays open.
  await click("[data-home-action=water] button");
  await until(async () => await card() === "water" && await has("[data-home-water]"), "water card");
  const glasses = () => tables.water_logs?.find((row) => row.entry_date === today)?.ml ?? 0;
  const drunk = glasses();
  await click('[data-home-water="250"]');
  await until(async () => glasses() === drunk + 250 && await card() === "water", "a glass more");
  await shot("water-fr-dark-375");

  // Dinner: the plate eaten most often is offered, and copied as it was.
  const dinners = () => tables.meal_entries.filter((row) => row.entry_date === today && row.meal_type === "diner").length;
  await evaluate("localStorage.setItem('qa-hour', '19')");
  await go("/dashboard");
  await until(async () => await has("[data-home-now]"), "evening");
  await evaluate("document.querySelector('[data-home-more][aria-expanded=false]')?.click()");
  await until(async () => await has("[data-home-action=meal]") || await card() === "meal", "dinner asked");
  await evaluate("document.querySelector('[data-home-action=meal] button')?.click()");
  await until(() => has("[data-home-plate]"), "usual plates");
  assert.match(await text("[data-home-plate]"), /Poulet.*kcal/, "the most frequent dinner");
  await evaluate("document.querySelector('[data-home-now]').scrollIntoView({ block: 'start' })");
  await shot("meal-fr-dark-375");
  assert.equal(dinners(), 0);
  await click("[data-home-plate]");
  await until(async () => dinners() === 1 && await card() !== "meal", "dinner logged");
  await evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Annuler').click()");
  await until(() => dinners() === 0, "dinner taken back");
  await full("evening-fr-dark-375");

  // The week: a day tells what it was made of.
  await evaluate("document.querySelectorAll('[data-home-day-of]')[0].click()");
  await until(async () => /^Lundi : .+\.$/.test(await text("[data-home-week-line]")), "Monday's line");
  await evaluate("localStorage.setItem('qa-hour', '9')");
  await go("/dashboard");
  await until(() => has("[data-home-more]"), "morning");
  await full("morning-fr-dark-375");
  await evaluate("localStorage.removeItem('qa-hour')");

  // Floating menu: the "+" opens the quick add, Escape closes it.
  await evaluate("document.querySelector('[data-quick-add]').click()");
  await until(() => evaluate("!!document.querySelector('[data-quick-add-panel]')"), "quick add opens");
  assert.equal(await evaluate("document.querySelectorAll('[data-quick-add-panel] a, [data-quick-add-panel] button').length"), 6, "night, mood, food, water, workout and habits");
  await shot("quick-add-fr-dark-375");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-quick-add-panel]')"), "quick add closes");
  // "My night" from the quick add: the sheet works out the time asleep.
  await evaluate("document.querySelector('[data-quick-add]').click()");
  await until(() => evaluate("!!document.querySelector('[data-quick-sleep]')"), "night tile");
  await evaluate("document.querySelector('[data-quick-sleep]').click()");
  await until(() => evaluate("!!document.querySelector('[data-sleep-sheet]')"), "sleep sheet opens");
  assert.ok(await evaluate("document.querySelector('[data-sleep-total]').textContent.includes(' h ')"), "time asleep shown");
  await shot("sleep-sheet-fr-dark-375");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-sleep-sheet]')"), "sleep sheet closes");
  await go("/sommeil");
  await until(() => evaluate("!!document.querySelector('[data-sleep-page]')"), "sleep page");
  assert.ok(await evaluate("document.querySelector('[data-sleep-last]').innerText.includes('7 h 25')"), "last night");
  assert.equal(await evaluate("document.querySelectorAll('[data-sleep-bar]').length"), 7, "seven nights");
  assert.ok(await evaluate("document.querySelector('[data-sleep-links]').innerText.includes('Humeur')"), "mood link shown with enough nights");
  await shot("sleep-page-fr-dark-375");
  await go("/dashboard");
  await evaluate("document.querySelector('[data-home-week]').scrollIntoView({ block: 'start' })");
  await shot("week-fr-dark-375");

  // A brand new account.
  setFixture("empty");
  await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-home-start]')"), "getting started");
  assert.ok(!(await evaluate("!!document.querySelector('[data-home-day]')")), "no day ring before any data");
  assert.equal(await evaluate("document.querySelectorAll('[data-first-step]').length"), 6, "the whole list of first steps");
  assert.ok(!(await has("[data-home-now]")) && !(await has("[data-home-week]")), "nothing to do nor to look back on yet");
  assert.ok(await evaluate("document.querySelector('.sky-scene').getBoundingClientRect().bottom <= document.querySelector('[data-home-start]').getBoundingClientRect().top"), "the sky does not cover the first steps");
  await noOverflow("new account");
  await shot("new-fr-dark-375");
  setFixture("normal");
}
