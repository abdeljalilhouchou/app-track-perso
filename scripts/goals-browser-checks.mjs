import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { GOAL_ID } from "./goals-fixture.mjs";

/**
 * Goals, Edge headless with SwiftShader WebGL against the fixture mock, which keeps what is
 * written: the range and a summit in 3D, moving each kind of goal forward and undoing it, the
 * summit kept as a souvenir, the form, pause and limit, the home line, the review, a device
 * without 3D, small phones, Arabic and a wide screen.
 */
export async function checkGoals({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort }) {
  const result = results.goals = { screenshots: [] };
  const until = (check, label, timeout = 30000) => waitUntil(check, label, timeout);
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const text = (selector) => evaluate(`(document.querySelector(${JSON.stringify(selector)})?.innerText ?? "").replace(/[\\u00a0\\u202f]/g, " ").trim()`);
  const live = (selector) => until(() => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return !!e && !e.disabled && Object.keys(e).some((k) => k.startsWith('__reactProps$')); })()`), `${selector} ready`);
  const click = async (selector) => { await live(selector); await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); };
  const type = async (selector, value) => { await live(selector); await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); const p = e.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); })()`); };
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const fits = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${label}`);
  const shot = async (name, whole = false) => {
    await fits(name); await pause(900);
    const clip = whole ? await evaluate("({ x: 0, y: 0, width: innerWidth, height: Math.min(document.documentElement.scrollHeight, 2600), scale: 1 })") : undefined;
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: whole, ...(clip ? { clip } : {}) });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `goals-${name}.webp`));
    result.screenshots.push(`goals-${name}.webp`);
  };
  const row = (n) => tables.goals.find((goal) => goal.id === GOAL_ID(n));
  const in3D = () => until(() => has("[data-goals-stage][data-ready]"), "3D ready", 60000);
  const undo = () => evaluate("[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Annuler' && b.closest('[role=status],[data-toast],section,ol,li,div')).click()");

  profile.language = "fr"; profile.theme = "dark"; await size(390);
  // Without WebGL the drawing stays. First of all, so that the dev server prepares its pages while nothing else is heavy.
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: "const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };" });
  const seen = results.consoleErrors?.length ?? 0;
  await go("/objectifs"); await pause(2500); assert.ok(!(await has("[data-goals-stage][data-ready]")) && await has(".go-drawing"), "drawing"); await shot("drawing-fr-dark-390", true);
  await go(`/objectifs/${GOAL_ID(1)}`); await pause(1500); await shot("drawing-one-fr-dark-390", true);
  for (const route of [`/objectifs/${GOAL_ID(1)}/modifier`, "/objectifs/nouveau", "/dashboard", "/bilan"]) await go(route);
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  // Three.js says itself that there is no WebGL: expected here, nothing else is.
  if (results.consoleErrors) results.consoleErrors.splice(seen, Infinity, ...results.consoleErrors.slice(seen).filter((line) => !/WebGL/i.test(typeof line === "string" ? line : JSON.stringify(line))));

  await go("/objectifs"); await in3D();
  assert.equal(await evaluate("document.querySelectorAll('[data-goals-list] [data-goal]').length"), 6, "every goal listed");
  assert.equal(await evaluate("document.querySelectorAll('[data-pin]').length"), 4, "a mark on each summit under way");
  assert.ok(await evaluate("[...document.querySelectorAll('[data-pin]')].every((p) => { const s = p.closest('[data-goals-stage]').getBoundingClientRect(), r = p.getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1 && r.top > s.top && r.bottom < s.bottom; })"), "marks inside the picture");
  await shot("list-fr-dark-390", true);
  // Turning the mountains does not open one.
  const middle = await evaluate("(() => { const r = document.querySelector('[data-goals-stage]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * .8 }; })()");
  const mouse = (kind, x, buttons = 1) => send("Input.dispatchMouseEvent", { type: kind, x, y: middle.y, button: "left", buttons, clickCount: 1 });
  await mouse("mousePressed", middle.x); for (let i = 1; i <= 8; i++) await mouse("mouseMoved", middle.x + i * 14); await mouse("mouseReleased", middle.x + 112, 0);
  await pause(400); assert.equal(await evaluate("location.pathname"), "/objectifs", "still on the list");
  assert.equal(await evaluate("localStorage.getItem('track-perso:goals-turned')"), "1", "the hint is done");
  await shot("turned-fr-dark-390");

  // Savings: the amount goes to Budget, and can be undone.
  await go(`/objectifs/${GOAL_ID(1)}`); await in3D(); await shot("savings-fr-dark-390", true);
  assert.match(await text("[data-goal-figure]"), /1 240 €\s+sur 3 000 €/);
  await type("[data-goal-amount]", "300"); await click("[data-goal-act]");
  await until(async () => /1 540 €/.test(await text("[data-goal-figure]")), "300 set aside");
  assert.equal(tables.budget_goals[0].saved, 1540); await shot("paid-fr-dark-390");
  await undo(); await until(async () => /1 240 €/.test(await text("[data-goal-figure]")), "undone");

  // Steps: one more, one undone from the list, then the summit.
  await go(`/objectifs/${GOAL_ID(3)}`); await in3D(); await shot("steps-fr-dark-390", true);
  await click("[data-goal-act]"); await until(async () => /^3\s+étapes sur 5/.test(await text("[data-goal-figure]")), "third step");
  await click("[data-goal-step=n2]"); await until(async () => /^2\s/.test(await text("[data-goal-figure]")), "step undone");
  for (const n of [2, 3, 4]) { await click(`[data-goal-step=n${n}]`); await until(async () => (await text("[data-goal-figure]")).startsWith(String(n + 1)), `step ${n}`); }
  await until(() => has("[data-goal-win]"), "summit"); await pause(1500); await shot("win-fr-dark-390", true);
  await click("[data-goal-keep]"); await until(() => row(3).status === "reached", "kept"); await until(async () => !(await has("[data-goal-keep]")), "souvenir page");
  await shot("kept-fr-dark-390", true);

  // A habit is ticked in Habits itself; a run is added in Running.
  await go(`/objectifs/${GOAL_ID(4)}`); const logs = tables.habit_logs.length;
  await click("[data-goal-act]"); await until(() => tables.habit_logs.length === logs + 1, "ticked in Habits"); await until(async () => /C’est fait/.test(await text("[data-goal-act]")), "done for today");
  await in3D(); await shot("habit-late-fr-dark-390", true);
  await go(`/objectifs/${GOAL_ID(2)}`); await in3D(); assert.equal(await evaluate("document.querySelector('[data-goal-act]').getAttribute('href')"), "/sport/running");
  assert.match(await text("[data-goal-figure]"), /6,8 km\s+sur 10 km/); await shot("run-fr-dark-390", true);

  // The form: what is missing, then a skill, a change, a pause and the limit.
  await go("/objectifs/nouveau"); await shot("form-fr-dark-390", true);
  await click("[data-goal-save]"); await until(async () => /Donne un nom/.test(await text("[data-field=name]")), "name asked");
  await type("[data-goal-name]", "Tenir le handstand"); await click("[data-goal-kind=skill]"); await click("[data-goal-save]");
  await until(async () => /Choisis à quoi/.test(await text("[data-field=source]")), "skill asked");
  await type("[data-goal-source]", tables.calisthenics_skills[0].id); await click("[data-goal-icon=barbell]"); await click("[data-goal-when=three]");
  await until(async () => /3 camps/.test(await text("[data-goal-preview]")), "preview"); await shot("form-skill-fr-dark-390", true);
  await click("[data-goal-save]"); await until(() => evaluate("/^\\/objectifs\\/[0-9a-f-]{36}$/.test(location.pathname)"), "opened after saving");
  const made = tables.goals.at(-1); assert.deepEqual([made.kind, made.peak, made.color, made.status], ["skill", 3, "amber", "active"]);
  await in3D(); await shot("skill-fr-dark-390", true);
  await click("[data-goal-edit]"); await until(() => has("[data-goal-form]"), "edit form"); assert.ok(!(await has("[data-goal-kind]")), "the kind stays");
  await type("[data-goal-name]", "Handstand libre"); await click("[data-goal-save]"); await until(() => made.name === "Handstand libre" || tables.goals.some((goal) => goal.name === "Handstand libre"), "renamed");
  await go("/objectifs"); await click(`[data-goal-resume="${GOAL_ID(5)}"]`); await until(() => row(5).status === "active", "resumed"); assert.equal(row(5).peak, 4, "on a free mountain");
  await go("/objectifs/nouveau"); assert.ok(await has("[data-goals-full]") && await evaluate("document.querySelector('[data-goal-save]').disabled"), "five at most");
  await go(`/objectifs/${GOAL_ID(5)}`); await click("[data-goal-act]"); await until(async () => /camp|3 livres/i.test(await text("[data-goal-figure]")) || row(5).current_value === 3, "one book more");
  await click("[data-goal-pause]"); await until(() => row(5).status === "paused", "paused"); await until(() => has("[data-goal-paused]"), "paused page"); await shot("paused-fr-dark-390", true);
  await click("[data-goal-delete]"); await until(() => has("[role=alertdialog]"), "asked first"); await shot("delete-fr-dark-390");
  await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()"); await until(() => !row(5), "deleted"); await until(() => evaluate("location.pathname === '/objectifs'"), "back to the list");

  // The rest of the app.
  await go("/dashboard"); assert.ok(await has("[data-home-tile=goals]"), "home line"); await evaluate("document.querySelector('[data-home-tile=goals]').scrollIntoView({ block: 'center' })"); await shot("home-fr-dark-390");
  await go("/bilan"); await until(() => has("[data-review-camps]"), "camps proposed"); await evaluate("document.querySelector('[data-review-camps]').scrollIntoView({ block: 'center' })");
  await click("[data-review-camps] [role=checkbox]"); await until(() => tables.goals.some((goal) => goal.week_on), "aimed at"); await until(() => has("[data-review-camps] [aria-checked=true]"), "ticked"); await shot("review-fr-dark-390");
  // What a goal was linked to is gone.
  const habits = tables.habits; tables.habits = habits.slice(1); await go(`/objectifs/${GOAL_ID(4)}`); assert.ok(await has("[data-goal-broken]"), "says so"); await shot("broken-fr-dark-390"); tables.habits = habits;
  await go("/objectifs/90a10000-0000-4000-8000-0000000000ff"); assert.ok(!(await has("[data-goal-page]")), "unknown goal");

  // Other sizes, themes and languages.
  profile.theme = "light"; await go("/objectifs"); await in3D(); await shot("list-fr-light-390", true);
  await go(`/objectifs/${GOAL_ID(1)}`); await in3D(); await shot("savings-fr-light-390", true);
  profile.language = "ar"; await size(320); await go("/objectifs"); await in3D(); await shot("list-ar-light-320", true);
  await go(`/objectifs/${GOAL_ID(2)}`); await in3D(); await shot("run-ar-light-320", true); await go("/objectifs/nouveau"); await shot("form-ar-light-320", true);
  profile.language = "en"; profile.theme = "dark"; await size(1440, 900); await go("/objectifs"); await in3D(); await shot("list-en-dark-1440", true);
  await go(`/objectifs/${GOAL_ID(1)}`); await in3D(); await shot("savings-en-dark-1440", true); await go("/objectifs/nouveau"); await shot("form-en-dark-1440", true);

  // With less motion the picture is still.
  profile.language = "fr"; await size(390);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await go(`/objectifs/${GOAL_ID(1)}`); await in3D(); await shot("still-fr-dark-390"); await send("Emulation.setEmulatedMedia", { features: [] });

  // Nobody has goals yet, then the module is off.
  const kept = tables.goals; tables.goals = []; await go("/objectifs"); assert.ok(await has("[data-goals-empty]"), "empty page"); await in3D(); await shot("empty-fr-dark-390"); tables.goals = kept;
  profile.modules_off = ["objectifs"]; await go("/objectifs", "/profil/modules"); await go("/dashboard"); assert.ok(!(await has("[data-home-tile=goals]")), "nothing on the home page"); profile.modules_off = [];
}
