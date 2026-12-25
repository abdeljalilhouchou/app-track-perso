import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { sourceLoader } from "./test-source-loader.mjs";

/**
 * The Journal, Edge headless against the fixture mock (which stores its pages, encrypted): Profile
 * > My modules, a moment noted during the day (and removed, and noted offline), a page written,
 * its draft kept through a reload, the day closed into a constellation, the notebook (search,
 * faces, star, forgotten evening, one year ago), the year (squares, effects, intentions, words),
 * the home tile through the day, the notification settings, pages that cannot be opened, Arabic
 * and light, the desktop sidebar and the module turned off.
 */
export async function checkEvening({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort }) {
  const result = results.evening = { screenshots: [], saved: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const save = async (name, options) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", ...options });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `evening-${name}.webp`));
    result.screenshots.push(`evening-${name}.webp`);
  };
  const shot = async (name, wait = 700) => { await pause(wait); await save(name, { captureBeyondViewport: false }); };
  const full = async (name, wait = 700) => {
    await pause(wait);
    const height = await evaluate("Math.min(4000, document.documentElement.scrollHeight)");
    await save(name, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: await evaluate("innerWidth"), height, scale: 1 } });
  };
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const count = (selector) => evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
  const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ' + ${JSON.stringify(selector)}); el.click(); })()`);
  const type = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const noOverflow = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${label}`);
  const bigEnough = async (label) => assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-evening] button, [data-evening-notebook] button:not([data-evening-open-page]), [data-evening-year] button, [data-evening-tabs] a')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().height < 43.5).map((el) => el.outerHTML.slice(0, 90))"), [], `targets of 44 px: ${label}`);
  const today = new Date().toLocaleDateString("sv-SE");
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return date.toLocaleDateString("sv-SE"); };
  const { openPage } = sourceLoader()("src/lib/evening-crypto.ts");
  const key = Buffer.alloc(32, 7);
  const stored = (date = today) => { const row = tables.evening_entries.find((entry) => entry.entry_date === date); return row && { row, page: openPage(row, key) }; };
  // The phone's clock, for the home tile: a fixed hour read by Date#getHours while "qa-hour" is set.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "(() => { const h = localStorage.getItem('qa-hour'); if (h === null) return; Date.prototype.getHours = function () { return Number(h); }; })()" });

  // Profile > My modules: the Journal is on, with its link.
  profile.language = "fr"; profile.theme = "dark";
  await size(390); await go("/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-evening-switch]').getAttribute('aria-checked')"), "true", "Journal on");
  assert.ok(await has("[data-evening-open]"), "open link");
  await evaluate("document.querySelector('[data-evening-module]').scrollIntoView({ block: 'center' })");
  await shot("modules-fr-dark-390");

  // The day in the sky: what has an hour is a dot, water and habits are told, the rating comes from the mood.
  await go("/journal");
  await until(() => evaluate(`document.querySelector('[data-evening]')?.dataset.eveningDay === '${today}' && document.querySelectorAll('[data-evening]').length === 1`), "today's page");
  await until(async () => await count("[data-evening-dot]") === 4, "sport, mood, meals and spending have an hour");
  assert.match(await text("[data-evening-still]"), /Eau 1,6 \/ 2 L · Habitudes 2 sur 3/, "water and habits");
  assert.equal(await evaluate("document.querySelector('[data-evening-rating=\"4\"]').getAttribute('aria-pressed')"), "true", "rating from the mood");
  assert.equal(await evaluate("document.querySelector('[data-evening-question]').dataset.eveningQuestion"), "sport", "the question starts from the day");
  assert.match(await text("[data-evening-privacy]"), /Chiffré/, "said encrypted only with the key");
  await click("[data-evening-dot=spent]");
  await until(async () => /Restaurant, Courses.*180/.test(await text("[data-evening-say]")), "a dot tells its figure");
  await noOverflow("day 390"); await bigEnough("day");
  await full("day-fr-dark-390", 1200);

  // A moment: seen at once, stored encrypted on a day still open, then one removed.
  await type("[data-evening-moment]", "Appel avec ma sœur, on a bien ri");
  await click("[data-evening-moment-add]");
  await until(async () => await count("[data-evening-dot=moment]") === 1 && /Appel avec ma sœur/.test(await text("[data-evening-say]")), "the moment is in the sky");
  await until(() => stored()?.page.moments.length === 1, "moment stored");
  assert.equal(stored().row.closed, false, "the day is still open");
  assert.ok(!JSON.stringify(stored().row).includes("sœur"), "never stored readable");
  await type("[data-evening-moment]", "Une erreur"); await click("[data-evening-moment-add]");
  await until(() => stored().page.moments.length === 2, "second moment");
  await click("[data-evening-moment-remove]");
  await until(async () => await count("[data-evening-dot=moment]") === 1 && stored().page.moments.length === 1, "moment removed");
  // Without network: kept on the phone, then sent.
  await send("Network.enable");
  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await until(() => evaluate("!navigator.onLine"), "offline");
  await type("[data-evening-moment]", "Thé avec les voisins"); await click("[data-evening-moment-add]");
  await until(async () => await count("[data-evening-dot=moment]") === 2, "moment noted offline");
  assert.equal(stored().page.moments.length, 1, "not sent yet");
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await until(() => stored().page.moments.length === 2, "sent when the network is back");
  result.saved.push("moment");

  // Nothing chosen: a clear message. Then a page whose draft survives a reload.
  await click("[data-evening-rating=\"4\"]"); await click("[data-evening-close]");
  await until(() => has("[data-evening-need]"), "a face or a line is needed");
  await click("[data-evening-another]"); await pause(150); await click("[data-evening-another]");
  await until(() => evaluate("document.querySelector('[data-evening-question]').dataset.eveningQuestion === 'good'"), "another question");
  await click("[data-evening-rating=\"5\"]");
  await type("[data-evening-body]", "J’ai tenu ma séance malgré la fatigue.\n\nLe soir, la maison était pleine et personne ne regardait l’heure.");
  await type("[data-evening-intention]", "Aller courir avant le travail");
  await until(async () => /^18 mots/.test(await text("[data-evening-words]")), "words counted");
  await go("/journal");
  await until(() => evaluate("document.querySelector('[data-evening-body]')?.value.startsWith('J’ai tenu') && document.querySelector('[data-evening-intention]').value === 'Aller courir avant le travail'"), "the draft is still there");
  await until(async () => await count("[data-evening-dot=moment]") === 2, "the moments too");
  await full("written-fr-dark-390", 1200);

  // The day is closed once: night, constellation, streak, tomorrow's intention.
  await click("[data-evening-close]");
  await until(() => has("[data-evening-closed]"), "day closed");
  assert.equal(await evaluate("document.querySelector('[data-evening-sky]').dataset.eveningSky"), "night", "the night has come");
  assert.equal(await evaluate("document.querySelector('[data-evening-streak]').dataset.eveningStreak"), "3", "today, yesterday and the day before");
  assert.match(await text("[data-evening-tomorrow]"), /Aller courir/, "tomorrow's intention");
  await shot("closed-fr-dark-390", 2600);
  assert.equal(tables.evening_entries.filter((entry) => entry.entry_date === today).length, 1, "a single page for the day");
  const { row, page } = stored();
  assert.deepEqual([row.closed, row.rating, page.moments.length, page.intention], [true, 5, 2, "Aller courir avant le travail"]);
  assert.ok(page.body.includes("\n\nLe soir"), "its lines are kept");
  assert.equal(await evaluate("Object.keys(localStorage).filter((name) => name.startsWith('track-perso:journal:')).length"), 0, "the draft is gone");
  result.saved.push("evening");
  await go("/journal");
  await until(() => has("[data-evening-closed]"), "still closed when opened again");
  await click("[data-evening-edit]");
  await until(() => evaluate("document.querySelector('[data-evening-body]')?.value.includes('séance')"), "editing keeps the text");

  // An older evening opens from its date; a date too old falls back to today.
  await go(`/journal?jour=${day(3)}`);
  await until(() => evaluate(`document.querySelector('[data-evening]')?.dataset.eveningDay === '${day(3)}' && !!document.querySelector('[data-evening-past]')`), "a forgotten evening");
  assert.ok(!(await has("[data-evening-moment-form]")), "moments are for today");
  await go(`/journal?jour=${day(30)}`);
  await until(() => evaluate(`document.querySelector('[data-evening]')?.dataset.eveningDay === '${today}'`), "too old: today");

  // The notebook: pages, the forgotten one, one year ago; then a word, a face and the star.
  await go("/journal/carnet");
  await until(() => has("[data-evening-pages]"), "notebook");
  assert.equal(await count("[data-evening-entry]"), 30, "thirty pages at first");
  assert.equal(Number(await evaluate("document.querySelector('[data-evening-count]').dataset.eveningCount")), tables.evening_entries.length);
  assert.ok(await has(`[data-evening-forgotten="${day(3)}"]`), "forgotten evening offered");
  assert.match(await text("[data-evening-year-ago]"), /Première séance à la salle/, "one year ago");
  await click(`[data-evening-entry="${day(1)}"] [data-evening-open-page]`);
  await until(async () => /5 km sous la pluie/.test(await text(`[data-evening-entry="${day(1)}"] [data-evening-page-detail]`) ?? ""), "a page opens with its moments");
  await noOverflow("notebook 390"); await bigEnough("notebook");
  await shot("notebook-fr-dark-390", 1200);
  await click("[data-evening-more]");
  await until(async () => await count("[data-evening-entry]") === tables.evening_entries.length, "more pages");
  await type("[data-evening-search]", "PLUIE");
  await until(async () => await count("[data-evening-entry]") === 1 && await count(".ev-mark") === 1, "found in a moment, and marked");
  assert.ok(!(await has("[data-evening-forgotten]")), "only what was looked for");
  await type("[data-evening-search]", "collegues");
  await until(async () => await count("[data-evening-entry]") > 3, "accents do not matter");
  await shot("search-fr-dark-390");
  await click("[data-evening-filter=\"2\"]"); await type("[data-evening-search]", "présentation");
  await until(() => has("[data-evening-none]"), "nothing found is said");
  await click("[data-evening-filter=\"2\"]"); await type("[data-evening-search]", "");
  await click("[data-evening-filter=starred]");
  await until(async () => await count("[data-evening-entry]") === 1, "starred pages");
  await click("[data-evening-filter=starred]");
  await click(`[data-evening-star="${today}"]`);
  await until(() => stored().row.starred === true, "star stored");
  result.saved.push("star");

  // The year: a square to touch, the page of that day, what changes the evenings, the words.
  await go("/journal/annee");
  await until(async () => await count("[data-evening-pixels] .ev-pixel") === 372, "year pixels");
  assert.ok(Number(await text("[data-evening-stat=longest]")) >= (today.slice(5) > "02-15" ? 30 : 1), "longest streak");
  assert.equal(await evaluate("document.querySelector('[data-evening-chosen]').dataset.eveningChosen"), today);
  await click("[data-evening-day-prev]");
  await until(() => evaluate(`document.querySelector('[data-evening-chosen]').dataset.eveningChosen === '${day(1)}'`), "the day before");
  const square = await evaluate(`(() => { const r = document.querySelector('[data-evening-day="${day(2)}"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  for (const kind of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: kind, ...square, button: "left", clickCount: 1 });
  await until(() => evaluate(`document.querySelector('[data-evening-chosen]').dataset.eveningChosen === '${day(2)}'`), "a square touched");
  assert.ok(await has("[data-evening-effect=sport]"), "sport and the evenings");
  assert.ok(await has("[data-evening-effect=sleep]"), "sleep and the evenings");
  assert.ok(await has("[data-evening-word=\"collègues\"]"), "words written with their accents");
  await noOverflow("year 390"); await bigEnough("year");
  await full("year-fr-dark-390", 900);
  await go("/journal/carnet?q=coll%C3%A8gues");
  await until(async () => await evaluate("document.querySelector('[data-evening-search]')?.value === 'collègues'") && await count(".ev-mark") > 3, "a word opens its pages");
  await go(`/journal/carnet?jour=${day(20)}`);
  await until(() => evaluate(`(() => { const r = document.getElementById('soir-${day(20)}')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; })()`), "a day opens on its page");

  // The home tile, by the phone's clock: the intention in the morning, a moment in the day, the page in the evening.
  const page0 = tables.evening_entries.findIndex((entry) => entry.entry_date === today);
  const [closedPage] = tables.evening_entries.splice(page0, 1);
  await evaluate("localStorage.setItem('qa-hour', '9'); localStorage.removeItem('evening-intention-later')");
  await go("/dashboard");
  await until(() => evaluate("document.querySelector('[data-home-journal]')?.dataset.homeJournal === 'morning' && document.querySelector('[data-home-card]').dataset.homeCard === 'intention'"), "morning intention");
  await evaluate("document.querySelector('[data-home-now]').scrollIntoView({ block: 'start' })");
  await shot("tile-morning-fr-dark-390", 900);
  await click("[data-evening-intention-done]");
  await until(async () => !(await has("[data-home-journal=morning]")) && stored(day(1)).row.intention_done === true, "intention done");
  result.saved.push("intention");
  for (const [hour, tile] of [["14", "day"], ["21", "evening"]]) {
    await evaluate(`localStorage.setItem('qa-hour', '${hour}')`);
    await go("/dashboard");
    await until(() => evaluate(`document.querySelector('[data-home-journal]')?.dataset.homeJournal === '${tile}'`), `journal: ${tile}`);
    // The journal comes last: it is opened from its row, under "for later" if needed.
    await evaluate("document.querySelector('[data-home-more][aria-expanded=false]')?.click()");
    await until(() => has("[data-home-action=journal]"), "journal row");
    await click("[data-home-action=journal] button");
    await until(() => has("[data-home-card=journal]"), "journal card");
    await evaluate("document.querySelector('[data-home-now]').scrollIntoView({ block: 'start' })");
    await shot(`tile-${tile}-fr-dark-390`, 900);
  }
  // The day is closed from the home page: what is typed there is the page's own draft.
  await type("[data-home-page]", "Une phrase depuis l’accueil");
  await until(() => evaluate("Object.keys(localStorage).some((key) => key.startsWith('track-perso:journal:'))"), "the draft is kept");
  await click("[data-home-close-day]");
  await until(() => evaluate("document.querySelector('[data-home-journal]').dataset.homeJournal === 'closed' && !!document.querySelector('[data-home-chip=journal]')"), "closed from home");
  assert.equal(stored(today).page.body, "Une phrase depuis l’accueil", "stored encrypted, readable with the key");
  assert.equal(stored(today).row.closed, true);
  result.saved.push("closed from home");
  tables.evening_entries.splice(tables.evening_entries.findIndex((entry) => entry.entry_date === today), 1, closedPage);
  await go("/dashboard");
  await until(() => evaluate("document.querySelector('[data-home-journal]')?.dataset.homeJournal === 'closed'"), "journal: closed");
  await evaluate("localStorage.removeItem('qa-hour')");

  // Notifications: the evening reminder and the morning intention are offered with the module on.
  await go("/profil/notifications");
  await until(async () => await has("[data-switch=evening]") && await has("[data-switch=intention]"), "journal notifications");

  // A page that cannot be opened is said so, never shown empty.
  const secret = tables.evening_entries[0].secret;
  const errorsBefore = results.consoleErrors.length;
  tables.evening_entries[0].secret = `${secret.slice(0, -4)}AAAA`;
  await go("/journal");
  await until(async () => /chiffrées/.test(await text("[data-evening-schema]") ?? ""), "pages locked");
  await pause(300);
  for (const error of results.consoleErrors.splice(errorsBefore)) assert.match(error, /\[journal\] encrypted pages cannot be read/);
  tables.evening_entries[0].secret = secret;

  // Arabic and light, then small and desktop screens.
  profile.language = "ar"; profile.theme = "light";
  await size(360);
  for (const [route, selector, name] of [["/journal", "[data-evening-closed]", "closed"], ["/journal/carnet", "[data-evening-pages]", "notebook"], ["/journal/annee", "[data-evening-pixels]", "year"]]) {
    await go(route);
    await until(() => has(selector), `arabic ${name}`);
    await noOverflow(`${name} ar 360`);
    await shot(`${name}-ar-light-360`, 1200);
  }
  tables.evening_entries.shift();
  await go("/journal");
  await until(() => has("[data-evening-moment-form]"), "arabic day");
  await full("day-ar-light-360", 1200);
  profile.language = "fr";
  await size(320);
  for (const [route, selector] of [["/journal", "[data-evening-close]"], ["/journal/carnet", "[data-evening-pages]"], ["/journal/annee", "[data-evening-pixels]"]]) {
    await go(route);
    await until(() => has(selector), `320 ${route}`);
    await noOverflow(`320 ${route}`);
  }
  await size(1440); await go("/journal");
  await until(() => has("[data-evening-close]"), "desktop");
  assert.ok(await evaluate("[...document.querySelectorAll('aside a[href=\"/journal\"]')].some((link) => link.getClientRects().length)"), "sidebar link on desktop");
  await shot("day-fr-light-1440", 1200);

  // Off: the pages send to My modules; no tile, no sidebar link, no journal notifications.
  tables.evening_settings[0].enabled = false;
  await size(390); await go("/journal", "/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-evening-switch]').getAttribute('aria-checked')"), "false", "off");
  await go("/dashboard");
  assert.ok(!(await has("[data-home-journal]")), "nothing on home when off");
  assert.ok(!(await has("a[href=\"/journal\"]")), "no link when off");
  await go("/profil/notifications");
  assert.ok(!(await has("[data-switch=evening]")), "no journal notifications when off");
  tables.evening_settings[0].enabled = true;
  profile.theme = "light";
}
