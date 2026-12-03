import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The 3D exercise figure in the app, Edge headless with SwiftShader WebGL: an exercise sheet
 * (render, views, play/pause), a sheet without photographs, and the 3D stills of the library.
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

  profile.language = "fr"; profile.theme = "dark";
  await size(390);
  // A sheet with photographs (premium layout): the 3D opens the demonstration tab.
  await go("/sport/exercises/strength-tractions");
  await until(() => evaluate("!!document.querySelector('[data-exercise-3d=\"strength-tractions\"]')"), "3D section on the sheet");
  await until(() => evaluate("!document.querySelector('[data-exercise-3d-state]') && !!document.querySelector('[data-exercise-3d-view]')"), "3D ready");
  const drawn = await evaluate(`(() => { const c = document.querySelector('[data-exercise-3d] canvas'); return c.width > 100 && c.height > 100; })()`);
  assert.ok(drawn, "canvas sized");
  assert.ok(await evaluate("document.querySelector('[data-exercise-3d]').innerText.includes('Grand dorsal')"), "working muscles named");
  await evaluate("document.querySelector('[data-exercise-3d]').scrollIntoView({ block: 'start' })");
  await shot("tractions-trois-fr-dark-390");
  await evaluate("document.querySelector('[data-exercise-3d-view=face]').click()");
  assert.equal(await evaluate("document.querySelector('[data-exercise-3d-view=face]').getAttribute('aria-pressed')"), "true", "view picked");
  await pause(900);
  await shot("tractions-face-fr-dark-390");
  await evaluate("document.querySelector('[data-exercise-3d-play]').click()");
  assert.equal(await evaluate("document.querySelector('[data-exercise-3d-play]').getAttribute('aria-pressed')"), "false", "paused");

  // A sheet without photographs (classic layout): the 3D replaces the missing picture.
  await go("/sport/exercises/strength-dips-triceps");
  await until(() => evaluate("!!document.querySelector('[data-exercise-3d=\"strength-dips-triceps\"]') && !document.querySelector('[data-exercise-3d-state]')"), "3D on a sheet without photos");
  await evaluate("document.querySelector('[data-exercise-3d]').scrollIntoView({ block: 'start' })");
  await evaluate("document.querySelector('[data-exercise-3d-view=profil]').click()");
  await pause(900);
  await shot("dips-profil-fr-dark-390");

  // Light theme and desktop.
  profile.theme = "light"; await size(1440);
  await go("/sport/exercises/strength-squat");
  await until(() => evaluate("!!document.querySelector('[data-exercise-3d]') && !document.querySelector('[data-exercise-3d-state]')"), "3D on desktop");
  assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), "no overflow on desktop");
  await evaluate("document.querySelector('[data-exercise-3d]').scrollIntoView({ block: 'center' })");
  await shot("squat-fr-light-1440");

  // The library: 3D stills appear as cards scroll into view.
  profile.theme = "dark"; await size(390);
  await go("/sport/exercises");
  await until(() => evaluate("document.querySelectorAll('[data-exercise-3d-still=ready]').length >= 4"), "3D stills drawn in the library", 45000);
  assert.equal(await evaluate("document.querySelectorAll('[data-exercise-3d-still] img:not([src])').length"), 0, "no broken pictures");
  await shot("library-fr-dark-390");
  result.stills = await evaluate("document.querySelectorAll('[data-exercise-3d-still=ready]').length");
}
