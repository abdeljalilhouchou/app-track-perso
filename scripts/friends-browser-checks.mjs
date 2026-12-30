import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { CHALLENGE, PERSON, TOKEN } from "./friends-fixture.mjs";

/**
 * Friends, Edge headless against the fixture mock, which keeps what is written: the weeks as they
 * are shared (and nothing else in the page), an encouragement, an invitation sent and one received,
 * what a friend sees, a challenge accepted, stopped and offered, removing a friend, then small
 * phones, both themes, Arabic, a wide screen, and the module off.
 */
export async function checkFriends({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, output, appPort, uid }) {
  const result = results.friends = { screenshots: [] };
  const until = (check, label, timeout = 30000) => waitUntil(check, label, timeout);
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const has = (selector) => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const text = (selector) => evaluate(`(document.querySelector(${JSON.stringify(selector)})?.innerText ?? "").replace(/[\\u00a0\\u202f]/g, " ").replace(/[\\u2068\\u2069]/g, "").trim()`);
  const live = (selector) => until(() => evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); return !!e && !e.disabled && Object.keys(e).some((k) => k.startsWith('__reactProps$')); })()`), `${selector} ready`);
  const click = async (selector) => { await live(selector); await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); };
  const type = async (selector, value) => { await live(selector); await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); })()`); };
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const shot = async (name) => {
    assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${name}`); await pause(1400);
    const clip = await evaluate("({ x: 0, y: 0, width: innerWidth, height: Math.min(document.documentElement.scrollHeight, 2600), scale: 1 })");
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `friends-${name}.webp`)); result.screenshots.push(`friends-${name}.webp`);
  };
  const mine = (n) => tables.friends.find((row) => row.user_id === uid && row.friend_id === PERSON(n));
  const secrets = async (label) => assert.ok(!(await evaluate("/SECRET|secret@|61\\.7/.test(document.documentElement.outerHTML)")), `nothing private in the page: ${label}`);

  profile.language = "fr"; profile.theme = "light"; await size(390);
  await go("/amis"); await secrets("list");
  assert.equal(await evaluate("document.querySelectorAll('.fr-people [data-friend]').length"), 4, "me and three friends");
  assert.match(await text(`[data-friend-card="${PERSON(1)}"]`), /Course\s+\d sorties? · [\d,]+ km[\s\S]*Méditation\s+9 jours de suite/);
  const feed = await text("[data-friends-today]"); for (const words of [/Sara : 8,2 km de course/, /Mehdi : séance de musculation/, /Mehdi t’encourage/]) assert.match(feed, words);
  assert.ok(!/300/.test(feed), "what Sara keeps for herself stays out"); await shot("list-fr-light-390");
  await click("[data-friend-cheer]"); await until(() => tables.friend_cheers.some((row) => row.from_id === uid && row.to_id === PERSON(1)), "encouraged"); await until(async () => /Envoyé/.test(await text("[data-friend-cheer]")), "said");
  await click("[data-friend-cheer]"); await pause(500); assert.equal(tables.friend_cheers.filter((row) => row.from_id === uid).length, 1, "once a day");
  await click(`[data-friend="${PERSON(3)}"]`); await until(async () => /Un ami ne partage rien/.test(await text(`[data-friend-card="${PERSON(3)}"]`)), "nothing shared"); await shot("nothing-fr-light-390");
  await click("[data-friend=me]"); await until(() => has("[data-friend-card=me]"), "my week"); await shot("me-fr-light-390");

  // An invitation: made, copied, cancelled.
  await go("/amis/inviter"); await click("[data-friend-create]"); await until(() => has("[data-friend-qr]"), "code drawn");
  assert.match(await evaluate("document.querySelector('[data-friend-url]').dataset.friendUrl"), /\/amis\/invitation\/[0-9a-f]{32}$/); await shot("invite-fr-light-390");
  const clipboard = (body) => evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { ${body} } } })`);
  await clipboard("throw new Error()"); await click("[data-friend-copy]"); await until(() => evaluate("getSelection().toString().includes('/amis/invitation/')"), "refused: the link is selected");
  await clipboard("window.__copied = text"); await click("[data-friend-copy]"); await until(() => evaluate("window.__copied === document.querySelector('[data-friend-url]').dataset.friendUrl"), "the whole link"); await until(async () => /Copié/.test(await text("[data-friend-copy]")), "copied");
  await click("[data-friend-create]"); await until(() => evaluate("document.querySelectorAll('[data-friend-pending]').length === 2"), "a second link");
  await click("[data-friend-cancel]"); await until(() => tables.friend_invites.length === 1, "cancelled");
  // One received, pasted in the app.
  tables.friend_invites.push({ id: "d0d0d0d0-0000-4000-8000-000000000001", user_id: PERSON(4), token: TOKEN, created_at: new Date().toISOString(), expires_at: "2999-01-01T00:00:00Z", used_at: null });
  await type("#friend-link", "bonjour"); await evaluate("document.querySelector('[data-friend-paste]').requestSubmit()"); await until(async () => /pas une invitation/.test(await text("[data-friend-paste]")), "refused");
  await type("#friend-link", `Rejoins-moi https://x.example/amis/invitation/${TOKEN}`); await evaluate("document.querySelector('[data-friend-paste]').requestSubmit()");
  await until(() => has("[data-friend-invitation=open]"), "invitation"); assert.match(await text("main h1"), /Karim t’invite/); await shot("invitation-fr-light-390");
  await click("[data-friend-accept]"); await until(() => has("[data-friend-invitation=done]"), "accepted"); assert.match(await text("main h1"), /Karim et toi êtes amis/); assert.deepEqual(mine(4).shares, [], "nothing shared at first"); await shot("accepted-fr-light-390");
  await click("[data-friend-choose]"); await until(() => has("[data-friend-share-page]"), "to the choice");
  await go("/amis/invitation/ffffffffffffffffffffffffffffffff"); assert.ok(await has("[data-friend-problem=unknown]")); await shot("problem-fr-light-390");

  // What Sara sees: three quick taps, all kept.
  await go(`/amis/${PERSON(1)}/partage`); assert.match(await text("[data-friend-preview]"), /2 sur/); await shot("share-fr-light-390");
  for (const share of ["strength", "calisthenics", "running"]) await click(`[data-friend-switch=${share}]`);
  await until(() => mine(1).shares.includes("calisthenics") && mine(1).shares.includes("strength") && !mine(1).shares.includes("running"), "the last choice wins");
  await click("[data-friend-hide]"); await until(() => mine(1).shares.length === 0, "all hidden"); await until(async () => /Seulement ton nom/.test(await text("[data-friend-preview]")), "preview empty");

  // The challenge: asked, taken, stopped, and another offered.
  await go(`/amis/defi/${CHALLENGE}`); assert.match(await text("main"), /Sara te propose ce défi/); assert.ok(!(await has(".fr-dial")), "no figure before accepting"); await shot("asked-fr-light-390");
  await click("[data-friend-take]"); await until(() => has(".fr-dial"), "started"); await until(async () => /^60,2/.test(await text(".fr-dial b")), "34.2 + 26"); assert.match(await text(".fr-two"), /34,2 km[\s\S]*26 km/); await secrets("challenge"); await shot("challenge-fr-light-390");
  await go("/amis"); await shot("list-challenge-fr-light-390");
  profile.theme = "dark"; await go("/amis"); await shot("list-fr-dark-390"); await go(`/amis/defi/${CHALLENGE}`); await shot("challenge-fr-dark-390"); await go(`/amis/${PERSON(1)}/partage`); await shot("share-fr-dark-390"); await go("/amis/inviter"); await shot("invite-fr-dark-390");
  profile.language = "ar"; await size(320); for (const [name, route] of [["list", "/amis"], ["challenge", `/amis/defi/${CHALLENGE}`], ["share", `/amis/${PERSON(1)}/partage`]]) { await go(route); await shot(`${name}-ar-dark-320`); }
  profile.language = "en"; profile.theme = "light"; await size(1440, 900); await go("/amis"); await shot("list-en-light-1440");
  profile.language = "fr"; await size(390); await go(`/amis/defi/${CHALLENGE}`); await click("[data-friend-stop]"); await until(() => has("[role=alertdialog]"), "asked first"); await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()");
  await until(() => tables.friend_challenges.length === 0, "stopped"); await until(() => evaluate("location.pathname === '/amis'"), "back");
  await go(`/amis/defi/nouveau?ami=${PERSON(2)}`); await type("[data-friend-target]", "0"); await click("[data-friend-propose]"); await until(() => has("#challenge-target-error"), "a real number"); await type("[data-friend-target]", "42"); await shot("new-challenge-fr-light-390");
  await click("[data-friend-propose]"); await until(() => tables.friend_challenges.some((row) => row.other_id === PERSON(2) && row.target === 42), "offered"); await until(() => has("[data-friend-challenge-page]"), "opened");

  // A friend removed; the module off for a friend, then for me; nobody yet; the table missing.
  await go(`/amis/${PERSON(1)}/partage`); await click("[data-friend-remove]"); await until(() => has("[role=alertdialog]"), "asked first"); await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()"); await until(() => !mine(1), "removed"); await until(() => evaluate("location.pathname === '/amis'"), "back");
  await go(`/amis/${PERSON(1)}/partage`, "/amis");
  const friend = tables.profiles.find((row) => row.id === PERSON(2)); friend.modules_off = ["amis"]; await go("/amis"); assert.match(await text(`[data-friend-card="${PERSON(2)}"]`), /en pause/); friend.modules_off = [];
  const kept = tables.friends; tables.friends = []; await go("/amis"); assert.ok(await has("[data-friends-empty]")); await shot("empty-fr-light-390");
  tables.friends = "missing"; await go("/amis"); assert.ok(await has("[data-friends-schema]"), "before the migration"); await go("/amis/inviter", "/amis"); tables.friends = kept;
  profile.modules_off = ["amis"]; await go("/amis", "/profil/modules"); profile.modules_off = [];
  // Opened before signing in: the home page opens it again, once.
  await send("Network.setCookie", { name: "friend_invite", value: TOKEN, url: `http://127.0.0.1:${appPort}`, path: "/" });
  await navigatePage(`http://127.0.0.1:${appPort}/dashboard`); await ready(`/amis/invitation/${TOKEN}`); await go("/dashboard");
}
