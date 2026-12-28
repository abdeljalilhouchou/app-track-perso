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
  assert.equal(await evaluate("[...document.querySelectorAll('[data-core-switch]')].filter((b) => b.getAttribute('aria-checked') === 'true').length"), 5, "all on by default");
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

  await go("/profil/modules");
  await toggle("objectifs", false);
  await go("/dashboard");
  await click("[data-mobile-more]");
  await until(() => has("[data-mobile-more-panel] a[href='/profil/modules']"), "More leads to My modules", 10000);
  assert.ok(!(await has("[data-modules-move]")), "nothing to move");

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
  for (const key of ["nutrition", "humeur", "sommeil", "objectifs"]) await toggle(key, true);
  assert.deepEqual(profile.modules_off, []);
  await go("/dashboard");
  assert.ok(await evaluate("document.querySelector('[data-home-day]').textContent.includes('kcal')"), "the meals are back");
  await go("/sommeil");
  assert.ok(await has("[data-sleep-links]"), "sleep and mood back");

  // One line that slides, each module moved where the person wants.
  const row = "[data-modules-row]", order = () => evaluate("[...document.querySelectorAll('[data-modules-row] li')].map((li) => li.dataset.module.slice(1))");
  const spot = (name) => evaluate(`(() => { const r = document.querySelector("[data-module='/${name}'] i").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const touch = (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const saved = async (label) => { const shown = await order(); await until(() => (profile.modules_order ?? []).filter((name) => shown.includes(name)).join() === shown.join(), `saved: ${label}`, 10000); };
  const open = async () => { await click("[data-mobile-more]"); await until(() => has(row), "the line", 10000); await pause(700); };
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await go("/dashboard"); await open();
  const first = ["nutrition", "humeur", "sommeil", "bilan", "objectifs"];
  assert.deepEqual((await order()).slice(0, 5), first);
  assert.ok(await evaluate(`document.querySelector("${row}").scrollWidth > document.querySelector("${row}").clientWidth`), "one line, longer than the screen");
  assert.equal(await evaluate("new Set([...document.querySelectorAll('[data-modules-row] li')].map((li) => li.offsetTop)).size"), 1, "a single line");
  await shot("line-fr-dark-390");
  // A swipe slides the line: nothing moves, nothing opens.
  let p = await spot("bilan");
  await touch("touchStart", p.x, p.y);
  for (let i = 1; i <= 8; i += 1) { await touch("touchMove", p.x - i * 20, p.y); await pause(16); }
  await touch("touchEnd"); await pause(500);
  assert.ok(await evaluate(`document.querySelector("${row}").scrollLeft > 40`), "the line slides");
  assert.deepEqual((await order()).slice(0, 5), first); assert.equal(await evaluate("location.pathname"), "/dashboard");
  await evaluate(`document.querySelector("${row}").scrollLeft = 0`); await pause(200);
  // A long press lifts a module, which stays under the finger; the others make room.
  p = await spot("humeur");
  await touch("touchStart", p.x, p.y); await pause(560);
  assert.ok(Math.abs((await spot("humeur")).y - p.y) < 14, "the line stays under the finger");
  for (let i = 1; i <= 10; i += 1) { await touch("touchMove", p.x + i * 14, p.y); await pause(16); }
  await pause(300); await shot("lifted-fr-dark-390");
  await touch("touchEnd"); await pause(400);
  assert.deepEqual((await order()).slice(0, 5), ["nutrition", "sommeil", "bilan", "humeur", "objectifs"]);
  assert.equal(await evaluate("location.pathname"), "/dashboard", "moving never opens a module");
  await saved("put down");
  // Held at the edge, it goes to the very end.
  p = await spot("nutrition");
  await touch("touchStart", p.x, p.y); await pause(300);
  for (let i = 1; i <= 10; i += 1) { await touch("touchMove", p.x + ((368 - p.x) * i) / 10, p.y); await pause(16); }
  await pause(1800); await touch("touchEnd"); await pause(400);
  assert.equal((await order()).at(-1), "nutrition"); await saved("the end");
  // The arrows, then the keyboard.
  await click("[data-modules-before]"); await pause(300);
  assert.equal((await order()).at(-2), "nutrition"); await saved("arrow");
  await evaluate("document.querySelector(\"[data-module='/nutrition'] a\").focus()");
  for (const type of ["rawKeyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 });
  await pause(300);
  assert.equal((await order()).at(-3), "nutrition"); assert.equal(await evaluate("document.activeElement.closest('li').dataset.module"), "/nutrition", "the focus follows");
  await shot("moving-fr-dark-390"); await saved("keyboard");
  await click("[data-modules-move]"); assert.ok(!(await has("[data-modules-before]")), "done");
  // Kept after a reload, also in the menu of large screens; a tap opens the module again.
  const kept = await order();
  await go("/dashboard"); await open();
  assert.deepEqual(await order(), kept);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('aside nav a')].map((a) => a.getAttribute('href').slice(1))"), ["dashboard", "habits", "sport", ...kept, "profil"]);
  await click("[data-module='/sommeil'] a"); await until(() => evaluate("location.pathname === '/sommeil'"), "a tap opens", 20000);
  assert.ok(!(await has(row)), "the panel closes");
  await open(); assert.equal(await evaluate("document.querySelector('[data-modules-row] [aria-current=page]').closest('li').dataset.module"), "/sommeil");

  profile.language = "ar"; profile.theme = "light";
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 844, deviceScaleFactor: 1, mobile: true });
  await go("/profil/modules");
  await noOverflow("arabic 320");
  assert.ok(await evaluate("!document.body.innerText.includes('modules.')"), "no missing text");
  await shot("on-ar-light-320");
  // Read from the right in Arabic: the first module is on the right, and "later" goes to the left.
  await go("/dashboard"); await open();
  const [a, b] = await order();
  assert.ok((await spot(a)).x > (await spot(b)).x, "right to left");
  p = await spot(a);
  await touch("touchStart", p.x, p.y); await pause(560);
  for (let i = 1; i <= 8; i += 1) { await touch("touchMove", p.x - i * 10, p.y); await pause(16); }
  await pause(200); await touch("touchEnd"); await pause(400);
  assert.deepEqual((await order()).slice(0, 2), [b, a]); await saved("arabic");
  await noOverflow("the line in arabic"); await shot("line-ar-light-320");
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  profile.modules_order = [];
  profile.language = "fr";
}
