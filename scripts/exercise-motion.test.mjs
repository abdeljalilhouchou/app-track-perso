import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { MOTIONS } = load("src/lib/exercises/motion/library.ts");
const { solve, LENGTHS, dist, phase } = load("src/lib/exercises/motion/solve.ts");
const { DEFAULT_EXERCISES } = load("src/lib/strength.ts");
const { builtinKey } = load("src/lib/exercises/catalog.ts");

test("every built-in strength exercise has a 3D movement", () => {
  const missing = DEFAULT_EXERCISES.map((e) => builtinKey(e.name)).filter((key) => !MOTIONS[key]);
  assert.deepEqual(missing, []);
  const extra = Object.keys(MOTIONS).filter((key) => !DEFAULT_EXERCISES.some((e) => builtinKey(e.name) === key));
  assert.deepEqual(extra, [], "no movement for an unknown exercise");
});

test("hands and feet reach their targets, limbs keep their length, nothing under the floor", () => {
  const problems = [];
  for (const [key, motion] of Object.entries(MOTIONS)) {
    for (const p of [0, .25, .5, .75, 1]) {
      const { J, reachError } = solve(motion, p);
      if (Object.values(J).some((v) => v.some((n) => !Number.isFinite(n)))) { problems.push(`${key}@${p}: NaN`); continue; }
      if ((p === 0 || p === 1) && reachError > .06) problems.push(`${key}@${p}: target out of reach by ${reachError.toFixed(2)} m`);
      for (const s of ["L", "R"]) {
        if (Math.abs(dist(J["s" + s], J["e" + s]) - LENGTHS.upper) > 1e-6 || Math.abs(dist(J["e" + s], J["w" + s]) - LENGTHS.fore) > 1e-6) problems.push(`${key}@${p}: arm length`);
        if (Math.abs(dist(J["h" + s], J["k" + s]) - LENGTHS.thigh) > 1e-6) problems.push(`${key}@${p}: leg length`);
      }
      const low = Math.min(...Object.values(J).map((v) => v[1]));
      if (low < -.03) problems.push(`${key}@${p}: below the floor (${low.toFixed(2)})`);
    }
  }
  assert.deepEqual(problems, []);
});

test("the cycle eases out and back with holds at both ends", () => {
  assert.equal(phase(0, 2), 0);
  assert.equal(phase(1, 2), 1);
  assert.ok(phase(.5, 2) > .3 && phase(.5, 2) < .7);
  assert.equal(phase(2, 2), 0);
});
