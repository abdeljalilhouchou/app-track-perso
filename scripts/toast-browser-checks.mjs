import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Messages, Edge headless against the fixture mock: a habit is checked for real on the fixture
 * tables, its banner is read, undone, swiped away, then the last habit of the day, an error and
 * a phone that asks for less motion.
 */
export async function checkToasts({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort }) {
  const result = results.toasts = { screenshots: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route); };
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: width < 768 });
  const shot = async (name) => {
    await pause(900);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 88 }).toFile(path.join(output, `toast-${name}.webp`));
    result.screenshots.push(`toast-${name}.webp`);
  };
  const front = "[data-toasts] li:not([inert])";
  const toast = () => evaluate(`(() => { const e = [...document.querySelectorAll('${front}')].at(-1); return e ? { kind: e.dataset.toast, title: e.querySelector('.toast-title').textContent, detail: e.querySelector('.toast-detail')?.textContent ?? '', action: e.querySelector('[data-toast-action]')?.textContent ?? '', height: e.offsetHeight } : null; })()`);
  const shown = async (title, label) => { await until(async () => (await toast())?.title === title, label); return toast(); };
  const gone = (label) => until(async () => (await toast()) === null, label);
  const saved = structuredClone({ habits: tables.habits, habit_logs: tables.habit_logs });
  const name = "Méditer 10 min", id = tables.habits.find((habit) => habit.name === name).id;
  const button = `[data-habit-card="${name}"] [data-habit-toggle]`;
  const pressed = () => evaluate(`document.querySelector('${button}')?.getAttribute('aria-pressed')`);
  const press = async () => { await until(() => evaluate(`!!document.querySelector('${button}') && !document.querySelector('${button}').disabled`), "the habit can be ticked"); await evaluate(`document.querySelector('${button}').click()`); };
  const act = () => evaluate(`[...document.querySelectorAll('${front} [data-toast-action]')].at(-1).click()`);
  const count = tables.habit_logs.length;

  // The banner in every look: the habit's name, what it means, and "Undo", in the language of the app.
  for (const [language, theme, width, undo] of [["fr", "dark", 390, "Annuler"], ["fr", "light", 390, "Annuler"], ["ar", "dark", 360, "تراجع"], ["en", "light", 1280, "Undo"]]) {
    profile.language = language; profile.theme = theme;
    await size(width, width < 768 ? 844 : 800); await go("/habits");
    assert.equal(await pressed(), "false", "not done yet");
    await press();
    const seen = await shown(name, `banner in ${language}`);
    assert.equal(seen.kind, "success");
    assert.equal(seen.action, undo, "the action follows the language");
    assert.ok(seen.detail.length > 3 && !/Succès/.test(seen.title + seen.detail), "says something useful");
    assert.ok(seen.height <= 54, `a thin banner (${seen.height}px)`);
    assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), "no overflow");
    await shot(`habit-${language}-${theme}-${width}`);
    // Undo: the check-in is taken back on the server and on the card.
    await until(async () => (await pressed()) === "true", "ticked on the card");
    await act();
    await until(() => tables.habit_logs.length === count, "undone on the server");
    await until(async () => (await pressed()) === "false", "undone on the card");
    await gone("the banner leaves with its action");
  }

  // Swiped up, it goes; left alone, it goes by itself.
  profile.language = "fr"; profile.theme = "dark";
  await size(390, 844); await go("/habits");
  await press(); await shown(name, "banner to swipe"); await pause(700);
  const { x, y } = await evaluate(`(() => { const r = document.querySelector('${front} .toast-title').getBoundingClientRect(); return { x: r.x + 20, y: r.y + 8 }; })()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y: Math.max(1, y - i * 7), button: "left", buttons: 1 }); await pause(16); }
  const before = Date.now();
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y: Math.max(1, y - 42), button: "left", clickCount: 1 });
  await gone("swiped away");
  assert.ok(Date.now() - before < 2500, "the swipe closed it, not the clock");
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 200, y: 700 });
  await press();
  assert.equal((await shown(name, "unticked")).action, "", "nothing to undo when a habit is unticked");
  await gone("leaves by itself");

  // The last habit of the day closes the day.
  tables.habits = tables.habits.filter((habit) => (habit.kind ?? "check") === "check");
  const today = await evaluate("(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()");
  for (const habit of tables.habits) if (habit.id !== id && !habit.archived && !tables.habit_logs.some((log) => log.habit_id === habit.id && log.log_date === today)) tables.habit_logs.push({ ...saved.habit_logs[0], id: crypto.randomUUID(), habit_id: habit.id, log_date: today, value: null, is_joker: false, note: null, source: null });
  await go("/habits");
  await press();
  assert.match((await shown("Journée complète", "day complete")).detail, /^\d+ habitudes sur \d+ validées$/);
  assert.ok(await evaluate(`!!document.querySelector('${front} .is-ring')`), "with its ring");
  await shot("day-fr-dark-390");

  // A refusal stays until it is closed.
  tables.habits = tables.habits.filter((habit) => habit.id !== id);
  await press();
  const refused = await shown("Action impossible", "error");
  assert.equal(refused.kind, "error");
  await shot("error-fr-dark-390");
  await pause(7500);
  assert.equal((await toast())?.kind, "error", "still there after eight seconds");
  await evaluate(`document.querySelector('${front} [data-toast-close]').click()`);
  await gone("closed by hand");

  // Less motion on the phone: the banner must still be there long enough to be read.
  Object.assign(tables, structuredClone(saved));
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await go("/habits");
  await press(); await shown(name, "banner with less motion");
  await pause(2000);
  assert.equal((await toast())?.title, name, "still readable after two seconds");
  await send("Emulation.setEmulatedMedia", { features: [] });
  Object.assign(tables, saved);
}
