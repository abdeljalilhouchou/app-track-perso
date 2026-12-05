import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The Journal (evening), Edge headless against the fixture mock: Profile > My modules, the
 * evening with the day's figures, a rating, a question and tomorrow's intention, the day closed,
 * the notebook (month, forgotten evening, one year ago), the year in pixels, the home tile in the
 * morning and in the evening, the notification settings, Arabic and light, the desktop sidebar
 * and the module turned off. Saves reach the mock, which stores nothing.
 */
export async function checkEvening({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, requests, output, appPort }) {
  const result = results.evening = { screenshots: [], saved: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const shot = async (name, wait = 700) => {
    await pause(wait);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `evening-${name}.webp`));
    result.screenshots.push(`evening-${name}.webp`);
  };
  const full = async (name, wait = 700) => {
    await pause(wait);
    const height = await evaluate("Math.min(4000, document.documentElement.scrollHeight)");
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: await evaluate("innerWidth"), height, scale: 1 } });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 82 }).toFile(path.join(output, `evening-${name}.webp`));
    result.screenshots.push(`evening-${name}.webp`);
  };
  const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ' + ${JSON.stringify(selector)}); el.click(); })()`);
  const type = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const noOverflow = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${label}`);
  const writes = (method, table) => requests.filter((request) => request.method === method && request.resource === `/rest/v1/${table}`).length;
  const today = new Date().toLocaleDateString("sv-SE");
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return date.toLocaleDateString("sv-SE"); };
  // The phone's clock, for the home tile: a fixed hour read by Date#getHours while "qa-hour" is set.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { const h = localStorage.getItem('qa-hour'); if (h === null) return; Date.prototype.getHours = function () { return Number(h); }; })()" });

  // Profile > My modules: the Journal is on, with its link.
  profile.language = "fr"; profile.theme = "dark";
  await size(390); await go("/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-evening-switch]').getAttribute('aria-checked')"), "true", "Journal on");
  assert.ok(await evaluate("!!document.querySelector('[data-evening-open]')"), "open link");
  await evaluate("document.querySelector('[data-evening-module]').scrollIntoView({ block: 'center' })");
  await shot("modules-fr-dark-390");

  // The evening: the day in order, every module filled in by itself, the rating from today's mood.
  await go("/journal");
  await until(() => evaluate(`document.querySelector('[data-evening]')?.dataset.eveningDay === '${today}'`), "today's evening");
  await until(() => evaluate("document.querySelectorAll('[data-evening]').length === 1"), "a single evening view");
  assert.equal(await evaluate("document.querySelectorAll('[data-evening-fact]').length"), 6, "six modules that day");
  assert.deepEqual((await evaluate("[...document.querySelectorAll('[data-evening-fact]')].map((row) => row.dataset.eveningFact)")).slice(0, 2), ["water", "habits"], "what has no hour first");
  assert.match(await text("[data-evening-fact=water]"), /1,6 \/ 2 L/, "water");
  assert.match(await text("[data-evening-fact=habits]"), /2 sur 3/, "habits");
  assert.match(await text("[data-evening-fact=spent]"), /Restaurant, Courses.*180/, "spending, biggest category first");
  assert.equal(await evaluate("document.querySelector('[data-evening-rating=\"4\"]').getAttribute('aria-pressed')"), "true", "rating from the mood");
  assert.match(await text("[data-evening-fill]"), /6 sur 7/, "the sentence is missing");
  await noOverflow("evening 390");
  await full("evening-fr-dark-390", 1200);

  // A question, a sentence, tomorrow's intention, then the day is closed once.
  await click("[data-evening-prompt=win]");
  assert.match(await text("[data-evening-question]"), /victoire/, "the question follows the chip");
  await click("[data-evening-rating=\"5\"]");
  await type("[data-evening-body]", "J’ai tenu ma séance malgré la fatigue.");
  await type("[data-evening-intention]", "Aller courir avant le travail");
  await shot("evening-typed-fr-dark-390");
  const before = writes("POST", "evening_entries");
  await click("[data-evening-close]");
  await until(() => evaluate("!!document.querySelector('[data-evening-closed]')"), "day closed");
  assert.equal(writes("POST", "evening_entries"), before + 1, "saved once");
  assert.equal(await evaluate("document.querySelector('[data-evening-streak]').dataset.eveningStreak"), "3", "today, yesterday and the day before");
  assert.match(await text("[data-evening-tomorrow]"), /Aller courir/, "tomorrow's intention");
  result.saved.push("evening");
  await shot("closed-fr-dark-390", 1200);
  await click("[data-evening-edit]");
  await until(() => evaluate("document.querySelector('[data-evening-body]')?.value.includes('séance')"), "editing keeps the sentence");

  // An older evening opens from its date; a date too old falls back to today.
  await go(`/journal?jour=${day(3)}`);
  await until(() => evaluate(`document.querySelector('[data-evening]')?.dataset.eveningDay === '${day(3)}' && !!document.querySelector('[data-evening-past]')`), "a forgotten evening");
  await go(`/journal?jour=${day(30)}`);
  await until(() => evaluate(`document.querySelector('[data-evening]')?.dataset.eveningDay === '${today}'`), "too old: today");

  // The notebook: the month in colours, the evenings, the forgotten one, one year ago.
  await go("/journal/carnet");
  await until(() => evaluate("document.querySelectorAll('[data-evening-notebook]').length === 1 && !!document.querySelector('[data-evening-month-grid]')"), "notebook");
  const month = today.slice(0, 7);
  const inMonth = tables.evening_entries.filter((entry) => entry.entry_date.startsWith(month)).length;
  assert.equal(await evaluate("document.querySelectorAll('[data-evening-entry]').length"), inMonth, "the month's evenings");
  if (day(3).startsWith(month)) assert.ok(await evaluate(`!!document.querySelector('[data-evening-forgotten="${day(3)}"]')`), "forgotten evening offered");
  assert.ok(await evaluate("!!document.querySelector('[data-evening-year-ago]')"), "one year ago");
  await noOverflow("notebook 390");
  await full("notebook-fr-dark-390", 1200);
  await click("[data-evening-month-prev]");
  await until(() => evaluate("document.querySelector('[data-evening-notebook]')?.dataset.eveningNotebook !== " + JSON.stringify(month)), "previous month");
  await shot("notebook-prev-fr-dark-390", 900);

  // The year in pixels: 12 × 31 squares, the numbers, the words of the good evenings.
  await go("/journal/annee");
  await until(() => evaluate("document.querySelectorAll('[data-evening-pixels] .ev-pixel').length === 372"), "year pixels");
  assert.ok(Number(await evaluate("document.querySelector('[data-evening-longest]').textContent")) >= 30, "longest streak");
  assert.ok(await evaluate("[...document.querySelectorAll('[data-evening-words] span')].some((word) => word.textContent === 'collegues')"), "words that come back");
  await noOverflow("year 390");
  await full("year-fr-dark-390", 1200);

  // The home tile, by the phone's clock: the intention in the morning, then the evening invitation.
  await evaluate("localStorage.setItem('qa-hour', '9'); localStorage.removeItem('evening-intention-later')");
  await go("/dashboard");
  await until(() => evaluate("document.querySelector('[data-home-tile=evening]')?.dataset.eveningTile === 'morning'"), "morning intention");
  await evaluate("document.querySelector('[data-home-tile=evening]').scrollIntoView({ block: 'center' })");
  await shot("tile-morning-fr-dark-390", 900);
  const patches = writes("PATCH", "evening_entries");
  await click("[data-evening-intention-done]");
  await until(() => evaluate("!document.querySelector('[data-evening-tile=morning]')"), "intention done");
  assert.equal(writes("PATCH", "evening_entries"), patches + 1, "marked done once");
  result.saved.push("intention");
  await evaluate("localStorage.setItem('qa-hour', '21')");
  await go("/dashboard");
  await until(() => evaluate("document.querySelector('[data-home-tile=evening]')?.dataset.eveningTile === 'evening'"), "evening invitation");
  await evaluate("document.querySelector('[data-home-tile=evening]').scrollIntoView({ block: 'center' })");
  await shot("tile-evening-fr-dark-390", 900);
  await evaluate("localStorage.setItem('qa-hour', '14')");
  await go("/dashboard");
  await until(() => evaluate("document.querySelector('[data-home-tile=evening]')?.dataset.eveningTile === 'day'"), "quiet in the afternoon");
  await evaluate("localStorage.removeItem('qa-hour')");

  // Notifications: the evening reminder and the morning intention are offered with the module on.
  await go("/profil/notifications");
  await until(() => evaluate("!!document.querySelector('[data-switch=evening]') && !!document.querySelector('[data-switch=intention]')"), "journal notifications");

  // Arabic and light, then the desktop with the sidebar link.
  profile.language = "ar"; profile.theme = "light";
  await size(360);
  for (const [route, selector, name] of [["/journal", "[data-evening-timeline]", "evening"], ["/journal/carnet", "[data-evening-month-grid]", "notebook"], ["/journal/annee", "[data-evening-pixels]", "year"]]) {
    await go(route);
    await until(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), `arabic ${name}`);
    await noOverflow(`${name} ar 360`);
    await full(`${name}-ar-light-360`, 1200);
  }
  profile.language = "fr";
  await size(390); await go("/journal");
  await until(() => evaluate("!!document.querySelector('[data-evening-timeline]')"), "light evening");
  await full("evening-fr-light-390", 1200);
  await evaluate("localStorage.setItem('qa-hour', '21')");
  await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-home-tile=evening]')"), "light tile");
  await evaluate("document.querySelector('[data-home-tile=evening]').scrollIntoView({ block: 'center' })");
  await shot("tile-evening-fr-light-390", 900);
  await evaluate("localStorage.removeItem('qa-hour')");
  await size(320); await go("/journal");
  await until(() => evaluate("!!document.querySelector('[data-evening-timeline]')"), "320");
  await noOverflow("evening 320");
  await size(1440); await go("/journal");
  await until(() => evaluate("!!document.querySelector('[data-evening-timeline]')"), "desktop");
  assert.ok(await evaluate("[...document.querySelectorAll('aside a[href=\"/journal\"]')].some((link) => link.getClientRects().length)"), "sidebar link on desktop");
  await shot("evening-fr-light-1440", 1200);

  // Off: the pages send to My modules; no tile, no sidebar link, no journal notifications.
  tables.evening_settings[0].enabled = false;
  await size(390); await go("/journal", "/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-evening-switch]').getAttribute('aria-checked')"), "false", "off");
  await go("/dashboard");
  assert.ok(!(await evaluate("!!document.querySelector('[data-home-tile=evening]')")), "no tile when off");
  assert.ok(!(await evaluate("!!document.querySelector('a[href=\"/journal\"]')")), "no link when off");
  await go("/profil/notifications");
  assert.ok(!(await evaluate("!!document.querySelector('[data-switch=evening]')")), "no journal notifications when off");
  tables.evening_settings[0].enabled = true;
  profile.theme = "light";
}
