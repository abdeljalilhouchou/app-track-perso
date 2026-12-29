import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { addLongHistory } from "./sport-history-fixture.mjs";

/**
 * Running and Calisthenics redesign campaign: Edge headless against the
 * fixture mock, with both discipline schemas enabled. Read-only: the mock
 * rejects writes and the harness asserts none happened.
 * `--shots-prefix=before|after` names the screenshots for comparison.
 */
export async function checkSportModules({ send, evaluate, navigatePage, ready, until: waitUntil, pause, results, profile, tables, uid, requests, output, appPort, setFixture }) {
  const prefix = (process.argv.find((value) => value.startsWith("--shots-prefix=")) ?? "--shots-prefix=after").split("=")[1];
  const result = results.sportModules = { prefix, cases: [], screenshots: [], mode: "Actual application, Edge headless, local fixtures only" };
  const until = (check, label, timeout = 20000) => waitUntil(check, label, timeout);
  const size = (width, height = width < 768 ? 844 : 1000) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route); };
  const shot = async (name) => {
    await pause(300);
    const file = `modules-${prefix}-${name}.webp`;
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, file));
    result.screenshots.push(file);
  };
  /** The whole page, with the blocks that wait for the scroll already in place. */
  const full = async (name) => {
    await evaluate("document.querySelectorAll('[data-reveal=wait]').forEach((block) => { block.dataset.reveal = 'in'; })");
    await pause(900);
    const file = `modules-${prefix}-${name}-full.webp`;
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 86 }).toFile(path.join(output, file));
    result.screenshots.push(file);
  };
  const noOverflow = async (context) => {
    const overflow = await evaluate("document.documentElement.scrollWidth - innerWidth");
    assert.ok(overflow <= 1, `No horizontal overflow (${context}): ${overflow}`);
  };

  // Visual matrix with data.
  for (const discipline of ["running", "calisthenics"]) {
    for (const [language, theme, width] of [["fr", "dark", 375], ["fr", "light", 320], ["ar", "dark", 390], ["en", "light", 1440]]) {
      profile.language = language; profile.theme = theme;
      await size(width); await go(`/sport/${discipline}`);
      await until(() => evaluate("document.querySelectorAll('[data-run-tab]').length === 3 || document.querySelectorAll('[data-cali-tab]').length >= 4"), "module tabs rendered");
      await noOverflow(`${discipline} ${language}/${theme}/${width}`);
      await shot(`${discipline}-overview-${language}-${theme}-${width}`);
      result.cases.push({ discipline, language, theme, width });
    }
  }

  // Running interactions, French dark at the reference width.
  profile.language = "fr"; profile.theme = "dark";
  await size(375); await go("/sport/running");
  const runTab = async (value) => {
    await evaluate(`document.querySelector('[data-run-tab=${JSON.stringify(value)}]').click()`);
    await until(() => evaluate(`document.querySelector('[data-run-tab=${JSON.stringify(value)}]').getAttribute('aria-selected')==='true'`), `${value} tab active`);
    await pause(150);
  };
  await until(() => evaluate("document.querySelectorAll('[data-run-tab]').length === 3"), "running has 3 tabs");
  assert.ok(await evaluate("document.querySelector('[data-strength-header]').innerText.includes('cette semaine')"), "week distance in the header");
  assert.ok(await evaluate("!!document.querySelector('[data-run-week].module-ring, [data-run-week] .module-ring, [data-run-week]')"), "weekly goal ring");
  assert.ok(await evaluate("!!document.querySelector('[data-run-last]') && !!document.querySelector('[data-run-records]')"), "last run and records");
  // Live stopwatch: start, lap, pause, finish opens the sheet with the time filled in.
  // Without GPS: the start screen hands over to the plain stopwatch.
  await evaluate("document.querySelector('[data-run-live-start]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-gps-nogps], [data-run-gps-nogps-main]')"), "GPS start screen");
  await evaluate("document.querySelector('[data-run-gps-nogps], [data-run-gps-nogps-main]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-live]')"), "live run screen");
  assert.ok(await evaluate("!document.querySelector('[data-run-tab]')"), "tabs hidden while running");
  await pause(1300);
  await evaluate("document.querySelector('[data-run-lap]').click()");
  await until(() => evaluate("document.querySelector('[data-run-live]').innerText.includes('Tours')"), "lap counted");
  await shot("running-live-fr-dark-375");
  await evaluate("document.querySelector('[data-run-finish]').click()");
  await until(() => evaluate("!!document.querySelector('dialog.run-sheet[open]')"), "sheet opens after the run");
  assert.ok(await evaluate("/^0:0[1-9]$/.test(document.querySelector('[data-run-duration]').value)"), "duration filled from the stopwatch");
  await evaluate("document.querySelector('.run-sheet-close').click()");
  await until(() => evaluate("!document.querySelector('dialog.run-sheet[open]')"), "sheet closes");
  // The log sheet opens over the overview; the tab does not change.
  await evaluate("document.querySelector('[data-run-log]').click()");
  await until(() => evaluate("!!document.querySelector('dialog.run-sheet[open]')"), "run sheet open");
  assert.ok(await evaluate("document.querySelectorAll('[data-run-types] button').length >= 4"), "coloured run types");
  await evaluate("document.querySelector('[data-run-distance]').focus()");
  await send("Input.insertText", { text: "5,2" });
  await evaluate("document.querySelector('[data-run-duration]').focus()");
  await send("Input.insertText", { text: "26:00" });
  await until(() => evaluate("!!document.querySelector('[data-run-metrics]')"), "pace preview appears");
  assert.ok(await evaluate("document.querySelector('[data-run-metrics]').innerText.includes('5:00')"), "5,2 km in 26:00 is 5:00 per km");
  await shot("running-form-fr-dark-375");
  await evaluate("document.querySelector('.run-sheet-close').click()");
  await until(() => evaluate("!document.querySelector('dialog.run-sheet[open]')"), "sheet closes");
  await runTab("sessions");
  await until(() => evaluate("document.querySelectorAll('[data-run-row]').length >= 3"), "history rows");
  assert.ok(await evaluate("document.body.innerText.toLowerCase().includes('cette semaine')"), "runs grouped by week");
  await evaluate("document.querySelector('[data-run-row] .run-row-main').click()");
  await until(() => evaluate("[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Modifier la course')"), "run details open");
  assert.ok(await evaluate("!!document.querySelector('[data-run-row] [data-run-gps-tag]')"), "GPS run tagged");
  assert.ok(await evaluate("!!document.querySelector('[data-run-row] svg[role=img] path') && document.querySelectorAll('[data-run-splits] li').length === 6"), "GPS route and km splits in the details");
  await shot("running-sessions-fr-dark-375");
  await runTab("progress");
  await until(() => evaluate("!!document.querySelector('[data-record=\"1k\"]')"), "1 km record visible");
  assert.equal(await evaluate("document.querySelectorAll('[data-progress-bars] > span').length"), 13, "one bar per week over three months");
  assert.ok(await evaluate("!!document.querySelector('[data-progress-bars] > u')"), "weekly goal line");
  assert.equal(await evaluate("document.querySelectorAll('[data-progress-facts] > div').length"), 3, "three period figures");
  assert.ok(await evaluate("/Meilleure/.test(document.querySelector('[data-progress-duel]').innerText) && document.querySelectorAll('[data-progress-duel] li').length === 4"), "best week against the weakest");
  assert.ok(await evaluate("/pour ton 5\\skm en 25:00/.test(document.querySelector('[data-progress-next]').innerText) || /pour une sortie de/.test(document.querySelector('[data-progress-next]').innerText)"), "next target");
  assert.ok(await evaluate("!!document.querySelector('[data-run-pace] [role=img]') && !!document.querySelector('[data-run-types-split] li')"), "pace curve and kinds of runs");
  await noOverflow("running progress");
  await shot("running-progress-fr-dark-375");
  await full("running-progress-fr-dark-375");
  await evaluate("document.querySelector('[data-run-goals-link]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-goals]')"), "goals page");
  assert.equal(await evaluate("[...document.querySelectorAll('form label')].filter((l) => /Minutes|Secondes/.test(l.textContent)).length"), 4, "mm:ss fields for both targets");
  await shot("running-goals-fr-dark-375");

  // GPS run with a simulated position: start screen, live distance, in-app lock, summary.
  await send("Browser.grantPermissions", { permissions: ["geolocation"] }).catch(() => {});
  const place = (metres) => send("Emulation.setGeolocationOverride", { latitude: 48.85 + metres / 111195, longitude: 2.35, accuracy: 5 });
  await place(0);
  await go("/sport/running");
  await until(() => evaluate("!!document.querySelector('[data-run-live-start]')"), "overview back");
  await evaluate("document.querySelector('[data-run-live-start]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-gps-start]')"), "GPS start screen");
  await until(() => evaluate("document.querySelector('[data-gps-signal]').dataset.gpsSignal === 'ready'"), "GPS ready", 15000);
  await shot("running-gps-start-fr-dark-375");
  await evaluate("document.querySelector('[data-run-gps-go]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-gps-live]')"), "GPS live screen");
  for (let step = 1; step <= 12; step++) { await pause(1000); await place(step * 6); }
  await until(() => evaluate("parseFloat(document.querySelector('[data-run-gps-distance]').textContent.replace(',', '.')) >= 0.04"), "distance from the GPS", 8000);
  await shot("running-gps-live-fr-dark-375");
  await evaluate("document.querySelector('[data-run-gps-lock]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-gps-locked]')"), "screen locked");
  await shot("running-gps-locked-fr-dark-375");
  await evaluate("(() => { const input = document.querySelector('[data-run-gps-unlock]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '100'); input.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await pause(100);
  await evaluate("document.querySelector('[data-run-gps-unlock]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))");
  await until(() => evaluate("!document.querySelector('[data-run-gps-locked]')"), "slide unlocks");
  await evaluate("document.querySelector('[data-run-gps-finish]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-gps-finish-screen]')"), "GPS summary");
  assert.ok(await evaluate("!!document.querySelector('[data-run-gps-save]')"), "summary can be saved");
  await shot("running-gps-finish-fr-dark-375");
  await evaluate("window.confirm = () => true; document.querySelector('[data-run-gps-discard]').click()");
  await until(() => evaluate("!!document.querySelector('[data-run-tabs]')"), "back to Running after discarding");
  await send("Emulation.clearGeolocationOverride");

  // Calisthenics: four tabs, the session of the day, the focus session, program, progress and history.
  await evaluate("localStorage.removeItem('track-perso:calisthenics-session-v1')");
  await go("/sport/calisthenics");
  await until(() => evaluate("document.querySelectorAll('[data-cali-tab]').length === 4"), "calisthenics has 4 tabs");
  assert.ok(await evaluate("document.querySelector('[data-strength-header]').innerText.includes('cette semaine')"), "week count in the header");
  await until(() => evaluate("!!document.querySelector('[data-cali-hero]')"), "session of the day");
  assert.ok(await evaluate("/Séance [AB]/.test(document.querySelector('[data-cali-hero]').innerText)"), "suggested session named");
  assert.ok(await evaluate("!!document.querySelector('[data-cali-skill]')"), "skill in progress");
  await noOverflow("calisthenics before");
  await shot("calisthenics-before-fr-dark-375");
  await evaluate("document.querySelector('[data-cali-start]').click()");
  await until(() => evaluate("!!document.querySelector('[data-focus-card]')"), "focus session");
  if (await evaluate("!!document.querySelector('[data-focus-manual]')")) await evaluate("document.querySelector('[data-focus-manual]').click()");
  await until(() => evaluate("!!document.querySelector('[data-focus-validate]')"), "a set to validate");
  await evaluate("document.querySelector('[data-focus-stepper] button').click()");
  await until(() => evaluate("(() => { const i = document.querySelector('[data-focus-still] img'); return !!i && i.complete && i.naturalWidth > 0; })()"), "picture of the exercise under way");
  await noOverflow("calisthenics focus");
  await shot("calisthenics-focus-fr-dark-375");
  await evaluate("document.querySelector('[data-focus-validate]').click()");
  await until(() => evaluate("!!document.querySelector('[data-focus-rest]')"), "rest after a set");
  await shot("calisthenics-rest-fr-dark-375");
  await evaluate("document.querySelector('[data-focus-ready]').click()");
  await until(() => evaluate("document.querySelectorAll('[data-focus-sets] [data-set-state=done]').length === 1 || document.querySelectorAll('[data-focus-nav] button[aria-current]').length === 1"), "set kept as done");
  assert.ok(await evaluate("JSON.parse(localStorage.getItem('track-perso:calisthenics-session-v1')).items.some((item) => item.sets.some((set) => set.done))"), "the done set is in the draft");
  await evaluate("document.querySelector('[data-focus-options]').click()");
  await until(() => evaluate("!!document.querySelector('[data-focus-options-sheet]')"), "options sheet");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await until(() => evaluate("!document.querySelector('[data-focus-options-sheet]')"), "options closed");
  await evaluate("document.querySelector('[data-focus-finish]').click()");
  await until(() => evaluate("!!document.querySelector('[data-focus-finish-view]')"), "finish view");
  await shot("calisthenics-finish-fr-dark-375");
  await evaluate("[...document.querySelectorAll('[data-focus-finish-view] button')].at(-1).click()");
  await until(() => evaluate("!!document.querySelector('[data-focus-card]')"), "back to the session");
  await evaluate("document.querySelector('[data-cali-exercises-link]').click()");
  await until(() => evaluate("document.querySelectorAll('[data-cali-exercise] .cali-lib-add').length >= 2"), "each exercise can be added");
  await until(() => evaluate("(() => { const all = [...document.querySelectorAll('[data-cali-exercise] [data-exercise-3d-still]')]; return all.length >= 4 && all.slice(0, 2).every((i) => i.complete && i.naturalWidth > 0); })()"), "each exercise has its 3D picture");
  await noOverflow("calisthenics exercises");
  await shot("calisthenics-exercises-fr-dark-375");
  await evaluate("document.querySelector('[data-cali-tab=program]').click()");
  await until(() => evaluate("!!document.querySelector('[data-cali-program-card]')"), "program sessions");
  assert.ok(await evaluate("!!document.querySelector('[data-cali-program-balance]')"), "program balance");
  await noOverflow("calisthenics program");
  await shot("calisthenics-program-fr-dark-375");
  await evaluate("document.querySelector('[data-cali-tab=progress]').click()");
  await until(() => evaluate("!!document.querySelector('[data-cali-ladder]')"), "skill ladder");
  assert.ok(await evaluate("document.querySelectorAll('[data-cali-ladder] [aria-current=step]').length === 1"), "current step marked");
  assert.ok(await evaluate("!!document.querySelector('[data-cali-advance] .module-primary')"), "next step offered once the goal was reached on three days");
  assert.equal(await evaluate("document.querySelector('[data-cali-goal-days]').dataset.caliGoalDays"), "3", "three days counted");
  assert.ok(await evaluate("![...document.querySelectorAll('[data-cali-skill-ideas] button')].some((button) => button.textContent.includes('Handstand'))"), "a skill already followed is not proposed again");
  // The current step is open: its guide, curve and results; a result can be removed after a confirmation.
  assert.ok(await evaluate("!!document.querySelector('[data-cali-step=\"0\"][aria-expanded=true]') && document.querySelectorAll('[data-cali-guide] dd').length === 3 && !!document.querySelector('[data-cali-curve]')"), "guide and curve");
  assert.equal(await evaluate("document.querySelectorAll('[data-cali-results] li').length"), 3, "three results listed");
  await evaluate("document.querySelector('[data-cali-step-details]').scrollIntoView({ block: 'center' })");
  await shot("calisthenics-skill-details-fr-dark-375");
  await evaluate("document.querySelector('[data-cali-results] li button').click()");
  await until(() => evaluate("/Supprimer ce résultat/.test(document.querySelector('[role=alertdialog]')?.textContent ?? '')"), "confirmation first");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await until(() => evaluate("!document.querySelector('[role=alertdialog]')"), "confirmation closed");
  await evaluate("document.querySelector('[data-cali-step=\"1\"]').click()");
  await until(() => evaluate("document.querySelectorAll('[data-cali-step-details]').length === 1 && !document.querySelector('[data-cali-curve]')"), "another step opens alone, without a curve");
  await evaluate("document.querySelector('[data-cali-skill-ideas]').scrollIntoView({ block: 'center' })");
  await shot("calisthenics-skill-ideas-fr-dark-375");
  // The timer: get ready, hold two seconds, stop. Nothing is saved until the person says so.
  await evaluate("document.querySelector('[data-cali-timer]').click()");
  await until(() => evaluate("!!document.querySelector('[data-hold-start]')"), "timer open");
  await evaluate("document.querySelector('[data-hold-start]').click()");
  await until(() => evaluate("document.querySelector('[data-hold-timer]').dataset.phase === 'running' && parseInt(document.querySelector('[data-hold-seconds]').textContent, 10) >= 2"), "timer running");
  await evaluate("document.querySelector('[data-hold-stop]').click()");
  await until(() => evaluate("/^Enregistrer [2-9] s$/.test(document.querySelector('[data-hold-save]')?.textContent ?? '')"), "time ready to save");
  await noOverflow("calisthenics skill timer");
  await shot("calisthenics-skill-timer-fr-dark-375");
  await evaluate("document.querySelector('[data-cali-timer]').click()");
  assert.equal(await evaluate("document.querySelectorAll('[data-progress-facts] > div').length"), 3, "three key figures");
  assert.ok(await evaluate("/étape validée/.test(document.querySelector('[data-progress-next]').innerText)"), "the mastered step comes first");
  assert.ok(await evaluate("document.querySelectorAll('[data-progress-exercises] li').length >= 2"), "exercises with their best set");
  assert.ok(await evaluate("!!document.querySelector('[data-cali-week-balance]')"), "week balance");
  await noOverflow("calisthenics progress");
  await shot("calisthenics-progress-fr-dark-375");
  await full("calisthenics-progress-fr-dark-375");
  // Both progress pages with thirty weeks behind, in every language, theme and width.
  const histories = ["running", "calisthenics"].map((discipline) => addLongHistory({ tables, uid, discipline }));
  for (const [discipline, tab] of [["running", "[data-run-tab=progress]"], ["calisthenics", "[data-cali-tab=progress]"]]) {
    for (const [language, theme, width] of [["fr", "dark", 390], ["fr", "light", 320], ["ar", "dark", 390], ["en", "light", 1440]]) {
      profile.language = language; profile.theme = theme;
      await size(width); await go(`/sport/${discipline}`);
      await until(() => evaluate(`!!document.querySelector('${tab}')`), "tabs");
      await evaluate(`document.querySelector('${tab}').click()`);
      await until(() => evaluate("!!document.querySelector('[data-progress-view]')"), `${discipline} progress`);
      await noOverflow(`${discipline} progress ${language}/${theme}/${width}`);
      assert.ok(await evaluate("!/progressUi|\\{\\w+\\}/.test(document.querySelector('[data-progress-view]').innerText)"), `every text is there (${discipline} ${language})`);
      await full(`${discipline}-progress-long-${language}-${theme}-${width}`);
    }
  }
  histories.forEach((history) => history.undo());
  profile.language = "fr"; profile.theme = "dark";
  await size(375); await go("/sport/calisthenics");
  await until(() => evaluate("document.querySelectorAll('[data-cali-tab]').length === 4"), "calisthenics again");
  await evaluate("document.querySelector('[data-cali-tab=history]').click()");
  await until(() => evaluate("document.querySelectorAll('[data-cali-history-session]').length >= 1"), "history sessions");
  await evaluate("document.querySelector('[data-cali-history-session] button').click()");
  await until(() => evaluate("!!document.querySelector('[data-cali-history-detail]') && !!document.querySelector('[data-cali-redo]')"), "history detail");
  await noOverflow("calisthenics history");
  await shot("calisthenics-history-fr-dark-375");
  // Push-ups done in both modules: one page, one history, and the same best seen from Calisthenics.
  const model = tables.workout_sets[0], added = { ...model, id: "34343434-3333-4333-8333-333333333333", exercise_name: "Pompes", muscle_group: "Pectoraux", reps: 41, weight_kg: 0 };
  tables.workout_sets.push(added);
  await go("/sport/exercises/calisthenics-bbbbbbb0-0000-4000-8000-000000000000");
  const together = "[...document.querySelectorAll('section')].filter((s) => /\\b41\\b/.test(s.innerText) && /en musculation : 1, en calisthenics : 3/.test(s.innerText)).at(-1)";
  await until(() => evaluate(`!!${together}`), "one history for both modules");
  await evaluate(`${together}.scrollIntoView({ block: 'center' })`);
  await noOverflow("shared exercise"); await shot("shared-exercise-fr-dark-375");
  await go("/sport/calisthenics"); await evaluate("document.querySelector('[data-cali-exercises-link]').click()");
  await until(() => evaluate("document.querySelector('[data-cali-exercise=push-up]')?.innerText.includes('41')"), "the best set of Strength is the record here too");
  tables.workout_sets.splice(tables.workout_sets.indexOf(added), 1);
  // Leave no draft behind for the next checks.
  await evaluate("localStorage.removeItem('track-perso:calisthenics-session-v1')");

  // Both modules without any data.
  setFixture("empty");
  await go("/sport/running");
  await until(() => evaluate("document.body.innerText.includes('Aucune course enregistrée')"), "running empty state");
  assert.equal(await evaluate("[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Enregistrer une course').length"), 1, "Single CTA in the empty state");
  await noOverflow("running empty");
  assert.ok(await evaluate("!!document.querySelector('.sport-empty-state')"), "running uses the shared empty state");
  assert.ok(await evaluate("!!document.querySelector('[data-run-tab]')"), "running tabs with no runs");
  await shot("running-empty-fr-dark-375");
  await go("/sport/calisthenics");
  await until(() => evaluate("document.body.innerText.includes('Commence ta pratique')"), "calisthenics empty state");
  assert.equal(await evaluate("document.querySelectorAll('[data-cali-free]').length"), 1, "one free session action");
  await noOverflow("calisthenics empty");
  await shot("calisthenics-empty-fr-dark-375");
  setFixture("normal");
  assert.ok(!requests.some((request) => !["GET", "HEAD"].includes(request.method)), "No writes during module checks");
}
