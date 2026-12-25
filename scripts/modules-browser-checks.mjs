import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Meals, Mood, Sleep and Review turned off and on from Profile > My modules, Edge headless
 * against the fixture mock, which keeps the list: the switches, the home page, the menus, the
 * notification settings, the pages' own addresses, and what the review and habits still show.
 */
export async function checkModules({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort }) {
  const result = results.modules = { screenshots: [] };
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const noOverflow = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${label}`);
  const shot = async (name) => {
    await pause(600);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `modules-${name}.webp`));
    result.screenshots.push(`modules-${name}.webp`);
  };
  const toggle = async (module, on) => {
    const button = `[data-core-switch=${module}]`;
    await until(() => evaluate(`(() => { const b = document.querySelector('${button}'); return !!b && !b.disabled && Object.keys(b).some((k) => k.startsWith('__reactProps$')); })()`), `${module} switch ready`, 20000);
    await evaluate("window.confirm = () => true");
    await click(button);
    await until(() => evaluate(`document.querySelector('${button}').getAttribute('aria-checked') === '${on}'`), `${module} ${on ? "on" : "off"}`, 20000);
  };

  profile.theme = "dark"; profile.language = "fr";
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

  // On by default: an account that never touched the setting sees everything.
  await go("/profil/modules");
  assert.equal(await evaluate("[...document.querySelectorAll('[data-core-switch]')].filter((b) => b.getAttribute('aria-checked') === 'true').length"), 4, "all on by default");
  await shot("on-fr-dark-390");
  await go("/dashboard");
  for (const selector of ["[data-home-week-mood]", "[data-home-review]"]) assert.ok(await has(selector), `${selector} when on`);
  assert.equal(await evaluate("document.querySelectorAll('.sky-counter').length"), 4, "four counters when on");

  // Off, one after the other.
  await go("/profil/modules");
  for (const key of ["nutrition", "humeur", "sommeil", "bilan"]) await toggle(key, false);
  assert.deepEqual(profile.modules_off, ["nutrition", "humeur", "sommeil", "bilan"]);
  await noOverflow("modules");
  await shot("off-fr-dark-390");

  await go("/dashboard");
  for (const selector of ["[data-home-week-mood]", "[data-home-review]", "[data-home-action=mood]", "[data-home-action=meal]", "[data-home-action=water]", "main a[href^='/nutrition']", "main a[href^='/humeur']", "main a[href^='/sommeil']", "aside a[href='/nutrition']", "aside a[href='/humeur']", "aside a[href='/sommeil']", "aside a[href='/bilan']"]) assert.ok(!(await has(selector)), `${selector} when off`);
  assert.ok(await has("[data-home-week]") && await has("[data-home-now]"), "the others stay");
  assert.equal(await evaluate("document.querySelectorAll('.sky-counter').length"), 1, "only habits in the day");
  await noOverflow("home");
  await shot("home-off-fr-dark-390");
  await click("[data-quick-add]");
  await until(() => has("[data-quick-add-panel]"), "quick add", 10000);
  assert.ok(!(await has("[data-quick-sleep]")) && !(await has("[data-quick-add-panel] a[href^='/humeur']")) && !(await has("[data-quick-add-panel] a[href^='/nutrition']")), "quick add without them");
  assert.ok(await has("[data-quick-sport]"), "sport stays in quick add");
  await shot("add-off-fr-dark-390");

  await go("/dashboard");
  await click("[data-mobile-more]");
  await until(() => has("[data-mobile-more-panel] a[href='/profil/modules']"), "More leads to My modules", 10000);

  // Their own addresses lead back to the switches; their reminders are not offered.
  for (const route of ["/nutrition", "/humeur", "/sommeil", "/bilan"]) await go(route, "/profil/modules");
  await go("/profil/notifications");
  for (const kind of ["water", "mood", "sleep", "review"]) assert.ok(!(await has(`[data-notify-kind=${kind}]`)), `no ${kind} reminder`);
  assert.ok(await has("[data-notify-kind=habits]"), "habit reminders stay");
  await go("/habits");

  // The review back on alone: only habits and sport in it, no goal for the others.
  await go("/profil/modules");
  await toggle("bilan", true);
  await go("/bilan");
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-review-stat]')].map((c) => c.dataset.reviewStat)"), ["habits", "sport"]);
  for (const goal of ["bedtime", "sleep7", "protein", "moodDaily"]) assert.ok(!(await has(`[data-review-goal=${goal}]`)), `no ${goal} goal`);
  assert.ok(await evaluate("!document.querySelector('[data-review-score]').textContent.includes('humeur')"), "the chart no longer names the mood");
  await shot("review-fr-dark-390");

  // Everything back: the data was kept.
  await go("/profil/modules");
  for (const key of ["nutrition", "humeur", "sommeil"]) await toggle(key, true);
  assert.deepEqual(profile.modules_off, []);
  await go("/dashboard");
  assert.ok(await evaluate("document.querySelector('[data-home-day]').textContent.includes('kcal')"), "the meals are back");
  await go("/sommeil");
  assert.ok(await has("[data-sleep-links]"), "sleep and mood back");

  profile.language = "ar"; profile.theme = "light";
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 844, deviceScaleFactor: 1, mobile: true });
  await go("/profil/modules");
  await noOverflow("arabic 320");
  assert.ok(await evaluate("!document.body.innerText.includes('modules.')"), "no missing text");
  await shot("on-ar-light-320");
  profile.language = "fr";
}
