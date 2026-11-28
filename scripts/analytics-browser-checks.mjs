import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * Usage statistics, Edge headless with a mock analytics service that records every request.
 * Checks the one-time consent sheet, that "No" sends nothing, that the settings switch turns
 * it on, and that what is sent carries no name, email, habit or id: only cleaned pages.
 */
export async function checkAnalytics({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, output, appPort, analyticsRequests }) {
  const result = results.analytics = { cases: [], screenshots: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route.split("?")[0]); };
  const shot = async (name) => {
    await pause(500);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `analytics-${name}.webp`));
    result.screenshots.push(`analytics-${name}.webp`);
  };
  const sent = () => analyticsRequests.filter((r) => r.method === "POST" && /^\/(e|i|batch)(\/|$)/.test(r.path));

  // PostHog ignores headless browsers (its bot filter, wanted in real use): look like a phone.
  await send("Network.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });

  // The sheet, in each look.
  for (const [language, theme, width] of [["fr", "dark", 375], ["fr", "light", 320], ["ar", "dark", 390], ["en", "light", 1440]]) {
    profile.language = language; profile.theme = theme;
    await size(width); await go("/dashboard");
    await evaluate("localStorage.removeItem('track-perso:analytics')");
    await go("/dashboard");
    await until(() => evaluate("!!document.querySelector('[data-consent-sheet]')"), "consent sheet");
    assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no overflow ${language}/${width}`);
    await shot(`${language}-${theme}-${width}`);
    result.cases.push({ language, theme, width });
  }

  // "No": gone for good, nothing sent.
  profile.language = "fr"; profile.theme = "dark";
  await size(375); await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-consent-sheet]')"), "consent sheet again");
  await evaluate("document.querySelector('[data-consent-no]').click()");
  await until(() => evaluate("!document.querySelector('[data-consent-sheet]') && localStorage.getItem('track-perso:analytics') === 'no'"), "no saved");
  await go("/habits");
  await pause(2500);
  assert.equal(await evaluate("!!document.querySelector('[data-consent-sheet]')"), false, "not asked again");
  assert.equal(sent().length, 0, "nothing sent after no");

  // Settings: off, then on.
  await go("/profil/parametres");
  await until(() => evaluate("!!document.querySelector('[data-privacy-settings]')"), "privacy settings");
  assert.equal(await evaluate("document.querySelector('[data-privacy-switch]').getAttribute('aria-checked')"), "false");
  assert.equal(await evaluate("!!document.querySelector('[data-privacy-erase]')"), false, "no erase without a server key");
  await evaluate("document.querySelector('[data-privacy-settings]').scrollIntoView({ block: 'center' })");
  await shot("settings-off-fr-dark-375");
  await evaluate("document.querySelector('[data-privacy-switch]').click()");
  await until(() => evaluate("document.querySelector('[data-privacy-switch]').getAttribute('aria-checked') === 'true'"), "switched on");
  await until(() => sent().length > 0, "first events sent", 20000);

  // Pages with ids and dates: sent cleaned.
  // Events leave in batches every few seconds: stay on each page long enough.
  await go("/humeur?date=2026-11-20");
  await pause(5000);
  await go("/habits");
  await pause(6000);
  const bodies = sent().map((r) => r.body).join("\n");
  result.events = sent().length;
  assert.ok(bodies.includes("$pageview"), "page views sent");
  assert.ok(bodies.includes("/humeur"), "the mood page view was sent");
  assert.ok(!bodies.includes("2026-11-20"), "dates removed from addresses");
  for (const secret of ["QA local", "qa@example.invalid", "11111111-1111-4111-8111-111111111111", "Méditer", "Lire 20 pages", "Courir 30 min"]) {
    assert.ok(!bodies.includes(secret), `never sent: ${secret}`);
  }

  // Off again: stops.
  await go("/profil/parametres");
  await until(() => evaluate("document.querySelector('[data-privacy-switch]')?.getAttribute('aria-checked') === 'true'"), "still on");
  await evaluate("document.querySelector('[data-privacy-switch]').click()");
  await until(() => evaluate("localStorage.getItem('track-perso:analytics') === 'no'"), "switched off");
  // The last batch, taken while it was still on, may still leave: let it go, then count.
  await pause(4000);
  const before = sent().length;
  await go("/dashboard");
  await pause(4000);
  assert.equal(sent().length, before, "nothing sent once off");
  await send("Network.setUserAgentOverride", { userAgent: "" });
}
