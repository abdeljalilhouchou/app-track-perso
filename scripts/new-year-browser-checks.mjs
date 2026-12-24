import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The New Year message on 2 January (the clock is moved, see qa-clock.mjs), Edge headless against
 * the habits fixture: shown once, closing carries on, a fresh start resets the streaks but keeps
 * the history, the setting undoes it, one habit can carry on alone, and a new account is only wished a happy new year.
 */
export async function checkNewYear({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort }) {
  const result = results.newYear = { screenshots: [] };
  const year = new Date().getFullYear();
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route); };
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const opens = () => until(() => has("[data-new-year]"), "New Year message", 20000);
  const closes = () => until(async () => !(await has("[data-new-year]")), "message closed", 20000);
  const saved = (check, label) => until(async () => check(), label, 20000);
  const size = (width) => send("Emulation.setDeviceMetricsOverride", { width, height: width < 768 ? 844 : 1000, deviceScaleFactor: 1, mobile: width < 768 });
  const shot = async (name) => {
    await pause(1600);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `new-year-${name}.webp`));
    result.screenshots.push(`new-year-${name}.webp`);
  };
  // Measured once the entrance is over.
  const fits = async (label) => { await pause(500); assert.ok(await evaluate("(() => { const b = document.querySelector('[data-new-year]'); const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })()"), `the message fits: ${label}`); };

  // Every language, theme and width: nothing cut, nothing missing.
  for (const [language, theme, width] of [["fr", "dark", 390], ["ar", "light", 320], ["en", "light", 1440]]) {
    Object.assign(profile, { language, theme, new_year_seen: null });
    await size(width); await go("/dashboard"); await opens();
    await fits(`${language} ${width}`);
    assert.ok((await text("#new-year-title")).includes(String(year)), "names the year");
    assert.ok(!(await text("[data-new-year]")).includes("newYear."), "no missing text");
    await shot(`${language}-${theme}-${width}`);
  }

  // Escape carries on, and the message does not come back.
  Object.assign(profile, { language: "fr", theme: "dark", new_year_seen: null });
  await size(390); await go("/dashboard"); await opens();
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-new-year-figure]')].map((f) => f.dataset.newYearFigure)"), ["checks", "streak", "meals", "mood"], "last year's figures");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await closes();
  await saved(() => profile.new_year_seen === year, "answer saved");
  assert.equal(profile.fresh_start_on, null, "carrying on changes nothing");
  await go("/dashboard"); await pause(1500);
  assert.ok(!(await has("[data-new-year]")), "once a year");

  // The calendar goes back to December.
  const progress = async () => {
    await go("/habits");
    await until(() => evaluate("(() => { const b = document.querySelector('[data-habits-tab=progress]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "tabs ready", 20000);
    await click("[data-habits-tab=progress]");
    await until(() => has("[data-habits-progress]"), "progress", 20000);
  };
  await progress();
  assert.ok(!(await has("[data-habits-since]")), "the whole history counts");
  assert.ok(await evaluate("document.querySelector('[data-habits-month-next]').disabled"), "no future month");
  const rateBefore = await text("[data-habits-stat=rate]");
  const badgesBefore = await evaluate("[...document.querySelectorAll('[data-habit-badge][data-earned]')].map((b) => b.dataset.habitBadge)");
  await click("[data-habits-month-prev]");
  await until(async () => (await text("#habits-month")).includes(String(year - 1)), "December", 10000);
  const december = await evaluate("document.querySelector('[data-habits-month]').innerHTML");
  await evaluate("document.querySelector('[data-habits-month]').scrollIntoView({ block: 'center' })");
  await shot("december-fr-dark-390");

  // Meals and mood before the fresh start.
  const moodFigures = async () => { await go("/humeur"); return evaluate("[...document.querySelectorAll('[data-mood-stat]')].map((s) => s.textContent)"); };
  const openReview = async () => {
    await go("/nutrition");
    await until(() => evaluate("(() => { const b = document.querySelector('[data-nutrition-tabs] [role=tab]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "meal tabs ready", 20000);
    await evaluate("[...document.querySelectorAll('[data-nutrition-tabs] [role=tab]')][2].click()");
    await until(() => has("[data-nutrition-review]"), "meal review", 20000);
  };
  const reviewText = () => evaluate("document.querySelector('[data-nutrition-review]').innerText");
  const moodBefore = await moodFigures();
  await openReview();
  const mealsBefore = await reviewText();
  assert.ok(!(await has("[data-nutrition-since]")), "the meals count their whole history");

  // A fresh start: streaks from 1 January, December untouched.
  const logs = JSON.stringify(tables.habit_logs);
  profile.new_year_seen = null;
  await go("/dashboard"); await opens();
  await click("[data-new-year-fresh]");
  await closes();
  assert.deepEqual([profile.new_year_seen, profile.fresh_start_on], [year, `${year}-01-01`]);
  await progress();
  assert.ok((await text("[data-habits-since]")).includes(String(year)), "says since when it counts");
  assert.notEqual(await text("[data-habits-stat=rate]"), rateBefore, "the figures start again");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-habit-badge][data-earned]')].map((b) => b.dataset.habitBadge)"), badgesBefore, "badges stay");
  await shot("fresh-fr-dark-390");
  await click("[data-habits-month-prev]");
  await until(async () => (await text("#habits-month")).includes(String(year - 1)), "December again", 10000);
  assert.equal(await evaluate("document.querySelector('[data-habits-month]').innerHTML"), december, "December is untouched");
  assert.equal(JSON.stringify(tables.habit_logs), logs, "no check-in changed");

  // Meals and mood start again too; the mood journal keeps December.
  const moodAfter = await moodFigures();
  assert.ok(await has("[data-mood-since]"), "mood says since when it counts");
  assert.notDeepEqual(moodAfter, moodBefore, "the mood averages start again");
  assert.ok(moodAfter[3].includes("2"), "out of the two days of the year");
  assert.ok(await has("[data-mood-journal]"), "the journal is still there");
  await evaluate("document.querySelector('[data-mood-since]').scrollIntoView({ block: 'center' })");
  await shot("mood-fresh-fr-dark-390");
  await openReview();
  assert.ok(await has("[data-nutrition-since]"), "meals say since when they count");
  assert.notEqual(await reviewText(), mealsBefore, "the meal averages start again");
  await shot("meals-fresh-fr-dark-390");

  // Changing one's mind in the settings.
  await go("/profil/parametres");
  const button = "[data-fresh-start-switch]";
  await until(() => evaluate(`(() => { const b = document.querySelector('${button}'); return !!b && !b.disabled && b.getAttribute('aria-checked') === 'true' && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()`), "setting on", 20000);
  await evaluate(`document.querySelector('${button}').scrollIntoView({ block: 'center' })`);
  await shot("setting-fr-dark-390");
  await click(button);
  await until(() => evaluate(`document.querySelector('${button}').getAttribute('aria-checked') === 'false'`), "setting off", 20000);
  assert.equal(profile.fresh_start_on, null);
  await progress();
  assert.equal(await text("[data-habits-stat=rate]"), rateBefore, "the figures are back");
  assert.deepEqual(await moodFigures(), moodBefore, "mood is back");
  await openReview();
  assert.equal(await reviewText(), mealsBefore, "meals are back");

  // Habit by habit: no cigarette carries on, the rest starts afresh.
  const smoke = tables.habits[2].id;
  const choice = (key) => `[data-fresh-start-choice="${key}"]`;
  const states = () => evaluate("Object.fromEntries([...document.querySelectorAll('[data-fresh-start-choice]')].map((b) => [b.dataset.freshStartChoice, b.getAttribute('aria-checked') === 'true']))");
  const isOn = (key) => until(async () => (await states())[key] === true, `${key} carries on`, 10000);
  for (const [language, theme, width] of [["ar", "light", 320], ["en", "dark", 1440], ["fr", "dark", 390]]) {
    Object.assign(profile, { language, theme, new_year_seen: null });
    await size(width); await go("/dashboard"); await opens();
    await click("[data-new-year-choose]");
    await until(() => has("[data-new-year-choosing]"), "the list", 10000);
    await fits(`choosing ${language} ${width}`);
    assert.ok(!(await text("[data-new-year]")).includes("newYear."), "no missing text in the list");
    assert.ok(await evaluate("(() => { const l = document.querySelector('[data-fresh-start-choices]'); return l.scrollWidth <= l.clientWidth + 1; })()"), "the list fits");
    await shot(`choose-${language}-${theme}-${width}`);
  }
  const keys = [...tables.habits.filter((habit) => !habit.archived).map((habit) => habit.id), "nutrition", "humeur"];
  assert.deepEqual(await states(), Object.fromEntries(keys.map((key) => [key, false])), "active habits, meals and mood; nothing carries on yet");
  // Escape goes back to the question: it is not an answer.
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => has("[data-new-year-fresh]"), "back to the question", 10000);
  assert.equal(profile.new_year_seen, null, "nothing answered");
  await click("[data-new-year-choose]");
  await until(() => has(choice(smoke)), "the list again", 10000);
  await click(choice(smoke)); await isOn(smoke);
  await click("[data-new-year-save]");
  await closes();
  const shower = tables.habits[5].id;
  assert.deepEqual([profile.new_year_seen, profile.fresh_start_on, profile.fresh_start_kept], [year, `${year}-01-01`, { [smoke]: null, [shower]: null }], "the paused habit was not asked about");
  assert.equal(JSON.stringify(tables.habit_logs), logs, "no check-in changed by the choice");
  await progress();
  const since = await text("[data-habits-since]");
  assert.ok(since.includes(tables.habits[0].name) && !since.includes(tables.habits[2].name), "names what started afresh");
  await shot("partial-fr-dark-390");
  const detailStreak = async (id) => { await go(`/habits/${id}`); await until(() => has("[data-habit-detail]"), "habit page", 20000); return evaluate("document.querySelector('[data-habit-streak]').dataset.habitStreak + '|' + document.querySelector('[data-habit-facts]').textContent"); };
  const streaks = [await detailStreak(smoke), await detailStreak(tables.habits[0].id)];
  await go("/humeur"); assert.ok(await has("[data-mood-since]"), "mood started afresh");

  // The settings show the same choice and change it: mood carries on again.
  await go("/profil/parametres");
  await until(() => evaluate("(() => { const b = document.querySelector('[data-fresh-start-choose]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "choose button ready", 20000);
  assert.ok((await text("[data-fresh-start-text]")).includes(tables.habits[0].name), "the setting names them too");
  await click("[data-fresh-start-choose]");
  await until(() => has(choice("humeur")), "the list in the settings", 10000);
  assert.deepEqual(await states(), Object.fromEntries(keys.map((key) => [key, key === smoke])), "the settings show the choice made");
  await click(choice("humeur")); await isOn("humeur");
  await evaluate("document.querySelector('[data-fresh-start-choices]').scrollIntoView({ block: 'center' })");
  await shot("setting-choices-fr-dark-390");
  await until(() => evaluate("!document.querySelector('[data-fresh-start-save]').disabled"), "online", 10000);
  await click("[data-fresh-start-save]");
  await until(async () => !(await has("[data-fresh-start-choices]")), "choices saved", 20000);
  assert.deepEqual([profile.fresh_start_on, profile.fresh_start_kept], [`${year}-01-01`, { [smoke]: null, [shower]: null, humeur: null }]);
  assert.deepEqual(await moodFigures(), moodBefore, "mood counts everything again");
  assert.ok(!(await has("[data-mood-since]")));
  await openReview();
  assert.ok(await has("[data-nutrition-since]"), "meals still started afresh");

  // Before migration 0042: no list, and a fresh start for everything still works.
  delete profile.fresh_start_kept;
  Object.assign(profile, { fresh_start_on: null, new_year_seen: null });
  const whole = [await detailStreak(smoke), await detailStreak(tables.habits[0].id)];
  assert.equal(streaks[0], whole[0], "no cigarette kept its streak");
  assert.notEqual(streaks[1], whole[1], "meditation counts from 1 January");
  await go("/dashboard"); await opens();
  assert.ok(!(await has("[data-new-year-choose]")), "no list before the migration");
  await click("[data-new-year-fresh]");
  await closes();
  assert.deepEqual([profile.new_year_seen, profile.fresh_start_on, "fresh_start_kept" in profile], [year, `${year}-01-01`, false]);
  Object.assign(profile, { fresh_start_on: null, fresh_start_kept: {} });
  result.streaks = { partial: streaks, whole };

  // Nothing last year: only the wish.
  const { habits, meal_entries: meals, mood_entries: moods } = tables;
  Object.assign(tables, { meal_entries: [], mood_entries: [] });
  tables.habits = habits.map((habit) => ({ ...habit, created_at: `${year}-01-01T08:00:00Z` }));
  profile.new_year_seen = null;
  await go("/dashboard"); await opens();
  assert.ok(!(await has("[data-new-year-fresh]")) && !(await has("[data-new-year-recap]")), "no question without a past");
  await shot("new-account-fr-dark-390");
  await click("[data-new-year-continue]");
  await closes();
  await saved(() => profile.new_year_seen === year, "wish seen");
  Object.assign(tables, { habits, meal_entries: meals, mood_entries: moods });
}
