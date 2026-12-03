/**
 * The particle face of the mood page: a head sampled as a cloud of points on a sculpted
 * surface, the features (brows, eyes, nose, mouth, a tear) sampled along curves for each mood,
 * and the five floating mood symbols. Pure geometry, so it can be tested without a browser.
 */

export type P3 = [number, number, number];
export type FaceMood = { smile: number; brow: number; open: number; tear?: boolean };

/** Expression per mood score (0 = not chosen yet, then 1..5). */
export const FACE_MOODS: Record<number, FaceMood> = {
  0: { smile: 0.15, brow: 0.1, open: 1 },
  1: { smile: -1, brow: -1, open: 0.55, tear: true },
  2: { smile: -0.5, brow: -0.5, open: 0.8 },
  3: { smile: 0, brow: 0, open: 1 },
  4: { smile: 0.55, brow: 0.25, open: 0.95 },
  5: { smile: 1, brow: 0.45, open: 0.7 },
};
/** Colour before a mood is chosen. The others come from HOLO_MOODS. */
export const START_COLOR = "#5eead4";
/** Which floating symbol lights up for each score: 0 sun, 1 heart, 2 cloud, 3 raindrop, 4 star. */
export const MOOD_SYMBOL: Record<number, number> = { 0: -1, 1: 3, 2: 2, 3: -1, 4: 1, 5: 0 };

export const HEAD_N = 9000;
export const FEATURE_N = 3600;
export const SYMBOL_N = 900;
export const SYMBOL_COUNT = 5;

// Height (y) and half-width of the head, from the neck to the crown.
const PROFILE: [number, number][] = [[-1.62, 0.36], [-1.05, 0.36], [-0.98, 0.3], [-0.86, 0.44], [-0.62, 0.6], [-0.3, 0.7], [0, 0.76], [0.35, 0.79], [0.7, 0.72], [0.95, 0.56], [1.1, 0.32], [1.16, 0]];

export function halfWidth(y: number) {
  if (y <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) {
    if (y <= PROFILE[i][0]) {
      const [y0, r0] = PROFILE[i - 1], [y1, r1] = PROFILE[i], u = (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * (u * u * (3 - 2 * u));
    }
  }
  return 0;
}
const depthOf = (y: number) => halfWidth(y) * (y > -1 ? 1.08 : 1);

/** A point on the front of the face, with brow ridge, eye sockets, nose and chin. */
export function surface(x: number, y: number, lift = 0): P3 {
  const w = halfWidth(y), d = depthOf(y), k = Math.min(1, Math.abs(x) / Math.max(0.01, w));
  let z = d * Math.sqrt(Math.max(0, 1 - k * k)) * 0.92;
  z += 0.05 * Math.exp(-(((y - 0.3) / 0.09) ** 2)) - 0.06 * Math.exp(-((((Math.abs(x) - 0.3) / 0.12) ** 2) + ((y - 0.12) / 0.09) ** 2));
  z += 0.2 * Math.exp(-((x / 0.09) ** 2)) * Math.exp(-(((y + 0.05) / 0.22) ** 2)) * (y < 0.2 ? 1 : 0.3);
  z += 0.05 * Math.exp(-((x / 0.25) ** 2 + ((y + 0.88) / 0.12) ** 2));
  return [x, y, z + lift];
}

/** The head's points: dense on the face, sparse at the back and fading down the neck. */
export function headPoints(count = HEAD_N, random = Math.random): P3[] {
  const pts: P3[] = [];
  while (pts.length < count) {
    const y = -1.32 + random() * 2.48, a = random() * Math.PI * 2;
    const x = Math.cos(a) * halfWidth(y);
    let z = Math.sin(a) * depthOf(y);
    if (z > 0 && y > -1) z = surface(x, y)[2];
    if ((z < -0.1 && random() < 0.45) || (y < -1.02 && random() < 0.3 + (-1.02 - y) * 2.5)) continue;
    pts.push([x, y, z]);
  }
  return pts;
}

/** The features for a mood, sampled along curves; always `count` points (repeated if short). */
export function featurePoints(m: FaceMood, count = FEATURE_N, random = Math.random): P3[] {
  const pts: P3[] = [];
  const add = (x: number, y: number, lift: number, n = 1, jitter = 0.022) => { for (let k = 0; k < n; k++) pts.push(surface(x + (random() - 0.5) * jitter, y + (random() - 0.5) * jitter, lift)); };
  const curve = (f: (t: number) => [number, number], steps: number, lift: number, density: number) => { for (let i = 0; i <= steps; i++) { const [x, y] = f(i / steps); add(x, y, lift, density); } };
  for (const s of [1, -1]) {
    // Brows: the inner end rises when sad.
    curve((t) => [s * (0.14 + t * 0.3), 0.33 + 0.05 * Math.sin(t * Math.PI) + (1 - t) * (-m.brow * 0.07) + t * m.brow * 0.02], 60, 0.02, 4);
    // Eyes: an almond whose height follows how open they are; very happy eyes become arcs.
    if (m.smile > 0.85) curve((t) => [s * 0.3 + (t - 0.5) * 0.22, 0.1 + Math.sin(t * Math.PI) * 0.045], 50, 0.015, 4);
    else {
      const ry = 0.055 * m.open;
      curve((t) => { const a = t * Math.PI * 2; return [s * 0.3 + Math.cos(a) * 0.12, 0.11 + Math.sin(a) * ry]; }, 90, 0.015, 3);
      for (let k = 0; k < 120; k++) { const r = Math.sqrt(random()) * 0.04, a = random() * Math.PI * 2; add(s * 0.3 + Math.cos(a) * r, 0.11 + Math.sin(a) * r * m.open, 0.02, 1, 0.004); }
    }
    // Nostrils.
    curve((t) => [s * (0.05 + t * 0.06), -0.2 - Math.sin(t * Math.PI) * 0.02], 20, 0.02, 3);
  }
  // Nose bridge.
  curve((t) => [0, 0.15 - t * 0.32], 40, 0.02, 2);
  // Lips: the corners lift with the smile.
  const corner = 0.27;
  curve((t) => { const x = (t - 0.5) * 2 * corner; return [x, -0.5 + m.smile * 0.1 * (x / corner) ** 2 - m.smile * 0.03]; }, 90, 0.02, 4);
  curve((t) => { const x = (t - 0.5) * 2 * corner * 0.8; return [x, -0.53 + m.smile * 0.06 * (x / corner) ** 2 - 0.035 - Math.max(0, m.smile) * 0.05 * Math.sin(t * Math.PI)]; }, 70, 0.02, 3);
  if (m.tear) curve((t) => { const a = t * Math.PI * 2; return [0.33 + Math.sin(a) * 0.025 * (1 - Math.cos(a) * 0.3), -0.06 - (1 - Math.cos(a)) * 0.05]; }, 40, 0.03, 4);
  return Array.from({ length: count }, (_, i) => pts[i % pts.length]);
}

/** One floating symbol (0 sun, 1 heart, 2 cloud, 3 raindrop, 4 star) as `SYMBOL_N` points in a unit box. */
export function symbolPoints(kind: number, random = Math.random): P3[] {
  const pts: P3[] = [];
  const fill = (inside: (x: number, y: number) => boolean, n: number) => {
    for (let tries = 0; n > 0 && tries < 200000; tries++) {
      const x = random() * 2 - 1, y = random() * 2 - 1;
      if (inside(x, y)) { pts.push([x * 0.5, y * 0.5, (random() - 0.5) * 0.14]); n--; }
    }
  };
  if (kind === 0) {
    fill((x, y) => x * x + y * y < 0.3, 450);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; for (let i = 0; i < 50; i++) { const r = 0.34 + random() * 0.18; pts.push([Math.cos(a) * r, Math.sin(a) * r, (random() - 0.5) * 0.04]); } }
  }
  if (kind === 1) fill((x, y) => { const X = x * 1.15, Y = y * 1.15 + 0.25; return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 < 0; }, SYMBOL_N);
  if (kind === 2) fill((x, y) => (x + 0.35) ** 2 + (y + 0.1) ** 2 < 0.16 || (x - 0.1) ** 2 + (y - 0.12) ** 2 < 0.22 || (x - 0.5) ** 2 + (y + 0.12) ** 2 < 0.12 || (Math.abs(x - 0.05) < 0.55 && y > -0.38 && y < -0.1), SYMBOL_N);
  if (kind === 3) fill((x, y) => { const Y = y + 0.2; return Y < 0 ? x * x + Y * Y < 0.3 : Math.abs(x) < (0.55 - Y * 0.7) * (1 - Y / 0.9) && Y < 0.8; }, 800);
  if (kind === 4) fill((x, y) => { const a = Math.atan2(y, x), r = Math.hypot(x, y); return r < 0.38 + 0.5 * Math.pow(Math.abs(Math.cos(2.5 * a)), 3); }, SYMBOL_N);
  return Array.from({ length: SYMBOL_N }, (_, i) => pts[i % pts.length]);
}
