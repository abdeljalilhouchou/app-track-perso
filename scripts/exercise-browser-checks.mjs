import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";

export async function checkExerciseLibrary({ send, evaluate, navigatePage, navigateLink, ready, until, pause, results, profile, requests, output, appPort, tables, setFixture }) {
  const library = "/sport/exercises";
  const detail = "/sport/exercises/strength-rowing-haltere-unilateral";
  const go = async (route) => { await navigatePage(`http://127.0.0.1:${appPort}${route}`); await ready(route.split("?")[0]); };
  const input = async (selector, value) => evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,${JSON.stringify(value)}); element.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const select = async (index, value) => { await evaluate(`(() => { const element = document.querySelectorAll('[data-exercise-library] select')[${index}]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(element,${JSON.stringify(value)}); element.dispatchEvent(new Event('change',{bubbles:true})); })()`); await pause(100); };
  const hydrated = () => until(() => evaluate("(() => { const input = document.querySelector('[data-exercise-library] input'); const key = input && Object.keys(input).find(key=>key.startsWith('__reactProps$')); return !!key && typeof input[key].onChange === 'function'; })()"), "library hydration");
  const screenshot = async (file) => send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }).then(({ data }) => writeFile(path.join(output, file), Buffer.from(data, "base64")));
  results.exerciseLibraryCases = [];
  for (const language of ["fr", "en", "ar"]) {
    for (const theme of ["light", "dark"]) {
      profile.language = language; profile.theme = theme;
      for (const route of [library, detail]) {
        await go(route);
        await until(() => evaluate(`document.documentElement.lang === '${language}' && document.documentElement.getAttribute('data-theme') === '${theme}'`), "library language/theme");
        assert.equal(await evaluate("document.documentElement.dir"), language === "ar" ? "rtl" : "ltr");
        assert.ok(await evaluate("!document.body.innerText.includes('sport.library.')"));
        assert.ok(await evaluate("!document.querySelector('video, iframe, [data-no-exercise-video] button')"), "No false video controls");
        for (const width of [320, 390, 430, 1440]) {
          await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width < 768 }); await pause(120);
          const size = await evaluate("({viewport:innerWidth,content:document.documentElement.scrollWidth})");
          assert.ok(size.content <= size.viewport + 1, `Exercise overflow ${language}/${theme}/${width}/${route}: ${JSON.stringify(size)}`);
          assert.ok(await evaluate("Array.from(document.querySelectorAll('[data-exercise-library] input,[data-exercise-library] select,.exercise-section-links a')).filter(el=>el.getClientRects().length).every(el=>el.getBoundingClientRect().height>=44)"));
          results.exerciseLibraryCases.push({ route, language, theme, width, ...size });
          if (width === 390 && (language === "fr" || language === "ar")) await screenshot(`exercise-${route === library ? "library" : "detail"}-${language}-${theme}.png`);
        }
      }
    }
  }
  profile.language = "fr"; profile.theme = "system";
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const beforeLibrary = requests.length;
  await go(library); await hydrated(); await pause(300);
  assert.ok(!requests.slice(beforeLibrary).some(request=>request.resource.endsWith('/workout_sets')), "Library must not prefetch performance reads for its cards");
  results.exerciseNoPerformancePrefetch = true;
  await until(() => evaluate("!document.documentElement.dataset.theme"), "system theme applied");
  const backgrounds = [];
  for (const scheme of ["light", "dark"]) {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }, { name: "prefers-reduced-motion", value: "reduce" }] }); await pause(120);
    backgrounds.push(await evaluate("getComputedStyle(document.body).backgroundColor"));
  }
  assert.notEqual(backgrounds[0], backgrounds[1]); results.exerciseSystemTheme = true;
  // Colour families, the user's own exercises and the create / edit sheet (nothing saved).
  assert.ok(await evaluate("!!document.querySelector('[data-exercise-family=back] [data-exercise-card=builtin]')"), "back family");
  // Every family is on the first page with a few exercises; "see all" opens it whole.
  assert.ok(await evaluate("document.querySelectorAll('[data-exercise-family]').length >= 6 && [...document.querySelectorAll('[data-exercise-family]')].every((family) => family.querySelectorAll('article').length <= 4)"), "a few exercises per family");
  const inBack = await evaluate("Number(document.querySelector('[data-exercise-family-all=back]').textContent.match(/\\d+/)[0])");
  await evaluate("document.querySelector('[data-exercise-family-all=back]').click()");
  await until(() => evaluate(`document.querySelectorAll('[data-exercise-family]').length === 1 && document.querySelectorAll('[data-exercise-family=back] article').length === ${Math.min(24, inBack)}`), "the whole back family");
  await evaluate("document.querySelector('[data-exercise-categories] [aria-pressed=true]').click()"); await until(() => evaluate("!!document.querySelector('[data-exercise-mine]')"), "everything again");
  assert.ok(await evaluate("document.querySelector('[data-exercise-mine]').innerText.includes('QA tirage élastique') && document.querySelector('[data-exercise-mine]').innerText.includes('Créé par toi')"), "own exercises first");
  await evaluate("[...document.querySelectorAll('[data-exercise-origin] button')][2].click()");
  await until(() => evaluate("document.querySelectorAll('[data-exercise-results] [data-exercise-card=personal]').length === 1 && !document.querySelector('[data-exercise-results] [data-exercise-card=builtin]')"), "my exercises only");
  await screenshot("exercise-library-mine.png");
  await evaluate("document.querySelector('[data-exercise-edit]').click()");
  await until(() => evaluate("document.querySelector('[data-exercise-name]')?.value === 'QA tirage élastique' && !!document.querySelector('[data-exercise-delete]')"), "edit sheet");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await until(() => evaluate("!document.querySelector('[data-exercise-sheet]')"), "sheet closed");
  await evaluate("document.querySelector('[data-exercise-create]').click()");
  await until(() => evaluate("!!document.querySelector('[data-exercise-sheet]') && document.querySelector('[data-exercise-save]').disabled"), "create sheet waits for a name");
  await input('[data-exercise-name]', "QA nouveau");
  await until(() => evaluate("!document.querySelector('[data-exercise-save]').disabled && document.querySelector('[data-exercise-sheet]').innerText.includes('QA nouveau')"), "live preview");
  await screenshot("exercise-library-create.png");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await until(() => evaluate("!document.querySelector('[data-exercise-sheet]')"), "create closed");
  await evaluate("[...document.querySelectorAll('[data-exercise-origin] button')][0].click()");
  results.exerciseLibraryV2 = true;
  // An exercise of the person that the app has too: recognised, kept apart or merged with its history.
  assert.ok(await evaluate("!document.querySelector('[data-exercise-twins]')"), "nothing to merge yet");
  const MINE = "55555555-5555-4555-8555-555555555557", uid = tables.profiles[0].id, set = { ...tables.workout_sets[0], id: "55555555-5555-4555-8555-555555555558", exercise_name: "elevation lateral poulie", muscle_group: "Bras" };
  const addMine = (id, name) => tables.exercises.push({ id, user_id: uid, name, muscle_group: "Dos", created_at: "2026-11-03T10:00:00Z" });
  addMine(MINE, "elevation lateral poulie"); addMine("55555555-5555-4555-8555-555555555559", "Developpe couche a la barre"); tables.workout_sets.push(set);
  await go(library); await hydrated(); await until(() => evaluate("document.querySelectorAll('[data-exercise-twin]').length === 2"), "two exercises recognised"); await pause(500); await screenshot("exercise-twins-fr-dark.png");
  await evaluate("document.querySelector('[data-exercise-twin=strength-developpe-couche-barre] [data-twin-keep]').click()"); await until(() => evaluate("document.querySelectorAll('[data-exercise-twin]').length === 1"), "both kept");
  profile.language = "ar"; profile.theme = "light"; await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 800, deviceScaleFactor: 1, mobile: true });
  await go(library); await hydrated(); await until(() => evaluate("document.querySelectorAll('[data-exercise-twin]').length === 1"), "still kept after a reload"); await pause(400);
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"), "no sideways scroll at 320"); await screenshot("exercise-twins-ar-light-320.png");
  profile.language = "fr"; profile.theme = "system"; await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await go(library); await hydrated();
  await until(() => evaluate("!!document.querySelector('[data-twin-merge]')"), "merge offered"); await evaluate("document.querySelector('[data-twin-merge]').click()");
  await until(() => evaluate("!!document.querySelector('[role=alertdialog]')"), "asked first"); await pause(300); await screenshot("exercise-twins-ask.png"); assert.equal(set.exercise_name, "elevation lateral poulie", "nothing before the answer");
  await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()");
  await until(() => set.exercise_name === "Élévations latérales poulie", "history moved"); await until(() => evaluate("!document.querySelector('[data-exercise-twins]')"), "nothing left to merge");
  assert.deepEqual([tables.exercises.find((row) => row.id === MINE).name, set.muscle_group], ["Élévations latérales poulie", "Épaules"]);
  // From the sheet, into any exercise, here one of the app never used.
  await evaluate("[...document.querySelectorAll('[data-exercise-origin] button')][2].click()"); await until(() => evaluate("[...document.querySelectorAll('[data-exercise-card=personal]')].some((card) => card.innerText.includes('Developpe couche'))"), "my list");
  await evaluate("[...document.querySelectorAll('[data-exercise-card=personal]')].find((card) => card.innerText.includes('Developpe couche')).querySelector('[data-exercise-edit]').click()");
  await until(() => evaluate("document.querySelector('[data-exercise-merge-target]')?.dataset.exerciseMergeTarget === 'strength-developpe-couche-barre'"), "closest first");
  await input('[data-exercise-merge-search]', "halteres incline"); await until(() => evaluate("!!document.querySelector('[data-exercise-merge-target=strength-developpe-incline-halteres]')"), "searched");
  await evaluate("document.querySelector('[data-exercise-merge-target=strength-developpe-incline-halteres]').click()"); await until(() => evaluate("!document.querySelector('[data-exercise-merge-button]').disabled"), "chosen");
  await evaluate("document.querySelector('[data-exercise-merge]').scrollIntoView({ block: 'center' })"); await pause(400); await screenshot("exercise-merge-sheet.png");
  await evaluate("document.querySelector('[data-exercise-merge-button]').click()"); await until(() => evaluate("!!document.querySelector('[role=alertdialog]')"), "asked again"); await evaluate("[...document.querySelectorAll('[role=alertdialog] button')].at(-1).click()");
  await until(() => tables.exercises.some((row) => row.name === "Développé incliné haltères") && !tables.exercises.some((row) => row.name.startsWith("Developpe")), "merged from the sheet"); await until(() => evaluate("!document.querySelector('[data-exercise-sheet]')"), "sheet closed after merging");
  // Creating one that exists: said before it is saved.
  await evaluate("document.querySelector('[data-exercise-create]').click()"); await until(() => evaluate("!!document.querySelector('[data-exercise-name]')"), "create again"); await input('[data-exercise-name]', "souleve de terre roumain barre");
  await until(() => evaluate("!!document.querySelector('[data-exercise-exists]')"), "already there"); await pause(400); await screenshot("exercise-already-there.png");
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))"); await until(() => evaluate("!document.querySelector('[data-exercise-sheet]')"), "closed again");
  for (const row of [...tables.exercises]) if (["Élévations latérales poulie", "Développé incliné haltères"].includes(row.name)) tables.exercises.splice(tables.exercises.indexOf(row), 1);
  tables.workout_sets.splice(tables.workout_sets.indexOf(set), 1); results.exerciseTwins = true;
  await go(library); await hydrated();
  await input('[data-exercise-library] input', "rowing haltere unilateral");
  await until(() => evaluate("document.querySelectorAll('[data-exercise-results] article').length===1"), "accent-insensitive search");
  await navigateLink(detail); await ready(detail);
  await until(() => evaluate("Array.from(document.querySelectorAll('[data-exercise-detail] img')).some(img=>img.complete&&img.naturalWidth>0)"), "exercise image decoded");
  assert.ok(await evaluate("document.body.innerText.includes('25 kg') && document.body.innerText.includes('300')"), "Real fixture records rendered");
  results.exerciseImageLoaded = true;
  const alt = await evaluate("document.querySelector('[data-exercise-detail] img').alt"); assert.ok(alt.length > 20);
  await go(library); await hydrated();
  await evaluate("document.querySelector('.exercise-filters').open=true");
  await select(1, "Biceps"); await select(2, "dumbbell"); await select(3, "beginner");
  await until(() => evaluate("document.querySelectorAll('[data-exercise-results] article').length===1"), "combined filters");
  assert.ok(await evaluate("document.querySelector('[data-exercise-results]').innerText.includes('Curl haltères')"));
  await evaluate("Array.from(document.querySelectorAll('[data-exercise-library] button')).find(button=>button.textContent.includes('Réinitialiser')).click()"); await pause(150);
  await select(4, "desc");
  // Cards are grouped by colour family; the order holds inside each family.
  assert.ok(await evaluate("Array.from(document.querySelectorAll('[data-exercise-family]')).every((family) => { const names=Array.from(family.querySelectorAll('h3')).map(el=>el.textContent); return names.every((name,i)=>!i||names[i-1].localeCompare(name,'fr')>=0); })"));
  await input('[data-exercise-library] input', "zzzz-no-result");
  await until(() => evaluate("!document.querySelector('[data-exercise-results]')"), "empty search");
  await screenshot("exercise-empty.png");
  await input('[data-exercise-library] input', ""); await select(0, "running");
  assert.ok(await evaluate("document.body.innerText.includes('Aucun catalogue d’exercices Running')"));
  assert.ok(await evaluate("document.querySelector('option[value=calisthenics]').disabled"));
  results.exerciseFilters = { search: true, combined: true, reverseSort: true, empty: true, runningEmpty: true, calisthenicsGated: true };
  await send("Network.setBlockedURLs", { urls: ["https://*", "*one-arm-dumbbell-row.webp*"] });
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await go(detail);
  await until(() => evaluate("!document.querySelector('[data-exercise-detail] > figure img')"), "missing exercise image fallback");
  assert.ok(await evaluate("document.querySelector('[data-exercise-detail] .sport-media').getBoundingClientRect().height>150"));
  await screenshot("exercise-image-fallback.png"); results.exerciseImageFallback = true;
  await send("Network.setBlockedURLs", { urls: ["https://*"] });
  await go("/sport/exercises/strength-squat");
  // The squat now has its full guide: the page renders it instead of the "to document" notice.
  assert.ok(await evaluate("!!document.querySelector('[data-exercise-detail]') && !document.body.innerText.includes('reste à documenter')"));
  results.exerciseAmbiguousVariant = true;
  // Open the guide from the live session while retaining the same draft DOM.
  profile.theme = "light";
  await go("/sport/musculation");
  await until(() => evaluate("document.getElementById('sport-tab-session')?.getAttribute('aria-selected')==='true'"), "session tab");
  if (!await evaluate("!!document.querySelector('input[aria-label=\"Nom de la séance\"]')")) {
    await until(() => evaluate("Array.from(document.querySelectorAll('button')).some(button=>button.textContent.includes('Séance libre'))"), "free session button");
    await evaluate("Array.from(document.querySelectorAll('button')).find(button=>button.textContent.includes('Séance libre')).click()");
  }
  await until(() => evaluate("!!document.querySelector('input[aria-label=\"Nom de la séance\"]')"), "draft input");
  await input('input[aria-label="Nom de la séance"]', "QA library draft");
  await evaluate("(() => { window.qaLibraryDraft=document.querySelector('input[aria-label=\"Nom de la séance\"]'); })()");
  // Existing picker selects an actual catalog exercise; no write action is submitted.
  const pickerSelector = await evaluate("Array.from(document.querySelectorAll('input')).find(input=>input.placeholder && /exercice/.test(input.placeholder))?.placeholder");
  assert.ok(pickerSelector, "Exercise picker input exists");
  await input(`input[placeholder=${JSON.stringify(pickerSelector)}]`, "Rowing");
  await until(() => evaluate("!!document.querySelector('#sport-panel-session .exercise-guide-button')"), "guide opener");
  const before = requests.length;
  await evaluate("(() => { const button=document.querySelector('#sport-panel-session .exercise-guide-button'); button.focus(); window.qaGuideTrigger=button; button.click(); })()");
  await until(() => evaluate("!!document.querySelector('dialog[open] [data-exercise-detail]')"), "guide loaded on demand");
  assert.ok(requests.length > before);
  assert.equal(await evaluate("location.pathname"), "/sport/musculation");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  assert.ok(await evaluate("document.querySelector('dialog[open]').contains(document.activeElement)"));
  assert.equal(await evaluate("getComputedStyle(document.querySelector('dialog[open]')).animationName"), "none");
  await screenshot("exercise-dialog.png");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await until(() => evaluate("!document.querySelector('dialog[open]')"), "guide closed");
  await until(() => evaluate("document.activeElement===window.qaGuideTrigger"), "guide focus restored", 5000);
  const draftState = await evaluate("({sameInput:window.qaLibraryDraft===document.querySelector('input[aria-label=\"Nom de la séance\"]'), value:window.qaLibraryDraft.value})");
  assert.ok(draftState.sameInput && draftState.value === "QA library draft", JSON.stringify(draftState));
  results.exerciseDialogDraftAndFocus = true;
  // Rejected local read is visible and retryable, not a fabricated empty record.
  setFixture("failure");
  await evaluate("window.qaGuideTrigger.click()");
  await until(() => evaluate("!!document.querySelector('dialog[open] [role=alert]')"), "guide request failure");
  setFixture("normal");
  await evaluate("document.querySelector('dialog[open] [role=alert] button').click()");
  await until(() => evaluate("!!document.querySelector('dialog[open] [data-exercise-detail]')"), "guide retry success");
  results.exerciseDialogRetry = true;
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await go(library);
  console.log("Exercise library: 48 locale/theme/viewport cases, filters, real records, media fallback and draft-preserving dialog passed.");
}
