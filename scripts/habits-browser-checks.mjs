import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Habits page, Edge headless against the fixture mock: one habit of each kind, a flexible
 * one, a paused one and three weeks of history. The lists are read-only; on a habit's own page
 * days are ticked for real, on the fixture tables, then put back.
 */
export async function checkHabits({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort, setFixture }) {
  const result = results.habits = { cases: [], screenshots: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route); };
  const shot = async (name) => {
    await pause(300);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `habits-${name}.webp`));
    result.screenshots.push(`habits-${name}.webp`);
  };
  const noOverflow = async (context) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `No horizontal overflow (${context})`);
  const tab = async (id) => {
    await evaluate(`document.querySelector('[data-habits-tab=${id}]').click()`);
    await until(() => evaluate(`document.querySelector('[data-habits-tab=${id}]').getAttribute('aria-selected') === 'true'`), `${id} tab`);
  };
  // Escaped for use inside single-quoted strings evaluated in the page.
  const card = (name) => `[data-habit-card=${JSON.stringify(name)}]`.replace(/'/g, "\\'");

  // Visual matrix of the Today tab.
  for (const [language, theme, width] of [["fr", "dark", 375], ["fr", "light", 320], ["ar", "dark", 390], ["en", "light", 1440]]) {
    profile.language = language; profile.theme = theme;
    await size(width); await go("/habits");
    await until(() => evaluate("!!document.querySelector('[data-habits-summary]') && document.querySelectorAll('[data-habit-card]').length >= 3"), "habits rendered");
    await noOverflow(`${language}/${theme}/${width}`);
    await shot(`today-${language}-${theme}-${width}`);
    result.cases.push({ language, theme, width });
  }

  profile.language = "fr"; profile.theme = "dark";
  await size(375); await go("/habits");
  await until(() => evaluate("!!document.querySelector('[data-habits-summary]')"), "today tab");
  assert.ok(!(await evaluate("document.body.innerText.includes('Moments du jour')")), "the day moments block is gone");
  assert.ok(await evaluate("!!document.querySelector('[data-habits-moment=morning]')"), "habits grouped by moment");
  assert.ok(await evaluate("!!document.querySelector('[data-habits-review]')"), "last week's review");

  // One card per kind.
  assert.ok(await evaluate(`document.querySelector('${card("Méditer 10 min")}').innerText.includes('07:00')`), "reminder time on the card");
  assert.ok(await evaluate(`!!document.querySelector('${card("Méditer 10 min")} [data-habit-toggle]')`), "a yes/no habit has its button");
  assert.ok(await evaluate(`document.querySelector('${card("Boire de l'eau")}').innerText.includes('5') && !!document.querySelector('${card("Boire de l'eau")} [data-habit-counter]')`), "the counted habit shows 5 of 8");
  assert.ok(await evaluate(`document.querySelector('${card("Boire de l'eau")}').innerText.includes('Auto · Repas')`), "water is checked from Meals");
  assert.ok(await evaluate(`document.querySelector('${card("Pas de cigarette")} [data-habit-avoid]').innerText.includes('jours sans')`), "the habit to avoid counts days without");
  assert.ok(await evaluate(`!!document.querySelector('${card("Pas de cigarette")} [data-habit-streak]')`), "streak on the card");
  assert.ok(!(await evaluate(`!!document.querySelector('${card("Méditer 10 min")} [data-habit-streak]')`)), "a missed yesterday breaks the streak");
  await shot("cards-fr-dark-375");

  // Catching up yesterday, with the week's joker offered (only when yesterday is in this week's row).
  const yesterday = await evaluate("(() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()");
  const inRow = await evaluate(`!!document.querySelector('${card("Méditer 10 min")} button[data-habit-day="${yesterday}"]')`);
  if (inRow) {
    assert.equal(await evaluate(`document.querySelector('${card("Méditer 10 min")} [data-habit-day="${yesterday}"]').dataset.state`), "missed", "yesterday is missed");
    await evaluate(`document.querySelector('${card("Méditer 10 min")} button[data-habit-day="${yesterday}"]').scrollIntoView({ block: 'center' })`);
    await evaluate(`document.querySelector('${card("Méditer 10 min")} button[data-habit-day="${yesterday}"]').click()`);
    await until(() => evaluate(`!!document.querySelector('${card("Méditer 10 min")} [data-habit-popover] [data-habit-catch-up]')`), "catch-up offered");
    assert.ok(await evaluate(`!!document.querySelector('${card("Méditer 10 min")} [data-habit-joker]')`), "joker offered");
    await shot("catch-up-fr-dark-375");
    result.catchUpChecked = true;
  }

  // The sheet: new habit from an idea, and editing an existing one. Nothing is submitted.
  await evaluate("window.scrollTo(0, 0); document.querySelector('[data-habit-new]').click()");
  await until(() => evaluate("!!document.querySelector('[data-habit-sheet]')"), "new habit sheet");
  await evaluate("document.querySelector('[data-habit-idea=noSmoking]').click()");
  await until(() => evaluate("document.querySelector('[data-habit-sheet] [data-habit-kind=avoid]').getAttribute('aria-checked') === 'true' && document.querySelector('[data-habit-name]').value === 'Pas de cigarette'"), "an idea fills the sheet");
  await evaluate("document.querySelector('[data-habit-sheet] [data-habit-kind=count]').click()");
  await until(() => evaluate("!!document.querySelector('[data-habit-goal]') && document.querySelector('[data-habit-preview]').innerText.includes('/')"), "counted type shows its goal");
  await noOverflow("sheet");
  await shot("sheet-new-fr-dark-375");
  await evaluate("document.querySelector('[data-habit-sheet] button[aria-label=Fermer]').click()");
  await until(() => evaluate("!document.querySelector('[data-habit-sheet]')"), "sheet closes");
  await evaluate(`document.querySelector('${card("Méditer 10 min")} [data-habit-edit]').click()`);
  await until(() => evaluate("document.querySelector('[data-habit-name]')?.value === 'Méditer 10 min'"), "edit sheet prefilled");
  assert.equal(await evaluate("document.querySelector('[data-habit-sheet] [data-habit-kind=check]').getAttribute('aria-checked')"), "true");
  await shot("sheet-edit-fr-dark-375");
  await evaluate("document.querySelector('[data-habit-sheet] button[aria-label=Fermer]').click()");
  await until(() => evaluate("!document.querySelector('[data-habit-sheet]')"), "edit sheet closes");

  // Progress.
  await tab("progress");
  await until(() => evaluate("!!document.querySelector('[data-habits-progress] [data-habits-month]')"), "progress tab");
  assert.ok(await evaluate("!!document.querySelector('[data-habit-badge=streak7][data-earned]')"), "7-day badge earned");
  assert.equal(await evaluate("document.querySelectorAll('[data-habits-row]').length"), 5, "a row per active habit");
  const seen = (selector) => evaluate(`document.querySelector('${selector}')?.innerText ?? ""`);
  const marks = () => evaluate("document.querySelectorAll('[data-habits-marks] > span').length");
  const pickedMark = () => evaluate("document.querySelector('[data-habits-marks]').dataset.picked ?? null");
  const mouse = (type, x, y, buttons = 1) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
  const middleOf = (i) => evaluate(`(() => { const s = document.querySelector('[data-habits-marks]'); s.scrollIntoView({ block: 'center' }); const r = s.children[${i}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const tapMark = async (i) => { const [x, y] = await middleOf(i); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y, 0); };
  assert.equal(await marks(), 30, "a mark per day");
  // The rate above the marks is the one they add up to, and each part keeps a readable text.
  assert.ok(!/habits\.|undefined|NaN|\{/.test(await seen("[data-habits-progress]")), "no missing text");
  const total = await seen("[data-habits-say]");
  await tapMark(20);
  await until(async () => (await pickedMark()) === "20", "a tap opens a day");
  assert.notEqual(await seen("[data-habits-say]"), total, "that day's detail");
  await shot("progress-day-fr-dark-375");
  await tapMark(20);
  await until(async () => (await pickedMark()) === null, "a second tap closes it");
  assert.equal(await seen("[data-habits-say]"), total);
  // Sliding from one mark to another, then the keyboard.
  const [from, target] = [await middleOf(5), await middleOf(12)];
  await mouse("mousePressed", ...from); await mouse("mouseMoved", from[0] + 20, from[1]); await mouse("mouseMoved", ...target); await mouse("mouseReleased", ...target, 0);
  await until(async () => (await pickedMark()) === "12", "sliding follows the finger");
  await evaluate("(() => { const s = document.querySelector('[data-habits-marks]'); s.focus(); s.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); })()");
  await until(async () => (await pickedMark()) === "11", "the arrows move too");
  assert.equal(await evaluate("document.querySelector('[data-habits-marks]').getAttribute('aria-valuenow')"), "11");
  for (const [period, count] of [[365, 12], [7, 7]]) {
    await evaluate(`document.querySelector('[data-habits-period="${period}"]').click()`);
    await until(async () => (await marks()) === count, `${period} days: ${count} marks`);
    assert.equal(await evaluate(`document.querySelector('[data-habits-period="${period}"]').getAttribute('aria-pressed')`), "true", "period switches");
    await noOverflow(`progress ${period}`);
    await pause(900);
    await shot(`progress-${period}-fr-dark-375`);
  }
  // The month answers: tap a day, its habits show.
  const dayBefore = await evaluate("document.querySelector('[data-habits-day]').dataset.habitsDay");
  await evaluate("document.querySelector('[data-habits-month-prev]').click()");
  await until(async () => (await evaluate("document.querySelector('[data-habits-day]').dataset.habitsDay")) !== dayBefore, "the month before opens on its last day");
  const tapped = await evaluate("(() => { const b = document.querySelector('[data-habits-month] button[data-day]:not([aria-pressed=true])'); b.click(); return b.dataset.day; })()");
  await until(async () => (await evaluate("document.querySelector('[data-habits-day]').dataset.habitsDay")) === tapped, "the tapped day opens");
  assert.ok(await evaluate("document.querySelectorAll('[data-habits-day] li').length > 0"), "with its habits");
  await evaluate("document.querySelector('[data-habits-month-next]').click()");

  // Every part, in the other languages, themes and widths.
  for (const [language, theme, width] of [["fr", "dark", 375], ["ar", "light", 320], ["en", "light", 390], ["fr", "light", 1440]]) {
    profile.language = language; profile.theme = theme;
    await size(width); await go("/habits");
    await until(() => evaluate("(() => { const b = document.querySelector('[data-habits-tab=progress]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "tabs ready");
    await tab("progress");
    await until(() => evaluate("!!document.querySelector('[data-habits-progress] [data-habits-month]')"), "progress tab");
    assert.ok(!/habits\.|undefined|NaN|\{/.test(await seen("[data-habits-progress]")), `no missing text (${language})`);
    await noOverflow(`progress ${language}/${theme}/${width}`);
    // A percentage wider than its bar, a badge name cut: measured, not guessed.
    assert.deepEqual(await evaluate("[...document.querySelectorAll('.hp-week b, .hp-medals li, .hp-facts > div, .hp-rate')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className + ' ' + e.textContent)"), [], `everything fits (${language}/${width})`);
    await pause(1000);
    await shot(`progress-${language}-${theme}-${width}`);
    for (const block of width < 768 ? ["#habits-per-habit", "#habits-month", "#habits-weekdays", "#habits-mood", "#habits-badges"] : ["#habits-weekdays"]) {
      await evaluate(`document.querySelector('${block}').scrollIntoView({ block: 'start' }); scrollBy(0, -80)`);
      await pause(1100);
      await shot(`progress-${block.slice(8)}-${language}-${theme}-${width}`);
    }
  }
  profile.language = "fr"; profile.theme = "dark";
  await size(375); await go("/habits");
  await until(() => evaluate("(() => { const b = document.querySelector('[data-habits-tab=manage]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "tabs ready again");

  // Manage.
  await tab("manage");
  await until(() => evaluate("!!document.querySelector('[data-habits-manage]')"), "manage tab");
  assert.ok(await evaluate("document.querySelector('[data-habit-paused=\"Douche froide\"]').innerText.includes('En pause depuis 9 j')"), "paused habit with its date");
  assert.ok(!(await evaluate("!!document.querySelector('[data-habit-idea-card=water]')")), "ideas already in use are hidden");
  await noOverflow("manage");
  await shot("manage-fr-dark-375");

  // One habit's page.
  const saved = structuredClone({ habits: tables.habits, habit_logs: tables.habit_logs });
  const [meditate, water, smoke, run, read, shower] = tables.habits.map((habit) => habit.id);
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  const has = (selector) => evaluate(`!!document.querySelector('${selector}')`);
  const text = (selector) => evaluate(`document.querySelector('${selector}')?.innerText ?? ""`);
  const press = (selector) => evaluate(`document.querySelector('${selector}').click()`);
  const streak = () => evaluate("Number(document.querySelector('[data-habit-streak]').dataset.habitStreak)");
  const logOf = (habit, date) => tables.habit_logs.find((log) => log.habit_id === habit && log.log_date === date);
  const open = async (id) => {
    await go(`/habits/${id}`);
    await until(() => evaluate("(() => { const b = document.querySelector('[data-habit-detail] [data-habit-menu]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "habit page ready");
    assert.ok(!/habits\.(detail|v2)\./.test(await text("[data-habit-detail]")), "no missing text");
  };
  const view = (selector) => evaluate(`document.querySelector('${selector}').scrollIntoView({ block: 'center' })`);

  for (const [language, theme, width, id] of [["ar", "light", 320, meditate], ["en", "light", 390, run], ["fr", "dark", 1440, water], ["en", "dark", 390, smoke], ["fr", "light", 390, read]]) {
    profile.language = language; profile.theme = theme;
    await size(width); await open(id);
    await noOverflow(`detail ${language}/${theme}/${width}`);
    await pause(1500);
    await shot(`detail-${language}-${theme}-${width}`);
    if (width < 768) {
      for (const block of ["[data-habit-month]", "[data-habit-weekdays]"]) { await view(block); await pause(1200); }
      await noOverflow(`detail below ${language}/${width}`);
      await shot(`detail-below-${language}-${theme}-${width}`);
    }
  }

  profile.language = "fr"; profile.theme = "dark"; await size(390);
  // Yesterday is missed: catching it up joins the runs, then ticking today adds one.
  await open(meditate);
  assert.equal(await streak(), 0, "broken yesterday");
  assert.ok(await has(`[data-habit-dial] [data-day="${day(0)}"][data-state=pending]`), "today is open on the dial");
  if (day(1).slice(0, 7) !== day(0).slice(0, 7)) { await press("[data-habit-month-prev]"); await until(() => has(`button[data-day="${day(1)}"]`), "last month"); }
  await press(`button.hd-day[data-day="${day(1)}"]`);
  await until(() => has("[data-habit-day-on]"), "day opened");
  assert.ok(!(await has("[data-habit-day-note]")), "no note on an empty day: it would check it");
  assert.ok(await has("[data-habit-day-joker]"), "joker offered");
  await view("[data-habit-day-panel]"); await pause(500);
  await shot("detail-day-fr-dark-390");
  await press("[data-habit-day-on]");
  await until(() => logOf(meditate, day(1)), "yesterday saved");
  await until(async () => (await streak()) > 1, "the runs are joined");
  const joined = await streak();
  await until(() => has("[data-habit-day-note]"), "the note opens with the check-in");
  await until(() => evaluate("!document.querySelector('[data-habit-today]').disabled"), "saved");
  await evaluate("scrollTo(0, 0)");
  await press("[data-habit-today]");
  await until(async () => (await streak()) === joined + 1 && (await has("[data-habit-burst]")), "today counts at once, with confetti");
  await pause(350);
  await shot("detail-done-fr-dark-390");
  await until(() => logOf(meditate, day(0)), "today saved");
  await until(() => evaluate("(() => { const b = document.querySelector('[data-habit-today]'); return b.getAttribute('aria-pressed') === 'true' && !b.disabled; })()"), "button done");
  await press("[data-habit-today]");
  await until(async () => !logOf(meditate, day(0)) && (await streak()) === joined, "unticked");

  // The name stays in the bar once scrolled past; a paused habit can be resumed, the menu offers the rest.
  await view("[data-habit-weekdays]");
  await until(() => has(".hd-bar[data-stuck]"), "the bar shows the name");
  assert.ok(await evaluate("(() => { const b = document.querySelector('.hd-bar').getBoundingClientRect(); const h = document.querySelector('.mobile-topbar').getBoundingClientRect(); return Math.abs(b.top - h.bottom) <= 2; })()"), "the bar sits under the app's");
  await press("[data-habit-menu]");
  await until(() => has("[data-habit-menu-open] [data-habit-delete]"), "menu");
  await pause(300); await shot("detail-menu-fr-dark-390");
  await press("[data-habit-menu-open] [data-habit-delete]");
  await until(() => has("[role=alertdialog]"), "deletion asks first");
  await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent === 'Annuler').click()");
  await until(async () => !(await has("[role=alertdialog]")), "cancelled");
  await press("[data-habit-menu]");
  await until(() => has("[data-habit-menu-open] [data-habit-edit]"), "menu again");
  await press("[data-habit-menu-open] [data-habit-edit]");
  await until(() => evaluate("document.querySelector('[data-habit-name]')?.value === 'Méditer 10 min'"), "the sheet edits this habit");
  await press("[data-habit-sheet] button[aria-label=Fermer]");

  // The counter goes up to its goal; the slip ends the run and can be undone.
  await open(water);
  assert.equal(await text("[data-habit-count]"), "5");
  for (const value of [6, 7, 8]) { await press("[data-habit-plus]"); await until(async () => (await text("[data-habit-count]")) === String(value), `${value} glasses`); }
  await until(() => logOf(water, day(0))?.value === 8, "the goal is saved");
  assert.ok(await has("[data-habit-burst]"), "the goal is celebrated");
  await open(smoke);
  const clean = await streak();
  assert.equal(clean, 10);
  await press("[data-habit-today]");
  await until(async () => (await streak()) === 0 && !!logOf(smoke, day(0)), "the slip ends the run");
  await until(() => evaluate("!document.querySelector('[data-habit-today]').disabled"), "slip saved");
  await press("[data-habit-today]");
  await until(async () => (await streak()) === clean && !logOf(smoke, day(0)), "undone");

  // Three times a week: the week's goal instead of badges in days. A paused habit offers to resume.
  await open(run);
  assert.ok((await has("[data-habit-week-goal]")) && !(await has(".hd-track")), "weekly goal, no badges in days");
  await open(shower);
  assert.ok((await text("[data-habit-action]")).includes("Reprendre"), "a paused habit can be resumed");
  await shot("detail-paused-fr-dark-390");
  await press("[data-habit-resume]");
  await until(async () => tables.habits.find((habit) => habit.id === shower).archived === false && (await has("[data-habit-today]")), "resumed, today can be ticked");
  Object.assign(tables, saved);

  // No habit at all.
  setFixture("empty");
  await go("/habits");
  await until(() => evaluate("!!document.querySelector('[data-habits-empty]')"), "empty state");
  await noOverflow("empty");
  await shot("empty-fr-dark-375");
  setFixture("normal");
}
