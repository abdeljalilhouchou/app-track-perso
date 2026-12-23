import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";

/**
 * The Notes module, Edge headless against the fixture mock: Profile > My modules, the list with
 * pinned notes and tags, a note edited and saved by itself, a checklist ticked to the end, a new
 * note, the search, the capture from the "+" (also offline), the home tile, Arabic and light,
 * the desktop sidebar, and the module turned off. Saves reach the mock, which stores nothing.
 */
export async function checkNotes({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, requests, output, appPort }) {
  const result = results.notes = { screenshots: [], saved: [] };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route, landing = route.split("?")[0]) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(landing); };
  const shot = async (name, wait = 700) => {
    await pause(wait);
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, `notes-${name}.webp`));
    result.screenshots.push(`notes-${name}.webp`);
  };
  const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ' + ${JSON.stringify(selector)}); el.click(); })()`);
  const type = (selector, value) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const submit = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).closest('form').requestSubmit()`);
  const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent.replace(/\\s+/g, ' ').trim() ?? null`);
  const noOverflow = async (label) => assert.ok(await evaluate("document.documentElement.scrollWidth - innerWidth <= 1"), `no sideways scroll: ${label}`);
  const posts = (table) => requests.filter((request) => request.method === "POST" && request.resource === `/rest/v1/${table}`).length;
  const meeting = tables.notes[2].id, suitcase = tables.notes[6].id;

  // Profile > My modules: Notes is on, with its link.
  profile.language = "fr"; profile.theme = "dark";
  await size(390); await go("/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-notes-switch]').getAttribute('aria-checked')"), "true", "Notes on");
  assert.ok(await evaluate("!!document.querySelector('[data-notes-open]')"), "open link");
  await evaluate("document.querySelector('[data-notes-module]').scrollIntoView({ block: 'center' })");
  await shot("modules-fr-dark-390");

  // The list: two pinned notes, then the days; a tag keeps only its notes.
  await go("/notes");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 7"), "seven notes");
  assert.equal(await evaluate("document.querySelectorAll('[data-notes-pinned] [data-note-card]').length"), 2, "two pinned");
  assert.ok(await evaluate("document.querySelectorAll('[data-notes-day]').length >= 3"), "grouped by day");
  assert.match(await text("[data-notes-day]"), /Aujourd’hui/, "today first");
  await noOverflow("list 390");
  await shot("list-fr-dark-390", 1400);
  await click("[data-notes-tag=travail]");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 1"), "one note with #travail");
  await shot("list-tag-fr-dark-390");
  await click("[data-notes-tag='']");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 7"), "all notes again");

  // A note opens filled in; a change is saved by itself, once.
  await click(`[data-note-card="${meeting}"]`);
  await until(() => evaluate(`location.pathname === '/notes/${meeting}' && document.querySelector('[data-note-title]')?.value === 'Réunion client'`), "note opened");
  const beforeEdit = posts("notes");
  await type("[data-note-body]", "Envoyer le devis avant vendredi.\nDemander le planning de janvier.\nRelancer lundi.");
  await until(() => evaluate("document.querySelector('[data-note-status]')?.dataset.noteStatus === 'saved'"), "saved by itself");
  assert.equal(posts("notes"), beforeEdit + 1, "one save for the change");
  await click("[data-note-color=violet]");
  await until(() => evaluate("document.querySelector('[data-note-sheet]').classList.contains('nt-violet')"), "colour changed");
  await until(() => posts("notes") === beforeEdit + 2, "colour saved");
  await noOverflow("editor 390");
  await shot("editor-fr-dark-390", 900);
  result.saved.push("edit");

  // The checklist: each tick saves; the last one celebrates.
  await go(`/notes/${suitcase}`);
  await until(() => evaluate("document.querySelectorAll('[data-note-item]').length === 3"), "three items");
  for (const item of ["i0", "i1", "i2"]) await click(`[data-note-item-toggle="${item}"]`);
  await until(() => evaluate("!!document.querySelector('.nt-confetti') && /Tout est prêt/.test(document.querySelector('[data-note-progress]').textContent)"), "all ticked, confetti");
  await shot("checklist-done-fr-dark-390", 500);
  await until(() => evaluate("document.querySelector('[data-note-status]')?.dataset.noteStatus === 'saved'"), "checklist saved");
  await type("[data-note-item-input]", "Chargeur");
  await submit("[data-note-item-input]");
  await until(() => evaluate("document.querySelectorAll('[data-note-item]').length === 4 && /3 sur 4/.test(document.querySelector('[data-note-progress]').textContent)"), "item added");
  result.saved.push("checklist");

  // A new note: title, text, a tag of its own and a colour, saved as one note.
  await go("/notes/nouvelle");
  await until(() => evaluate("!!document.querySelector('[data-note-title]')"), "new note");
  const beforeNew = posts("notes");
  await type("[data-note-title]", "Idées week-end");
  await type("[data-note-body]", "Randonnée à Ifrane, ou plage à Dar Bouazza.");
  await type("[data-note-tag-input]", "Sorties");
  await submit("[data-note-tag-input]");
  await until(() => evaluate("document.querySelector('[data-note-tag=sorties]')?.getAttribute('aria-pressed') === 'true'"), "own tag added");
  await click("[data-note-color=green]");
  await until(() => evaluate("document.querySelector('[data-note-status]')?.dataset.noteStatus === 'saved'"), "new note saved");
  assert.ok(posts("notes") > beforeNew, "new note sent");
  await shot("new-fr-dark-390", 900);
  result.saved.push("new");

  // Search: accents and case ignored, the words lit up.
  await go("/notes/recherche");
  await type("[data-notes-search-input]", "GARAG");
  await until(() => evaluate("document.querySelector('[data-notes-search-count]')?.textContent === '1 note' && !!document.querySelector('[data-note-mark]')"), "found and highlighted");
  await type("[data-notes-search-input]", "maman souk");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 1"), "every word");
  await type("[data-notes-search-input]", "zzzz");
  await until(() => evaluate("!!document.querySelector('[data-notes-search-none]')"), "nothing found");
  await type("[data-notes-search-input]", "");
  await click("[data-notes-scope=lists]");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 2"), "lists only");
  await click("[data-notes-scope=all]");
  await type("[data-notes-search-input]", "devis");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 1"), "search devis");
  await noOverflow("search 390");
  await shot("search-fr-dark-390", 900);

  // The home tile and the capture from the "+".
  await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-home-tile=notes]')"), "home tile");
  await evaluate("document.querySelector('[data-home-tile=notes]').scrollIntoView({ block: 'center' })");
  assert.match(await text("[data-home-tile=notes]"), /Notes du jour/);
  assert.match(await text("[data-home-tile=notes]"), /Réunion client/, "today's notes");
  await shot("home-tile-fr-dark-390", 1500);
  await click("[data-quick-add]");
  await until(() => evaluate("!!document.querySelector('[data-quick-note]')"), "note tile in the +");
  await shot("quick-add-fr-dark-390");
  await click("[data-quick-note]");
  await until(() => evaluate("!!document.querySelector('[data-note-quick]')"), "quick sheet");
  await type("[data-note-quick-text]", "Appeler le garage demain matin");
  await click("[data-note-quick-tag=a-faire]");
  await shot("quick-sheet-fr-dark-390");
  const beforeQuick = posts("notes");
  await click("[data-note-quick-save]");
  await until(() => evaluate("!document.querySelector('[data-note-quick]')"), "quick sheet closed");
  assert.equal(posts("notes"), beforeQuick + 1, "quick note sent once");
  result.saved.push("quick");

  // Offline: the note stays on the phone, then leaves when the network is back.
  await send("Network.enable");
  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await until(() => evaluate("navigator.onLine === false"), "offline");
  await click("[data-quick-add]");
  await until(() => evaluate("!!document.querySelector('[data-quick-note]')"), "note tile offline");
  await click("[data-quick-note]");
  await until(() => evaluate("!!document.querySelector('[data-note-quick]')"), "quick sheet offline");
  await type("[data-note-quick-text]", "Idée hors ligne");
  const beforeOffline = posts("notes");
  await click("[data-note-quick-save]");
  await until(() => evaluate("JSON.parse(localStorage.getItem('track-perso:outbox') || '[]').some((entry) => entry.kind === 'note')"), "kept on the phone");
  assert.equal(posts("notes"), beforeOffline, "nothing sent offline");
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await until(() => evaluate("!localStorage.getItem('track-perso:outbox')"), "sent when back online", 30000);
  assert.equal(posts("notes"), beforeOffline + 1, "offline note sent once");
  result.saved.push("offline");

  // Arabic and light, then the desktop with the sidebar link.
  profile.language = "ar"; profile.theme = "light";
  await size(360); await go("/notes");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 7"), "arabic list");
  await noOverflow("list ar 360");
  await shot("list-ar-light-360", 1400);
  await go(`/notes/${suitcase}`);
  await until(() => evaluate("document.querySelectorAll('[data-note-item]').length === 3"), "arabic checklist");
  await noOverflow("editor ar 360");
  await shot("checklist-ar-light-360", 900);
  profile.language = "fr";

  // French light phone: the list, a new note, the search, the home tile and the quick sheet.
  await size(390); await go("/notes");
  await until(() => evaluate("document.querySelectorAll('[data-note-card]').length === 7"), "light list");
  await shot("list-fr-light-390", 1400);
  await go("/notes/nouvelle");
  await until(() => evaluate("!!document.querySelector('[data-note-editor]')"), "light editor");
  await shot("new-fr-light-390", 900);
  await go("/notes/recherche");
  await type("[data-notes-search-input]", "devis");
  await until(() => evaluate("!!document.querySelector('[data-note-mark]')"), "light search");
  await shot("search-fr-light-390", 900);
  await go("/dashboard");
  await until(() => evaluate("!!document.querySelector('[data-home-tile=notes]')"), "light home tile");
  await evaluate("document.querySelector('[data-home-tile=notes]').scrollIntoView({ block: 'center' })");
  await shot("home-tile-fr-light-390", 1500);
  await click("[data-quick-add]");
  await until(() => evaluate("!!document.querySelector('[data-quick-note]')"), "light + panel");
  await click("[data-quick-note]");
  await until(() => evaluate("!!document.querySelector('[data-note-quick]')"), "light quick sheet");
  await type("[data-note-quick-text]", "Rappeler la banque");
  const quickColors = await evaluate("(() => { const sheet = document.querySelector('.budget-sheet'); return { bg: getComputedStyle(sheet).backgroundImage, ink: getComputedStyle(sheet).color }; })()");
  assert.match(quickColors.bg, /rgb\(255, 255, 255\)/, "light quick sheet");
  assert.ok(quickColors.ink.match(/\d+/g).map(Number).reduce((a, b) => a + b) < 300, "dark text on the light quick sheet");
  await shot("quick-sheet-fr-light-390");
  await size(320); await go("/notes");
  await noOverflow("list 320");
  await size(1440); await go("/notes");
  assert.ok(await evaluate("[...document.querySelectorAll('aside a[href=\"/notes\"]')].some((link) => link.getClientRects().length)"), "sidebar link on desktop");
  await shot("list-fr-light-1440", 1400);

  // Every save reached the database encrypted, with nothing readable beside it.
  const sent = (tables.sentNotes ?? []).flat();
  assert.ok(sent.length >= 4, "saves captured");
  for (const row of sent) {
    assert.match(row.secret ?? "", /^v1\./, "saved encrypted");
    assert.deepEqual([row.title, row.body, row.tags, row.items], ["", "", [], []], "nothing readable is sent");
  }
  // A note that cannot be decrypted: a message, never an empty note that could be saved over.
  const errorsBefore = results.consoleErrors.length;
  const goodSecret = tables.notes[2].secret;
  tables.notes[2].secret = `${goodSecret.slice(0, -4)}AAAA`;
  await go(`/notes/${meeting}`);
  await until(() => evaluate("/déchiffrées|decrypted|تشفيرها/.test(document.querySelector('[data-notes-schema]')?.textContent ?? '') && !document.querySelector('[data-note-title]')"), "locked message");
  tables.notes[2].secret = goodSecret;
  await go("/notes");
  // next dev repeats the server's own message in the browser: expected here, and nothing else.
  for (const error of results.consoleErrors.splice(errorsBefore)) assert.match(error, /\[notes\] encrypted notes cannot be read/);

  // Off: the pages send to My modules; no tile, no "+" entry, no sidebar link.
  tables.notes_settings[0].enabled = false;
  await size(390); await go("/notes", "/profil/modules");
  assert.equal(await evaluate("document.querySelector('[data-notes-switch]').getAttribute('aria-checked')"), "false", "off");
  await go("/dashboard");
  assert.ok(!(await evaluate("!!document.querySelector('[data-home-tile=notes]')")), "no tile when off");
  await click("[data-quick-add]");
  await until(() => evaluate("!!document.querySelector('[data-quick-add-panel]')"), "+ panel");
  assert.ok(!(await evaluate("!!document.querySelector('[data-quick-note]')")), "no note tile when off");
  tables.notes_settings[0].enabled = true;
  profile.theme = "light";
}
