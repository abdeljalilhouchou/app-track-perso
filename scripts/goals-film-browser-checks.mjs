import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { GOAL_ID } from "./goals-fixture.mjs";

/**
 * The living mountain, the logbook and the film of a goal, Edge headless with SwiftShader WebGL
 * against the fixture mock: the sky of each hour, the days kept by themselves, a sentence and a
 * photo, the film with its pause and its end, the poster, less motion, no 3D, and an old database.
 */
export async function checkGoalFilm({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort }) {
  const result = results.goalFilm = { screenshots: [] }, GOAL = GOAL_ID(7), STEPS = GOAL_ID(3);
  const until = (check, label, timeout = 40000) => waitUntil(check, label, timeout);
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const text = (selector) => evaluate(`(document.querySelector(${JSON.stringify(selector)})?.innerText ?? "").replace(/[\\u00a0\\u202f]/g, " ").trim()`);
  const live = (selector) => until(() => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return !!e && !e.disabled && Object.keys(e).some((k) => k.startsWith('__reactProps$')); })()`), `${selector} ready`);
  const click = async (selector) => { await live(selector); await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); };
  const size = (width, height = width < 768 ? 844 : 900) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const shot = async (name, whole = false) => {
    assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${name}`);
    const clip = whole ? await evaluate("({ x: 0, y: 0, width: innerWidth, height: Math.min(document.documentElement.scrollHeight, 3000), scale: 1 })") : undefined;
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: whole, ...(clip ? { clip } : {}) });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `goalfilm-${name}.webp`)); result.screenshots.push(`goalfilm-${name}.webp`);
  };
  // The hour of the phone, so that the sky is known.
  let clock = null;
  const atHour = async (hour) => { if (clock) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: clock }); clock = (await send("Page.addScriptToEvaluateOnNewDocument", { source: `Date.prototype.getHours = () => ${hour};` })).identifier; };
  const open = async (id) => { await navigatePage(`http://127.0.0.1:${appPort}/objectifs/${id}`); await ready(`/objectifs/${id}`); };
  const in3D = async () => { await until(() => has("[data-goals-stage][data-ready]"), "3D ready", 60000); await pause(700); };
  /** Every page of the logbook has its picture (they are drawn when they come near the screen). */
  const drawn = async () => {
    const count = await evaluate("document.querySelectorAll('[data-log-page]').length"); assert.ok(count > 0);
    for (let i = 0; i < count; i++) { await evaluate(`document.querySelectorAll('[data-log-page]')[${i}]?.scrollIntoView({ block: 'center' })`); await pause(250); }
    await until(() => evaluate("[...document.querySelectorAll('.go-day')].every((e) => e.dataset.drawn)"), `${count} pictures drawn`); await evaluate("window.scrollTo(0, 0)"); await pause(700);
  };
  const pageRow = (camp, id = GOAL) => tables.goal_pages.find((row) => row.goal_id === id && row.camp === camp);

  profile.language = "fr"; profile.theme = "dark"; await size(390);
  // The days of the camps are kept by themselves, the ones already known are not touched.
  await atHour(12); await open(GOAL); await in3D();
  assert.equal(await evaluate("document.querySelector('[data-goal-sky]').dataset.goalSky"), "blue"); assert.match(await text("[data-goal-sky]"), /Grand ciel bleu : \d+ jours d’avance/);
  await until(() => !!pageRow("9"), "third camp dated"); assert.ok(!pageRow("9").note && pageRow("3").secret === null);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-log-page]')].map((e) => e.dataset.logPage)"), ["9", "6", "3", "start"]);
  await drawn(); await shot("day-fr-dark-390", true);

  // A sentence, encrypted before it is stored, then a photo sent smaller to the private folder.
  const type = (value) => evaluate(`(() => { const e = document.querySelector('[data-log-page="9"] [data-log-note]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await type("Neuf livres, dont trois lus dans le bus."); await click('[data-log-page="9"] [data-log-keep]');
  await until(() => !!pageRow("9").secret, "sentence stored"); assert.equal(pageRow("9").note, ""); await until(async () => !(await has("[data-log-keep]")), "kept");
  await evaluate(`(async () => { const c = Object.assign(document.createElement('canvas'), { width: 2400, height: 1800 }), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 2400, 1800); g.addColorStop(0, '#f2b179'); g.addColorStop(1, '#3a6b5c'); x.fillStyle = g; x.fillRect(0, 0, 2400, 1800);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png')), data = new DataTransfer(); data.items.add(new File([blob], 'vacances.png', { type: 'image/png' })); const e = document.querySelector('[data-log-page="9"] [data-log-file]'); e.files = data.files; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(() => has('[data-log-page="9"] [data-log-photo]'), "photo shown"); await until(() => evaluate("document.querySelector('[data-log-photo]').naturalWidth === 1600"), "made smaller");
  const [stored] = Object.keys(tables.storedPhotos); assert.equal(pageRow("9").photo, stored); assert.match(stored, new RegExp(`^${tables.goals[0].user_id}/${GOAL}/[\\w-]+\\.jpg$`));
  await evaluate("document.querySelector('[data-logbook]').scrollIntoView()"); await pause(600); await shot("photo-fr-dark-390");

  // The film: it plays, waits, starts again, and gives the page back.
  await click("[data-goal-watch]"); await until(() => has("[data-goal-film=title]"), "film open"); await pause(2200); await shot("title-fr-390");
  assert.equal(await evaluate("document.activeElement.dataset.filmClose !== undefined"), true, "focus in the film");
  await until(() => has("[data-goal-film=walk]"), "walking"); await pause(900); assert.match(await text(".go-film-cap b"), /livres?$/); await shot("walk-fr-390");
  await until(() => has("[data-goal-film=page]"), "a camp"); await click("[data-film-hold]"); await pause(300); const waiting = await text(".go-film-cap"); await pause(4500); assert.equal(await text(".go-film-cap"), waiting, "paused"); await shot("camp-fr-390"); await click("[data-film-hold]");
  await until(() => evaluate("!!document.querySelector('.go-film-cap > img')"), "the photo in the film", 60000); await pause(1200); assert.match(await text(".go-film-cap"), /trois lus dans le bus/); await shot("camp-photo-fr-390");
  await until(() => has("[data-goal-film=end]"), "the end", 60000); await pause(2500); assert.match(await text(".go-film-cap"), /La suite s’écrit/); assert.ok(!(await has("[data-film-share]"))); await shot("sofar-fr-390");
  await click("[data-film-again]"); await until(() => has("[data-goal-film=title]"), "again");
  await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await until(async () => !(await has("[data-goal-film]")), "closed");
  assert.ok(await evaluate("document.activeElement.dataset.goalWatch !== undefined && document.body.style.overflow !== 'hidden'"), "back on the page");
  await evaluate("window.scrollTo(0, 0)"); await pause(900); await shot("back-fr-dark-390");
  await click('[data-log-page="9"] [data-log-remove]'); await until(() => pageRow("9").photo === null, "photo taken off"); await until(() => Object.keys(tables.storedPhotos).length === 0, "and deleted");

  // Night and a late goal, in the light theme and in Arabic.
  profile.theme = "light"; await atHour(23); await open(GOAL); await in3D(); assert.equal(await evaluate("document.querySelector('[data-goal-sky]').dataset.goalSky"), "night"); await pause(1500); await shot("night-fr-light-390");
  profile.language = "ar"; await size(320); await atHour(8); await open(GOAL_ID(4)); await in3D(); assert.ok(["covered", "snowing"].includes(await evaluate("document.querySelector('[data-goal-sky]').dataset.goalSky"))); await drawn(); await shot("late-ar-light-320", true);
  await click("[data-goal-watch]"); await until(() => has("[data-goal-film=walk]"), "walking in Arabic"); await pause(1500); await shot("walk-ar-320"); await click("[data-film-close]");

  // At the summit: the whole film, then the poster. With less motion, a series of pictures.
  profile.language = "fr"; profile.theme = "dark"; await size(390); await atHour(18);
  tables.goals.find((goal) => goal.id === STEPS).steps.forEach((step) => { step.done = true; });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await open(STEPS); await in3D(); await until(() => !!pageRow("top", STEPS), "summit dated"); await drawn(); await shot("summit-fr-dark-390", true);
  await click("[data-goal-watch]"); await until(() => evaluate("document.querySelector('.go-film-cap b')?.textContent === 'Sommet atteint'"), "at the summit", 70000); await shot("top-fr-390");
  await until(() => has("[data-goal-film=end]"), "the end"); await shot("end-fr-390"); await click("[data-film-share]"); await until(() => evaluate("(document.querySelector('[data-film-poster] img')?.naturalWidth ?? 0) === 1080"), "poster"); await pause(400); await shot("poster-fr-390");
  await evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await until(async () => !(await has("[data-film-poster]")) && await has("[data-goal-film]"), "back to the film");
  await send("Emulation.setEmulatedMedia", { features: [] });

  // A wide screen; then a device without 3D, and a database without the logbook's table.
  profile.language = "en"; await size(1440); await atHour(7); await open(GOAL); await in3D(); await drawn(); await shot("dawn-en-dark-1440"); await click("[data-goal-watch]"); await until(() => has("[data-goal-film=page]"), "camp on a wide screen", 60000); await pause(1500); await shot("camp-en-1440"); await click("[data-film-close]");
  profile.language = "fr"; await size(390); const pages = tables.goal_pages; tables.goal_pages = "missing";
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: "const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };" });
  const seen = results.consoleErrors?.length ?? 0;
  await open(GOAL); await pause(1500); assert.equal(await evaluate("document.querySelector('[data-logbook]').dataset.logbook"), "schema"); assert.ok(!(await has("[data-log-note], [data-log-file]"))); await shot("flat-fr-dark-390", true);
  await click("[data-goal-watch]"); await until(() => has("[data-goal-film=page]"), "film over the drawing"); await pause(900); await shot("flat-film-fr-390"); await click("[data-film-close]");
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); tables.goal_pages = pages;
  if (results.consoleErrors) results.consoleErrors.splice(seen, Infinity, ...results.consoleErrors.slice(seen).filter((line) => !/WebGL/i.test(typeof line === "string" ? line : JSON.stringify(line))));

  // Deleting a goal deletes its photos.
  tables.storedPhotos["left/behind.jpg"] = Buffer.from("x"); pageRow("3").photo = "left/behind.jpg";
  await open(GOAL); await click("[data-goal-delete]"); await until(() => has("[role=alertdialog]"), "asked first"); await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()");
  await until(() => !tables.goals.some((goal) => goal.id === GOAL), "deleted"); await until(() => !tables.storedPhotos["left/behind.jpg"], "its photo too");
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: clock });
}
