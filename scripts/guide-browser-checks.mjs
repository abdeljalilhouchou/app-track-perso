import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The app guide, Edge headless against the fixture mock, as someone who has seen nothing yet:
 * welcome screens, the home tour, a module tour, the first steps, the Guide page and a replay.
 * Read-only: what was seen is kept in the browser (the mock refuses writes).
 */
export async function checkGuide({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, output, appPort }) {
  const result = results.guide = { screenshots: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route.split("?")[0]); };
  const shot = async (name) => {
    await pause(700);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `guide-${name}.webp`));
    result.screenshots.push(`guide-${name}.webp`);
  };
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const fresh = async () => { profile.onboarding = {}; await evaluate("localStorage.clear()"); };

  // Welcome screens, French dark phone.
  profile.language = "fr"; profile.theme = "dark";
  await size(390); await go("/dashboard"); await fresh(); await go("/dashboard");
  await until(() => evaluate("document.querySelector('[data-guide-welcome]')?.dataset.guideWelcome === '1'"), "welcome screen 1");
  await shot("welcome-1-fr-dark-390");
  await click("[data-welcome-next]");
  await until(() => evaluate("document.querySelector('[data-guide-welcome]').dataset.guideWelcome === '2'"), "welcome screen 2");
  await shot("welcome-2-fr-dark-390");
  await click("[data-welcome-next]");
  await until(() => evaluate("!!document.querySelector('[data-welcome-focus]')"), "welcome screen 3");
  await click("[data-welcome-focus=sommeil]"); await click("[data-welcome-focus=sport]");
  assert.equal(await evaluate("document.querySelector('[data-welcome-focus=sommeil]').getAttribute('aria-pressed')"), "true", "focus picked");
  await shot("welcome-3-fr-dark-390");
  await click("[data-welcome-finish]");
  await until(() => evaluate("!document.querySelector('[data-guide-welcome]')"), "welcome closed");
  assert.deepEqual(await evaluate("JSON.parse(Object.entries(localStorage).find(([k]) => k.startsWith('tp-guide:'))[1]).focus"), ["sommeil", "sport"], "focus remembered");

  // The home tour starts by itself; the first steps put sleep and sport first.
  await until(() => evaluate("document.querySelector('[data-guided-tour]')?.dataset.guidedTour === 'dashboard'"), "home tour");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-first-step]')].slice(0, 2).map((e) => e.dataset.firstStep)"), ["sleep", "workout"], "chosen modules first in the first steps");
  await until(() => evaluate("!!document.querySelector('[data-tour-spot]')"), "spotlight on the day");
  await shot("tour-home-1-fr-dark-390");
  await click("[data-tour-next]");
  await until(() => evaluate("document.querySelector('[data-guided-tour]').dataset.tourStep === 'add'"), "step 2");
  await shot("tour-home-2-fr-dark-390");
  await click("[data-tour-next]"); await click("[data-tour-next]");
  await until(() => evaluate("document.querySelector('[data-guided-tour]').dataset.tourStep === 'steps'"), "step 4");
  await shot("tour-home-4-fr-dark-390");
  await click("[data-tour-next]"); await click("[data-tour-next]");
  await until(() => evaluate("!document.querySelector('[data-guided-tour]')"), "home tour done");
  await go("/dashboard"); await pause(1500);
  assert.ok(!(await evaluate("!!document.querySelector('[data-guided-tour], [data-guide-welcome]')")), "never shown twice");
  await evaluate("document.querySelector('[data-first-steps]').scrollIntoView({ block: 'center' })");
  await shot("first-steps-fr-dark-390");

  // A module tour: mood.
  await go("/humeur");
  await until(() => evaluate("document.querySelector('[data-guided-tour]')?.dataset.guidedTour === 'humeur' && !!document.querySelector('[data-tour-spot]')"), "mood tour");
  await shot("tour-mood-fr-dark-390");
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  await until(() => evaluate("!document.querySelector('[data-guided-tour]')"), "escape skips");

  // The Guide page, its search, and a replay.
  await go("/profil/guide");
  await until(() => evaluate("document.querySelectorAll('[data-guide-module]').length === 8"), "guide modules");
  await shot("page-fr-dark-390");
  await evaluate("(() => { const input = document.querySelector('[data-guide-search]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'codebarres code-barres'); input.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await until(() => evaluate("document.querySelectorAll('[data-guide-module]').length === 1 && !!document.querySelector('[data-guide-module=nutrition]')"), "search finds the barcode tip");
  await go("/profil/guide");
  await until(() => evaluate("!!document.querySelector('[data-guide-replay=dashboard]')"), "replay link");
  await click("[data-guide-replay=dashboard]");
  await until(() => evaluate("document.querySelector('[data-guided-tour]')?.dataset.guidedTour === 'dashboard'"), "tour replayed from the guide", 30000);
  await click("[data-tour-skip]");

  // Arabic (right to left) welcome and light desktop tour.
  profile.language = "ar"; await fresh(); await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-guide-welcome]')"), "arabic welcome");
  assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), "no overflow in Arabic");
  await shot("welcome-1-ar-dark-390");
  profile.language = "fr"; profile.theme = "light"; await size(1440);
  profile.onboarding = { welcome: "2026-12-01" }; await evaluate("localStorage.clear()"); await go("/sport");
  await until(() => evaluate("document.querySelector('[data-guided-tour]')?.dataset.guidedTour === 'sport'"), "sport tour on desktop", 30000);
  await shot("tour-sport-fr-light-1440");
}
