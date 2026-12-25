import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Habits' days off, Edge headless against the fixture mock: the settings page saves for real on the
 * fixture profile, then the day's list, the streak and the calendar follow.
 */
export async function checkDaysOff({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort }) {
  const result = results.daysOff = { screenshots: [] };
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

  const [meditate, , , run, read] = tables.habits.map((habit) => habit.id);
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

  profile.language = "fr"; profile.theme = "dark"; await size(390);

  // ---- Days off: a holiday today, a vacation, a single day ----
  const setValue = (selector, value) => evaluate(`(() => { const input = document.querySelector('${selector}'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const openDaysOff = async () => {
    await go("/habits/jours-off");
    await until(() => evaluate("(() => { const b = document.querySelector('[data-off-habit]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "days off ready");
  };
  // Before migration 0043: said plainly, and habits work as before.
  await go("/habits/jours-off");
  await until(() => has("[data-days-off-schema]"), "needs the migration");
  await go("/habits");
  await until(() => has("[data-habits-summary]"), "habits without days off");
  assert.ok(!(await has("[data-rest-banner]")), "nobody rests");

  profile.days_off = {};
  await go("/habits"); await until(() => evaluate("(() => { const b = document.querySelector('[data-habits-tab=manage]'); return !!b && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()"), "tabs");
  await tab("manage");
  assert.equal(await evaluate("document.querySelector('[data-days-off-link]').getAttribute('href')"), "/habits/jours-off");
  await shot("days-off-link-fr-dark-390");
  await openDaysOff();
  await press(`[data-off-habit="${meditate}"]`);
  await until(() => profile.days_off.rest?.includes(meditate), "the habit rests");
  await press("[data-off-country=FR]");
  await until(() => profile.days_off.country === "FR" && has("[data-off-holiday]"), "French holidays");
  assert.equal(await evaluate("document.querySelectorAll('[data-off-holiday]').length"), 4, "the next four");
  await press("[data-off-all]");
  await until(() => evaluate("document.querySelectorAll('[data-off-holiday]').length >= 11"), "the whole year");
  const holiday = await evaluate("document.querySelector('[data-off-holiday]').dataset.offHoliday");
  await press(`[data-off-holiday="${holiday}"] [role=switch]`);
  await until(() => profile.days_off.skipped?.includes(holiday), "a worked holiday");
  await press("[data-off-country=MA]");
  await until(() => has("[data-off-holiday^=fitr] [data-off-later]"), "Moroccan holidays, the feasts can be moved");
  await press("[data-off-holiday^=fitr] [data-off-later]");
  await until(() => Object.values(profile.days_off.moved ?? {}).includes(1), "moved by a day");
  await press("[data-off-country=none]");
  await until(() => profile.days_off.country === null && !profile.days_off.breaks.length, "no country");

  // A vacation from three days ago to in three days: yesterday, missed until now, no longer breaks the run.
  await press("[data-off-add]");
  await until(() => has("[data-off-form]"), "form");
  await setValue("[data-off-name]", "Vacances d'hiver"); await setValue("[data-off-from]", day(1)); await setValue("[data-off-to]", day(2));
  await press("[data-off-save]");
  await until(() => has("[data-off-form] [role=alert]"), "an end before the start is refused");
  await setValue("[data-off-to]", day(-3));
  await shot("days-off-form-fr-dark-390");
  await press("[data-off-save]");
  await until(() => profile.days_off.breaks?.length === 1 && has("[data-off-break]"), "vacation saved");
  await pause(600); await noOverflow("days off 390");
  await evaluate("scrollTo(0, 0)");
  await shot("days-off-fr-dark-390");

  await go("/habits");
  await until(() => has("[data-rest-banner]"), "the banner");
  assert.ok((await text("[data-rest-banner]")).includes("Vacances d'hiver"), "says why");
  assert.ok((await text("[data-rest-banner]")).includes("reprend") && (await text("[data-rest-banner]")).includes("t’attend"), "when it is back, and the streak");
  assert.ok(await has("[data-rest-habit]") && !(await has(card("Méditer 10 min"))), "resting, out of the day's list");
  await noOverflow("rest today"); await shot("rest-today-fr-dark-390");
  await evaluate("document.querySelector('[data-rest-list]').scrollIntoView({ block: 'center' })"); await shot("rest-list-fr-dark-390");
  await press("[data-rest-done]");
  await until(async () => logOf(meditate, day(0)) && (await has(card("Méditer 10 min"))), "done anyway: it counts and comes back to the list");
  tables.habit_logs = tables.habit_logs.filter((log) => !(log.habit_id === meditate && log.log_date === day(0)));

  await open(meditate);
  assert.ok((await streak()) > 5, "the vacation keeps the run");
  assert.equal(await evaluate("document.querySelector('[data-habit-news]').dataset.habitNews"), "rest");
  if (day(1).slice(0, 7) !== day(0).slice(0, 7)) { await press("[data-habit-month-prev]"); await until(() => has(`button[data-day="${day(1)}"]`), "last month"); }
  assert.ok(await has(`button[data-day="${day(1)}"][data-rest]`), "yesterday is off in the calendar");
  await press(`button.hd-day[data-day="${day(1)}"]`);
  await until(() => has("[data-habit-day-rest=false]"), "it can be made a normal day");
  await view("[data-habit-day-panel]"); await pause(500); await shot("rest-month-fr-dark-390");
  await press("[data-habit-day-rest=false]");
  await until(async () => profile.days_off.days?.[meditate]?.on.includes(day(1)) && (await streak()) === 0, "a normal day, missed: the run ends");
  await until(() => evaluate("document.querySelector('[data-habit-day-rest=true]')?.disabled === false"), "and back");
  await press("[data-habit-day-rest=true]");
  await until(async () => !profile.days_off.days?.[meditate] && (await streak()) > 5, "nothing left behind");
  // A day to come can be planned off, for a habit that does not rest on holidays.
  await open(run);
  if (day(-1).slice(0, 7) !== day(0).slice(0, 7)) { await press("[data-habit-month-next]"); await until(() => has(`button[data-day="${day(-1)}"]`), "next month"); }
  await press(`button.hd-day[data-day="${day(-1)}"]`);
  await until(() => has("[data-habit-day-rest=true]"), "tomorrow opens");
  assert.ok(!(await has("[data-habit-day-on]")), "tomorrow cannot be ticked");
  await press("[data-habit-day-rest=true]");
  await until(() => profile.days_off.days?.[run]?.off.includes(day(-1)) && has(`button[data-day="${day(-1)}"][data-rest]`), "tomorrow is off");

  profile.days_off = { ...profile.days_off, country: "MA", rest: [meditate, read] };
  for (const [language, theme, width] of [["ar", "dark", 390], ["en", "light", 1440], ["fr", "light", 320]]) {
    profile.language = language; profile.theme = theme; await size(width);
    await openDaysOff();
    assert.ok(!/daysOff\./.test(await text("[data-days-off]")), "no missing text");
    await noOverflow(`days off ${language}/${width}`); await shot(`days-off-${language}-${theme}-${width}`);
    await go("/habits"); await until(() => has("[data-rest-banner]"), "banner"); await noOverflow(`rest ${language}/${width}`); await shot(`rest-today-${language}-${theme}-${width}`);
  }
}
