import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const { FACE_MOODS, MOOD_SYMBOL, HEAD_N, FEATURE_N, SYMBOL_N, SYMBOL_COUNT, headPoints, featurePoints, symbolPoints } = load("src/lib/mood-particles/geometry.ts");
const finite = (pts) => pts.every((p) => p.length === 3 && p.every(Number.isFinite));

test("the head is a full cloud of finite points, inside its box", () => {
  const pts = headPoints();
  assert.equal(pts.length, HEAD_N);
  assert.ok(finite(pts));
  assert.ok(pts.every(([x, y, z]) => Math.abs(x) < 1 && y > -1.4 && y < 1.2 && Math.abs(z) < 1.2));
  assert.ok(pts.filter((p) => p[2] > 0).length > pts.length * .6, "the face side is denser than the back");
});

test("every mood has features, and they change with the mood", () => {
  for (const score of [0, 1, 2, 3, 4, 5]) {
    const pts = featurePoints(FACE_MOODS[score]);
    assert.equal(pts.length, FEATURE_N);
    assert.ok(finite(pts), `mood ${score}`);
  }
  // The mouth corners (|x| ≈ .27) sit higher on a happy face than on a sad one.
  const corners = (m) => { const c = featurePoints(m).filter(([x, y]) => Math.abs(x) > .24 && y < -.35); return c.reduce((s, p) => s + p[1], 0) / c.length; };
  assert.ok(corners(FACE_MOODS[5]) > corners(FACE_MOODS[1]) + .1, "smile lifts the corners");
  assert.ok(featurePoints(FACE_MOODS[1]).some(([x, y]) => x > .3 && y < -.1 && y > -.2), "a tear when very sad");
});

test("five symbols, each a full cloud, and each mood lights a known one", () => {
  for (let s = 0; s < SYMBOL_COUNT; s++) {
    const pts = symbolPoints(s);
    assert.equal(pts.length, SYMBOL_N);
    assert.ok(finite(pts) && pts.every((p) => p[0] !== undefined));
  }
  for (const score of [0, 1, 2, 3, 4, 5]) assert.ok(MOOD_SYMBOL[score] >= -1 && MOOD_SYMBOL[score] < SYMBOL_COUNT);
});
