import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The 3D demonstrations in the app, Edge headless with SwiftShader WebGL: the player on a sheet
 * (views, pause, time, options, muscles), small phones, Arabic, reduced motion, a device without
 * 3D, and the pictures of the library, which must not load any 3D.
 */
export async function checkExercise3D({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, output, appPort }) {
  const result = results.exercise3d = { screenshots: [] };
  const until = (check, label, timeout = 30000) => waitUntil(check, label, timeout);
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route.split("?")[0]); };
  const shot = async (name) => {
    await pause(600);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `exercise3d-${name}.webp`));
    result.screenshots.push(`exercise3d-${name}.webp`);
  };
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const read = (selector, attribute) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(attribute)})`);
  const time = () => evaluate("Number(document.querySelector('[data-exercise-3d-time]').value)");
  const player = async (key, page = key) => {
    await go(`/sport/exercises/${page}`);
    await until(() => evaluate(`!!document.querySelector('[data-exercise-3d="${key}"] [data-exercise-3d-view]') && !document.querySelector('[data-exercise-3d-state]')`), `3D ready: ${key}`);
    await evaluate("document.querySelector('[data-exercise-3d]').scrollIntoView({ block: 'start' })");
  };
  const fits = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1 && [...document.querySelectorAll('.exercise-3d button, .exercise-3d-time > div span')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && b.scrollWidth <= b.clientWidth + 1; })"), `everything fits: ${label}`);

  profile.language = "fr"; profile.theme = "dark"; await size(390);
  // A sheet with photographs (premium layout): the 3D opens the demonstration tab.
  await player("strength-tractions");
  assert.ok(await evaluate("(() => { const c = document.querySelector('[data-exercise-3d] canvas'); return c.width > 100 && c.height > 100; })()"), "canvas sized");
  assert.ok(await evaluate("document.querySelector('[data-exercise-3d]').innerText.includes('Grand dorsal')"), "working muscles named");
  assert.ok(await evaluate("!!document.querySelector('.exercise-3d-credit a[href*=\"creativecommons.org/licenses/by-sa\"]')"), "credit and licence shown");
  const before = await time(); await pause(700); assert.notEqual(await time(), before, "the repetition goes on");
  await fits("390"); await shot("tractions-trois-fr-dark-390");
  await click("[data-exercise-3d-view=face]");
  assert.equal(await read("[data-exercise-3d-view=face]", "aria-pressed"), "true", "view picked");
  await click("[data-exercise-3d-play]"); assert.equal(await read("[data-exercise-3d-play]", "data-exercise-3d-play"), "paused", "paused");
  await pause(900); const still = await time(); await pause(500); assert.equal(await time(), still, "nothing moves while paused");
  await shot("tractions-face-fr-dark-390");
  // The slider moves the body and names the phase.
  await evaluate("(() => { const s = document.querySelector('[data-exercise-3d-time]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, '900'); s.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await until(() => evaluate("document.querySelector('.exercise-3d-time [data-on]').textContent === 'Descends'"), "phase of the chosen moment");
  await click("[data-exercise-3d-muscle=lats]"); assert.equal(await read("[data-exercise-3d-muscle=lats]", "aria-pressed"), "true", "muscle isolated");
  await click("[data-exercise-3d-view=dos]"); for (const option of ["near", "path"]) { await click(`[data-exercise-3d-option=${option}]`); assert.equal(await read(`[data-exercise-3d-option=${option}]`, "aria-pressed"), "true", option); }
  await pause(900); await shot("tractions-isole-fr-dark-390");

  // A sheet without photographs (classic layout), the narrowest phone, Arabic.
  profile.language = "ar"; await size(360, 740); await player("strength-curl-halteres"); await fits("360 ar"); await shot("curl-ar-dark-360");
  profile.language = "fr"; await player("strength-souleve-de-terre"); await fits("360"); await shot("souleve-fr-dark-360");

  // An exercise of Calisthenics only, then one of both modules opened from Calisthenics.
  await size(390); await player("calisthenics-tuck-planche", "calisthenics-bbbbbbb0-0000-4000-8000-000000000003"); await fits("390 calisthenics"); await shot("planche-groupee-fr-dark-390");
  await player("strength-tractions", "calisthenics-bbbbbbb0-0000-4000-8000-000000000001");

  // Light theme, desktop, and one sheet after another.
  profile.theme = "light"; await size(1440); await player("strength-squat"); await fits("1440"); await shot("squat-fr-light-1440");
  await player("strength-dips-triceps");

  // The person asked for less movement: the figure waits, still, at the effort.
  profile.theme = "dark"; await size(390);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await player("strength-pompes"); assert.equal(await read("[data-exercise-3d-play]", "data-exercise-3d-play"), "paused", "still with reduced motion"); assert.ok(await time() > 100, "shown at the effort");
  await shot("pompes-reduced-390"); await send("Emulation.setEmulatedMedia", { features: [] });

  // No 3D on this device: the picture stays, with the muscles and a way to try again.
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: "const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };" });
  await go("/sport/exercises/strength-presse-a-cuisses");
  await until(() => evaluate("!!document.querySelector('[data-exercise-3d-state=failed]')"), "picture instead of the 3D");
  assert.ok(await evaluate("(() => { const i = document.querySelector('.exercise-3d-poster'); return i.complete && i.naturalWidth === 640 && i.alt.length > 10; })()"), "the picture is there and described");
  assert.ok(await evaluate("document.querySelector('.exercise-3d-muscles').innerText.includes('Quadriceps')"), "muscles still named");
  await evaluate("document.querySelector('[data-exercise-3d]').scrollIntoView({ block: 'start' })"); await shot("sans-3d-390");
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  // Said by three.js because of the lines above, on purpose; anything else still fails the campaign.
  results.consoleErrors = results.consoleErrors.filter((message) => !/Error creating WebGL context/.test(message));

  // The library: light pictures, no 3D downloaded.
  await go("/sport/exercises");
  await until(() => evaluate("[...document.querySelectorAll('[data-exercise-3d-still]')].filter((i) => i.complete && i.naturalWidth).length >= 4"), "pictures in the library", 45000);
  assert.equal(await evaluate("performance.getEntriesByType('resource').filter((e) => /motion-body|male-mobile/.test(e.name)).length"), 0, "no 3D in the library");
  await shot("library-fr-dark-390");
  result.stills = await evaluate("document.querySelectorAll('[data-exercise-3d-still]').length");
}
