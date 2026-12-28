// Makes the range of mountains of the Goals pages: five peaks, ridged noise, 420,000 drops of rain that
// carve the valleys, loose rock that slides, then the sun's shadow and the light of the sky. Writes
//   public/models/relief/range.bin   heights and light, gzipped
//   src/lib/relief/data.ts          its size, its peaks and the direction of the sun
// The same numbers come out each time. Usage: node scripts/build-relief.mjs (about 5 s)
import fs from "node:fs";
import zlib from "node:zlib";
import { createHash } from "node:crypto";

const OUT = "public/models/relief/range.bin", META = "src/lib/relief/data.ts";
const W = 768, H = 512, SX = 16, SZ = SX * H / W, CELL = SX / W;
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const P = Uint8Array.from({ length: 512 }, (_, i) => i & 255);
for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
for (let i = 0; i < 256; i++) P[i + 256] = P[i];
const G = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, g = (i, j) => { const v = G[P[P[(X + i) & 255] + ((Y + j) & 255)] & 15]; return v[0] * (fx - i) + v[1] * (fy - j); }; return mix(mix(g(0, 0), g(1, 0), fade(fx)), mix(g(0, 1), g(1, 1), fade(fx)), fade(fy)) * 1.45; };
const fbm = (x, y, o) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; };
const ridged = (x, y, o) => { let s = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise(x, y)); n *= n * w; w = Math.min(1, Math.max(0, n * 1.8)); s += a * n; x = x * 2.07 + 31.7; y = y * 2.07 + 11.3; a *= .5; } return s; };
const PK = [{ x: -5.3, z: .7, h: 2.75, r: 3.3, k: 3, f: .4 }, { x: -2.75, z: -.9, h: 3.65, r: 3.9, k: 4, f: 1.2 }, { x: .05, z: .7, h: 2.9, r: 3.3, k: 3, f: 2.4 }, { x: 2.8, z: -1, h: 3.9, r: 4, k: 4, f: .2 }, { x: 5.35, z: .6, h: 2.85, r: 3.3, k: 3, f: 1.7 }];
const h = new Float32Array(W * H), X = (i) => (i + .5) * CELL - SX / 2, Z = (j) => (j + .5) * CELL - SZ / 2;
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const x = X(i), z = Z(j), wx = x + .55 * fbm(x * .7 + 3, z * .7, 4), wz = z + .55 * fbm(x * .7, z * .7 + 40, 4); let s = 0, nearS = 1;
  for (const p of PK) {
    const D = Math.hypot(x - p.x, z - p.z), near = sst(0, 1.1, D), dx = mix(x, wx, near) - p.x, dz = mix(z, wz, near) - p.z, r = Math.hypot(dx, dz) + 1e-6, a = Math.atan2(dz, dx);
    const arete = 1 + .24 * Math.pow(Math.abs(Math.cos(a * p.k / 2 + p.f)), 3) - .1 * Math.abs(Math.cos(a * p.k + p.f * 2)), u = Math.min(1, r / (p.r * arete));
    s = Math.pow(Math.pow(s, 5) + Math.pow(p.h * (.72 * Math.pow(1 - u, 1.45) + .28 * Math.pow(1 - u, 3.2)), 5), 1 / 5); nearS = Math.min(nearS, sst(.05, .9, D));
  }
  const e = Math.min(1, s / 2.2), R = ridged(x * .5 + 5, z * .5 + 2, 6), edge = sst(0, 1.6, Math.min(x + SX / 2, SX / 2 - x, z + SZ / 2, SZ / 2 - z));
  h[j * W + i] = (s + (R - .42) * (.2 + .95 * e) * mix(.22, 1, nearS) + .06 * fbm(x * 3, z * 3, 4) * e + .28 * R) * edge;
}
// Droplet erosion (heights scaled so that one cell is one unit of length)
const K = 1 / CELL, m = h.map((v) => v * K), rad = 3, brush = []; let bs = 0;
for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = Math.hypot(x, y); if (d < rad) { brush.push([x, y, rad - d]); bs += rad - d; } }
brush.forEach((b) => (b[2] /= bs));
for (let n = 0; n < 420000; n++) {
  let x = rnd() * (W - 12) + 5, y = rnd() * (H - 12) + 5, dx = 0, dy = 0, v = 1, w = 1, sed = 0;
  for (let l = 0; l < 56; l++) {
    const ix = x | 0, iy = y | 0, u = x - ix, q = y - iy, k = iy * W + ix, a = m[k], b = m[k + 1], c = m[k + W], d = m[k + W + 1];
    const gx = (b - a) * (1 - q) + (d - c) * q, gy = (c - a) * (1 - u) + (d - b) * u, h0 = a * (1 - u) * (1 - q) + b * u * (1 - q) + c * (1 - u) * q + d * u * q;
    dx = dx * .06 - gx * .94; dy = dy * .06 - gy * .94; const L = Math.hypot(dx, dy); if (L < 1e-6) break; dx /= L; dy /= L;
    const nx = x + dx, ny = y + dy; if (nx < 4 || ny < 4 || nx >= W - 5 || ny >= H - 5) break;
    const jx = nx | 0, jy = ny | 0, s = nx - jx, t = ny - jy, k2 = jy * W + jx, h1 = m[k2] * (1 - s) * (1 - t) + m[k2 + 1] * s * (1 - t) + m[k2 + W] * (1 - s) * t + m[k2 + W + 1] * s * t, dh = h1 - h0, cap = Math.max(-dh * v * w * 1.5, .01);
    if (sed > cap || dh > 0) { const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .25; sed -= dep; m[k] += dep * (1 - u) * (1 - q); m[k + 1] += dep * u * (1 - q); m[k + W] += dep * (1 - u) * q; m[k + W + 1] += dep * u * q; }
    else { const er = Math.min((cap - sed) * .11, -dh); for (const [bx, by, bw] of brush) m[(iy + by) * W + ix + bx] -= er * bw; sed += er; }
    v = Math.sqrt(Math.max(.01, Math.min(16, v * v - dh * 2))); w *= .985; x = nx; y = ny;
  }
}
// Loose rock slides until no slope is steeper than about 58 degrees
for (let pass = 0; pass < 26; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; for (const o of [1, W, -1, -W]) { const d = m[k] - m[k + o] - 1.6; if (d > 0) { m[k] -= d * .22; m[k + o] += d * .22; } } }
for (let i = 0; i < h.length; i++) h[i] = Math.max(0, m[i] / K);
const at = (i, j) => h[Math.min(H - 1, Math.max(0, j | 0)) * W + Math.min(W - 1, Math.max(0, i | 0))];
const peaks = PK.map((p) => { let b = [0, 0, 0]; const ci = (p.x + SX / 2) / CELL, cj = (p.z + SZ / 2) / CELL; for (let j = -34; j <= 34; j++) for (let i = -34; i <= 34; i++) { const v = at(ci + i, cj + j); if (v > b[1]) b = [X((ci + i) | 0), v, Z((cj + j) | 0)]; } return b.map((v) => +v.toFixed(3)); });
const SUN = [-.74, .40, .54], sl = Math.hypot(...SUN); SUN.forEach((v, i) => (SUN[i] = v / sl));
const w2 = W / 2, h2 = H / 2, lit = new Uint8Array(w2 * h2 * 2), hl = Math.hypot(SUN[0], SUN[2]), ux = SUN[0] / hl, uz = SUN[2] / hl, tg = SUN[1] / hl;
for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) {
  const gi = i * 2 + 1, gj = j * 2 + 1, b = at(gi, gj) + .012; let sh = 1, ao = 0;
  for (let d = 1.5; d < 330; d = d * 1.035 + .6) { sh = Math.min(sh, 1 - sst(-.05, .05, (at(gi + ux * d, gj + uz * d) - b) / (d * CELL) - tg)); if (sh <= 0) break; }
  for (let a = 0; a < 14; a++) { const c = Math.cos(a * Math.PI / 7), s = Math.sin(a * Math.PI / 7); let mx = 0; for (let d = 2; d < 70; d *= 1.45) mx = Math.max(mx, (at(gi + c * d, gj + s * d) - b) / (d * CELL)); ao += 1 - mx / Math.hypot(1, mx); }
  lit[(j * w2 + i) * 2] = sh * 255; lit[(j * w2 + i) * 2 + 1] = ao / 14 * 255;
}
const top = Math.max(...peaks.map((p) => p[1])), q = Uint16Array.from(h, (v) => Math.min(65535, Math.round(v / top * 65535)));
// Heights as the difference with the cell before, low bytes then high bytes: gzip halves them.
const cells = W * H, file = Buffer.alloc(cells * 2 + lit.length);
for (let i = 0; i < cells; i++) { const d = (q[i] - (i ? q[i - 1] : 0)) & 65535; file[i] = d & 255; file[cells + i] = d >> 8; }
for (const c of [0, 1]) for (let i = 0; i < w2 * h2; i++) file[cells * 2 + c * w2 * h2 + i] = (lit[i * 2 + c] - (i ? lit[(i - 1) * 2 + c] : 0)) & 255;
const packed = zlib.gzipSync(file, { level: 9 });
packed[9] = 255; // the system byte of gzip: the same file whatever the computer
fs.mkdirSync("public/models/relief", { recursive: true }); fs.mkdirSync("src/lib/relief", { recursive: true });
fs.writeFileSync(OUT, packed);
const version = createHash("sha256").update(packed).digest("hex").slice(0, 8);
fs.writeFileSync(META, `// Written by scripts/build-relief.mjs, do not edit.
export const RELIEF = {
  url: "/models/relief/range.bin?v=${version}",
  /** Cells across and deep, and their size in the scene. */
  W: ${W}, H: ${H}, SX: ${SX}, SZ: ${+SZ.toFixed(6)},
  /** The highest point, then each peak [x, height, z] from left to right. */
  top: ${top},
  peaks: ${JSON.stringify(peaks).replaceAll(",", ", ")},
  sun: ${JSON.stringify(SUN.map((v) => +v.toFixed(5))).replaceAll(",", ", ")},
} as const;
`);
console.log(`${OUT}: ${Math.round(packed.length / 1024)} KB, top ${top}`);
