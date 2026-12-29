import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { DEMONSTRATED, demonstrationFor, demonstrationPicture, duration, mainMuscles, rhythmAt } = load("src/lib/exercises/motion/catalog.ts");
const { MOVES } = load("src/lib/exercises/motion/moves.ts");
const { createRig, LENGTHS } = load("src/lib/exercises/motion/rig.ts");
const { BODY_FILE, GROUPS } = load("src/lib/exercises/motion/skeleton.ts");
const { exerciseLibraryFr, exerciseLibraryEn, exerciseLibraryAr } = load("src/lib/i18n/modules/exercise-library.ts");
const { DEFAULT_EXERCISES } = load("src/lib/strength.ts");
const { builtinKey } = load("src/lib/exercises/catalog.ts");
const { caliDemonstration } = load("src/lib/exercises/shared.ts");
const short = (key) => key.replace("strength-", "");

test("every built-in exercise of both modules has its demonstration, its movement and its pictures, and nothing else does", () => {
  const cali = ["0019_calisthenics", "0047_calisthenics_catalogue"].flatMap((name) => [...readFileSync(`supabase/migrations/${name}.sql`, "utf8").matchAll(/\(null, '([a-z-]+)', '/g)].map((found) => found[1]));
  assert.equal(cali.length, 71); assert.equal(new Set(cali).size, 71);
  const keys = [...new Set([...DEFAULT_EXERCISES.map((e) => builtinKey(e.name)), ...cali.map(caliDemonstration)])].sort();
  assert.deepEqual([...DEMONSTRATED].sort(), keys);
  assert.deepEqual(Object.keys(MOVES).sort(), keys);
  const pictures = keys.flatMap((key) => [false, true].map((small) => `public${demonstrationPicture(key, small).split("?")[0]}`));
  assert.deepEqual(pictures.filter((file) => !existsSync(file)), []);
  assert.equal(demonstrationFor("strength-unknown"), null);
  assert.equal(demonstrationFor("constructor"), null);
});

test("hands and feet reach their targets, limbs keep their length, joints stay human, nothing goes under the floor", () => {
  const rig = createRig(), problems = [];
  for (const [key, move] of Object.entries(MOVES)) {
    let before = null;
    for (let i = 0; i <= 40; i++) {
      const p = i / 40, J = rig.solve(move.pose(p)), at = `${short(key)}@${p}`, joints = ["P", "top", ...["s", "e", "w", "g", "h", "k", "a", "b"].flatMap((name) => [name + "L", name + "R"])];
      if (joints.some((name) => !Number.isFinite(J[name].lengthSq()))) { problems.push(`${at}: not a number`); continue; }
      if (J.miss > .025) problems.push(`${at}: target missed by ${J.miss.toFixed(3)} m`);
      if (J.wrist > 92) problems.push(`${at}: wrist bent ${Math.round(J.wrist)}°`);
      for (const s of ["L", "R"]) {
        if (J.turn[s] > 195 || J.turn[s] < -50) problems.push(`${at}: forearm turned ${Math.round(J.turn[s])}°`);
        for (const [a, b, length] of [["s", "e", LENGTHS.upper], ["e", "w", LENGTHS.fore], ["h", "k", LENGTHS.thigh], ["k", "a", LENGTHS.shin]]) if (Math.abs(J[a + s].distanceTo(J[b + s]) - length) > 1e-3) problems.push(`${at}: length ${a}${b}`);
      }
      const low = Math.min(...joints.map((name) => J[name].y)); if (low < -.005) problems.push(`${at}: ${low.toFixed(3)} m under the floor`);
      // From one image to the next a joint never jumps (an elbow turning the other way round).
      const now = joints.map((name) => J[name].clone()); if (before) now.forEach((v, n) => { const d = v.distanceTo(before[n]); if (d > .1) problems.push(`${at}: ${joints[n]} jumps ${d.toFixed(2)} m`); }); before = now;
    }
  }
  assert.deepEqual(problems, []);
});

test("the rhythm of a repetition is smooth, closed, and every phase has its words in the three languages", () => {
  for (const key of DEMONSTRATED) {
    const { rhythm, work } = demonstrationFor(key), end = duration(rhythm);
    assert.ok(end >= 2 && end <= 6, key);
    const [first, last] = [rhythmAt(rhythm, 0), rhythmAt(rhythm, end)];
    assert.ok(Math.abs(first[1] - last[1]) < .01, `${key}: the effort jumps when the loop starts again`);
    // The body is back where it began: at the same point of the movement, or, for a walk, one full stride later.
    if (Math.abs(first[0] - last[0]) >= .01) { const [a, b] = [first[0], last[0]].map((p) => { const J = createRig().solve(MOVES[key].pose(p)); return ["P", "gL", "gR", "kL", "kR", "aL", "aR"].map((name) => J[name].clone()); }); a.forEach((v, i) => assert.ok(v.distanceTo(b[i]) < .02, `${key}: the body jumps when the loop starts again`)); }
    for (let time = 0; time <= end; time += .05) for (const value of rhythmAt(rhythm, time)) assert.ok(value >= 0 && value <= 1, key);
    assert.equal(rhythm.phases[0][2], 0); assert.ok(rhythm.phases.every(([, , from], i) => !i || (from > rhythm.phases[i - 1][2] && from < end)), key);
    assert.ok(mainMuscles({ rhythm, work }).length >= 1 && Math.max(...Object.values(work)) === 1, `${key}: a main muscle`);
    for (const { figure3d } of [exerciseLibraryFr, exerciseLibraryEn, exerciseLibraryAr]) {
      for (const [cue, breath] of rhythm.phases) assert.ok(figure3d.cues[cue] && figure3d.breaths[breath], `${key}: ${cue}/${breath}`);
      for (const muscle of Object.keys(work)) { assert.ok(figure3d[muscle], muscle); assert.ok(muscle in GROUPS, `${muscle} is drawn on the body`); }
    }
  }
});

test("the body file is the one the code expects, and its licence note goes with it", () => {
  const file = readFileSync("public/models/anatomy/motion-body.bin"), note = JSON.parse(readFileSync("public/models/anatomy/MOTION-BODY.json", "utf8"));
  assert.equal(file.length, BODY_FILE.bytes); assert.equal(gunzipSync(file).length, BODY_FILE.rawBytes);
  const hash = createHash("sha256").update(file).digest("hex");
  assert.ok(BODY_FILE.url.endsWith(`?v=${hash.slice(0, 12)}`)); assert.equal(note.sha256, hash);
  assert.equal(note.license, "CC-BY-SA-4.0"); assert.ok(note.changes);
});
