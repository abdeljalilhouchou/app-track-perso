import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Offline mode, Edge headless with the network really cut (DevTools offline emulation):
 * pages come from the service worker's copy, the bar shows, a habit ticked offline waits
 * in the outbox, and the "+" greys out what needs the network. Nothing is sent: the outbox
 * is emptied before the network comes back, so the harness still sees no writes.
 */
export async function checkOffline({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, output, appPort, mockPort }) {
  const result = results.offline = { screenshots: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route.split("?")[0]); };
  const shot = async (name) => {
    await pause(500);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `offline-${name}.webp`));
    result.screenshots.push(`offline-${name}.webp`);
  };
  const network = (offline) => send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  profile.language = "fr"; profile.theme = "dark";
  // A profile photo in (mock) Supabase Storage, another origin than the app.
  const avatar = `http://127.0.0.1:${mockPort}/storage/v1/object/public/avatars/qa/avatar.jpg`;
  profile.avatar_url = avatar;
  await send("Network.enable", {});
  await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 844, deviceScaleFactor: 1, mobile: true });

  // Online: the service worker takes control, then keeps a copy of each page opened.
  await go("/habits");
  await until(() => evaluate("navigator.serviceWorker?.controller !== null && navigator.serviceWorker?.controller !== undefined"), "service worker in control", 30000);
  await evaluate("localStorage.removeItem('track-perso:outbox')");
  for (const route of ["/dashboard", "/habits"]) {
    await go(route);
    await until(() => evaluate(`caches.open('track-perso-pages').then((c) => c.match(location.origin + '${route}')).then(Boolean)`), `copy of ${route} kept`);
  }
  assert.equal(await evaluate("!!document.querySelector('[data-offline-bar]')"), false, "no bar online");
  await until(() => evaluate(`caches.open('track-perso-pages').then((c) => c.match(${JSON.stringify(avatar)})).then(Boolean)`), "profile photo kept", 25000);
  const errorsBefore = results.consoleErrors.length;

  // Network cut.
  await network(true);
  await until(() => evaluate("navigator.onLine === false && document.querySelector('[data-offline-bar]')?.dataset.offlineBar === 'offline'"), "offline bar");
  // Tick a habit that is not done: it waits, and shows as done.
  const name = await evaluate("[...document.querySelectorAll('[data-habit-card]')].find((c) => c.querySelector('[data-habit-toggle][aria-pressed=false]'))?.dataset.habitCard ?? null");
  assert.ok(name, "an unticked habit to tick");
  await evaluate(`document.querySelector('[data-habit-card="${name}"] [data-habit-toggle]').click()`);
  await until(() => evaluate(`document.querySelector('[data-habit-card="${name}"]')?.dataset.habitWaiting === 'true'`), "habit waiting");
  assert.equal(await evaluate(`document.querySelector('[data-habit-card="${name}"] [data-habit-toggle]').getAttribute('aria-pressed')`), "true", "shown as done");
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('track-perso:outbox')).length"), 1, "one action waiting");
  await until(() => evaluate("document.querySelector('[data-offline-bar]').innerText.includes('1 en attente')"), "bar counts it");
  await evaluate("scrollTo(0, 0)");
  await shot("habits-waiting-375");

  // A reload without network: the phone's copy, with the tick still shown.
  await go("/habits");
  await until(() => evaluate(`!!document.querySelector('[data-habit-card="${name}"]') && document.querySelector('[data-offline-bar]')?.innerText.includes('Données de')`), "page from the copy, with its time");
  await until(() => evaluate(`document.querySelector('[data-habit-card="${name}"]')?.dataset.habitWaiting === 'true'`), "still waiting after reload", 8000);
  await shot("habits-reload-375");
  // The photo is answered from the copy (a network error would leave no response at all).
  assert.ok(await evaluate(`fetch(${JSON.stringify(avatar)}, { mode: "no-cors" }).then(() => true, () => false)`), "photo served offline");

  // The "+": food needs the network.
  await evaluate("document.querySelector('.quick-add-button')?.click()");
  await until(() => evaluate("!!document.querySelector('[data-quick-food-offline]')"), "food greyed out");
  await shot("quick-375");

  // A page never opened is not there: the offline screen.
  await go("/sommeil");
  await until(() => evaluate("document.title.length > 0 && (document.body.innerText.toLowerCase().includes('hors ligne') || document.body.innerText.toLowerCase().includes('offline'))"), "offline screen for an unknown page");

  // Back online with nothing waiting (no write may reach the fixtures).
  await evaluate("localStorage.removeItem('track-perso:outbox')");
  await network(false);
  await go("/habits");
  await until(() => evaluate("navigator.onLine && !document.querySelector('[data-offline-bar]')"), "bar gone online");
  // The failed fetches while offline are expected.
  result.offlineErrors = results.consoleErrors.splice(errorsBefore).length;
  profile.avatar_url = null;
}
