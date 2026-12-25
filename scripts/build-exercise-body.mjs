// Gives joints to the still anatomy model, for the 3D exercise demonstrations.
// Reads public/models/anatomy/male-mobile.glb (CC BY-SA 4.0, see SOURCE.json) and writes
//   public/models/anatomy/motion-body.bin   the articulated body (same licence), gzipped, left half only
//   src/lib/exercises/motion/skeleton.ts    its joints at rest, for the poses and the tests
// Usage: node scripts/build-exercise-body.mjs
import fs from "node:fs";
import zlib from "node:zlib";
import { createHash } from "node:crypto";

const SOURCE = "public/models/anatomy/male-mobile.glb";
const OUT = "public/models/anatomy/motion-body.bin";
const SKELETON = "src/lib/exercises/motion/skeleton.ts";

// ---------- small maths ----------
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(...a);
const unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mean = (list) => [0, 1, 2].map((k) => list.reduce((sum, p) => sum + p[k], 0) / list.length);
/** Metres past a, toward b. */
const along = (p, a, b) => dot(sub(p, a), unit(sub(b, a)));
const toSegment = (p, a, b) => { const ab = sub(b, a), t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / dot(ab, ab))); return len(sub(p, a.map((x, k) => x + ab[k] * t))); };

// ---------- reading the GLB ----------
const COMPONENT = { 5120: ["getInt8", 1, 127], 5121: ["getUint8", 1, 255], 5122: ["getInt16", 2, 32767], 5123: ["getUint16", 2, 65535], 5125: ["getUint32", 4, 1], 5126: ["getFloat32", 4, 1] };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function readModel(file) {
  const buffer = fs.readFileSync(file), jsonLength = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength)), bin = buffer.subarray(28 + jsonLength);
  const view = new DataView(bin.buffer, bin.byteOffset);
  const accessor = (index) => {
    const a = json.accessors[index], bv = json.bufferViews[a.bufferView], [read, size, max] = COMPONENT[a.componentType], width = WIDTH[a.type];
    const stride = bv.byteStride || width * size, start = (bv.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * width);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < width; k++) { const x = view[read](start + i * stride + k * size, true); out[i * width + k] = a.normalized ? Math.max(-1, x / max) : x; }
    return out;
  };
  const place = (node, [x, y, z]) => {
    const s = node.scale || [1, 1, 1], [a, b, c, w] = node.rotation || [0, 0, 0, 1], t = node.translation || [0, 0, 0];
    x *= s[0]; y *= s[1]; z *= s[2];
    const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
    return [x + w * tx + b * tz - c * ty + t[0], y + w * ty + c * tx - a * tz + t[1], z + w * tz + a * ty - b * tx + t[2]];
  };
  return json.nodes.map((node) => {
    const primitive = json.meshes[node.mesh].primitives[0], local = accessor(primitive.attributes.POSITION), pos = [];
    for (let i = 0; i < local.length; i += 3) pos.push(...place(node, [local[i], local[i + 1], local[i + 2]]));
    return { name: node.name.replace(/__mobile.*/, ""), pos, nor: [...accessor(primitive.attributes.NORMAL)], idx: [...accessor(primitive.indices)] };
  });
}
/** Which connected piece each vertex belongs to. */
function pieces(part) {
  const n = part.pos.length / 3, byPlace = new Map(), id = new Int32Array(n), parent = [];
  const root = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((k) => Math.round(part.pos[i * 3 + k] * 1e5)).join();
    if (!byPlace.has(key)) { byPlace.set(key, parent.length); parent.push(parent.length); }
    id[i] = byPlace.get(key);
  }
  for (let i = 0; i < part.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => root(id[part.idx[i + k]])); parent[a] = b; parent[root(b)] = root(c); }
  const order = new Map(), of = new Int32Array(n);
  for (let i = 0; i < n; i++) { const r = root(id[i]); if (!order.has(r)) order.set(r, order.size); of[i] = order.get(r); }
  return { of, count: order.size };
}
/** One round of curved (Phong) subdivision, for the large muscles that look faceted. */
function subdivide(part) {
  const P = [...part.pos], N = [...part.nor], X = [], made = new Map(), at = (list, i) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];
  const middle = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (made.has(key)) return made.get(key);
    const pa = at(P, a), pb = at(P, b), na = at(N, a), nb = at(N, b), c = pa.map((x, k) => (x + pb[k]) / 2);
    const qa = dot(sub(c, pa), na), qb = dot(sub(c, pb), nb), id = P.length / 3;
    P.push(...c.map((x, k) => x - .375 * (qa * na[k] + qb * nb[k]))); N.push(...unit(na.map((x, k) => x + nb[k])));
    made.set(key, id); return id;
  };
  for (let i = 0; i < part.idx.length; i += 3) { const [a, b, c] = part.idx.slice(i, i + 3), d = middle(a, b), e = middle(b, c), f = middle(c, a); X.push(a, d, f, d, b, e, f, e, c, d, e, f); }
  return { ...part, pos: P, nor: N, idx: X };
}

const parts = readModel(SOURCE);

// ---------- joints at rest (left side, metres) ----------
const skeleton = parts.find((p) => p.name === "skeleton"), bonePieces = pieces(skeleton);
const pointsOf = (piece) => { const out = []; for (let i = 0; i < bonePieces.of.length; i++) if (bonePieces.of[i] === piece) out.push(skeleton.pos.slice(i * 3, i * 3 + 3)); return out; };
const ends = (piece, share = .12) => { const p = pointsOf(piece), ys = p.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys), h = (hi - lo) * share; return [mean(p.filter((q) => q[1] > hi - h)), mean(p.filter((q) => q[1] < lo + h))]; };
const HUMERUS = 208, FEMUR = 268;
// thumb first; each one: metacarpal, then its phalanges
const FINGERS = [[252, 247, 238], [253, 248, 243, 239], [254, 249, 244, 240], [255, 250, 245, 241], [256, 251, 246, 242]];
const J = {
  shoulder: mean(pointsOf(HUMERUS).filter((p) => p[1] > 1.355 && p[0] < .182)), elbow: [ends(HUMERUS, .06)[1][0] + .004, 1.103, -.036], wrist: [.262, .858, .02],
  hip: mean(pointsOf(FEMUR).filter((p) => p[1] > .845 && p[0] < .09)), knee: [.081, .445, -.02], ankle: [.086, .068, -.04], ball: [.1, .02, .075], clavicle: [.02, 1.405, .03],
};
J.shoulder[1] = 1.38;
const knuckles = FINGERS.map((f) => f.slice(1).map((c) => ends(c, .2)[0])), tips = FINGERS.map((f) => ends(f.at(-1), .2)[1]);
const SPINE = [.93, 1, 1.07, 1.14, 1.2]; // heights where the trunk bones meet

const BONES = ["pelvis", "sp1", "sp2", "sp3", "chest", "neck", "head"];
for (const s of "LR") {
  BONES.push(...["scap", "uarm", "f0", "f1", "f2", "f3", "hand", "thigh", "shin", "foot", "toe"].map((b) => b + s));
  for (let i = 0; i < 5; i++) for (let k = 0; k < knuckles[i].length; k++) BONES.push(`g${i}${k}${s}`);
}
const boneIndex = Object.fromEntries(BONES.map((b, i) => [b, i]));

// ---------- which bones move each point (left side) ----------
const mix = (a, b, t) => { const o = {}; for (const k in a) o[k] = (o[k] || 0) + a[k] * (1 - t); for (const k in b) o[k] = (o[k] || 0) + b[k] * t; return o; };
function trunk(y) {
  if (y > 1.4) { const a = ramp(1.41, 1.47, y), b = ramp(1.5, 1.555, y); return { chest: 1 - a, neck: a * (1 - b), head: b }; }
  if (y <= SPINE[0]) return { pelvis: 1 };
  for (let i = 0; i < 4; i++) if (y < SPINE[i + 1]) { const t = (y - SPINE[i]) / (SPINE[i + 1] - SPINE[i]); return { [BONES[i]]: 1 - t, [BONES[i + 1]]: t }; }
  return { chest: 1 };
}
const forearm = (p) => { const t = Math.min(1, Math.max(0, along(p, J.elbow, J.wrist) / len(sub(J.wrist, J.elbow)))) * 3, i = Math.min(2, Math.floor(t)); return { [`f${i}L`]: 1 - (t - i), [`f${i + 1}L`]: t - i }; };
function hand(p) {
  let ray = 0, nearest = 9;
  for (let i = 0; i < 5; i++) { const c = [...knuckles[i], tips[i]]; for (let k = 0; k < c.length - 1; k++) { const d = toSegment(p, c[k], c[k + 1]); if (d < nearest) { nearest = d; ray = i; } } }
  const c = [...knuckles[ray], tips[ray]]; let k = -1;
  for (let q = 0; q < knuckles[ray].length; q++) if (along(p, c[q], c[q + 1]) > 0) k = q;
  if (k < 0) return along(p, c[0], c[1]) > -.008 ? { handL: .6, [`g${ray}0L`]: .4 } : { handL: 1 };
  const t = .5 + .5 * ramp(0, .01, along(p, c[k], c[k + 1]));
  return { [k ? `g${ray}${k - 1}L` : "handL"]: 1 - t, [`g${ray}${k}L`]: t };
}
function lowerArm(p) {
  const w = along(p, J.wrist, [.268, .77, .04]);
  if (w > .012) return hand(p);
  return mix(mix({ uarmL: 1 }, forearm(p), ramp(-.03, .035, along(p, J.elbow, J.wrist))), { handL: 1 }, ramp(-.014, .014, w));
}
const upperArm = (p) => mix(mix({ scapL: 1 }, { uarmL: 1 }, ramp(-.03, .055, along(p, J.shoulder, J.elbow))), { f0L: 1 }, ramp(-.035, .03, along(p, J.elbow, J.wrist)));
const foot = (base, p, t) => { const r = mix(base, { footL: 1 }, t); return t > .6 ? mix(r, { toeL: 1 }, ramp(.062, .088, p[2] + (p[0] - .1) * .5)) : r; };
function leg(p) {
  const o = mix(mix({ pelvis: 1 }, { thighL: 1 }, ramp(-.05, .09, along(p, J.hip, J.knee))), { shinL: 1 }, ramp(-.035, .035, along(p, J.knee, J.ankle)));
  return foot(o, p, ramp(.03, -.03, p[1] - J.ankle[1] - .012 - (p[2] > -.02 ? .02 : 0)));
}
const FOREARM = /brachiorad|carpi|palmaris|digit|pollic|pronator|supinator|anconeus|indicis/;
const LEG = /hallucis|digitorum_longus|tibialis|fibularis|popliteus|gastroc|soleus|plantaris|vastus|rectus_fem|biceps_fem|semi|sartorius|gracilis|tensor/;
function muscleWeights(name, p) {
  if (/^deltoid/.test(name)) return mix({ scapL: 1 }, { uarmL: 1 }, ramp(-.05, .075, along(p, J.shoulder, J.elbow)));
  if (/^pectoralis_major/.test(name)) return mix(mix({ chest: 1 }, { scapL: 1 }, .5 * ramp(.05, .12, p[0])), { uarmL: 1 }, ramp(.105, .18, p[0]));
  if (/latissimus/.test(name)) return mix(trunk(p[1]), { uarmL: 1 }, 1 - ramp(.015, .115, len(sub(p, [.165, 1.3, -.03]))));
  if (/^teres|infraspin|supraspin|subscap/.test(name)) return mix({ scapL: 1 }, { uarmL: 1 }, ramp(.125, .185, p[0]));
  if (/pectoralis_minor/.test(name)) return mix({ chest: 1 }, { scapL: 1 }, ramp(1.29, 1.39, p[1]));
  if (/serratus_anterior/.test(name)) return mix({ chest: 1 }, { scapL: 1 }, ramp(0, -.09, p[2]) * .9);
  if (/trapezius|rhomboid|levator/.test(name)) return mix(trunk(p[1]), { scapL: 1 }, ramp(.015, .1, p[0]));
  if (/biceps_brachii|brachialis|^triceps|coracobr/.test(name)) return upperArm(p);
  if ((FOREARM.test(name) && !/longus/.test(name)) || /pollicis|carpi|palmaris/.test(name)) return lowerArm(p);
  if (LEG.test(name) && !/adductor/.test(name)) return leg(p);
  if (/adductor|pectineus/.test(name)) return mix({ pelvis: 1 }, { thighL: 1 }, ramp(.01, .12, len(sub(p, [.02, .83, .02]))));
  if (/gluteus_maximus/.test(name)) return mix({ pelvis: 1 }, { thighL: 1 }, ramp(.93, .76, p[1]) * ramp(.02, .1, p[0]));
  if (/gluteus/.test(name)) return mix({ pelvis: 1 }, { thighL: 1 }, ramp(.05, .135, p[0]) * ramp(.95, .83, p[1]));
  if (/psoas/.test(name)) return mix(trunk(p[1]), { thighL: 1 }, ramp(.9, .79, p[1]));
  return trunk(p[1]);
}
/** Loose pieces (head, hands, feet, connective tissue): by where they are. */
function looseWeights(piece, p) {
  if (piece.knee) return { thighL: .5, shinL: .5 };
  if (!piece.arm && piece.y0 > 1.05 && piece.y1 < 1.45 && piece.x0 > .028) return { chest: 1 };
  if (piece.arm) return lowerArm(p);
  if (piece.y1 < .13) return foot({ footL: 1 }, p, 1);
  return piece.y0 < .3 || piece.band ? leg(p) : trunk(p[1]);
}
/** Bones are rigid: one weight for the whole piece, except the forearm that twists. */
function boneWeights(piece, p, all) {
  const { x0, x1, y0, y1, c } = piece;
  if (x0 > .2 && y0 > .84 && y1 > 1.05) return c[0] > .245 ? forearm(p) : mix({ f0L: 1 }, forearm(p), .55); // the radius turns, the ulna less
  if (x0 > .2 && y1 < .87) {
    let bone = null;
    FINGERS.forEach((ray, i) => ray.forEach((id, k) => { const o = all[id]; if (o && k && Math.abs(o.y0 - y0) < .002 && Math.abs(o.c[0] - c[0]) < .003) bone = `g${i}${k - 1}L`; }));
    return { [bone || "handL"]: 1 };
  }
  if (y1 < .09 || (y1 < .2 && y0 < .09)) return { [c[2] > .078 ? "toeL" : "footL"]: 1 };
  if (y0 > .05 && y1 < .44) return { shinL: 1 };
  if (y1 < .47 && y0 > .4) return { thighL: .5, shinL: .5 }; // kneecap
  if (y0 < .5 && y1 > .8 && y1 < .9) return { thighL: 1 };
  if (x0 > .14 && y0 > 1.05) return { uarmL: 1 };
  if (x0 > .055 && y0 > 1.2 && y1 < 1.45 && c[2] < -.03) return { scapL: 1 };
  if (y0 > 1.38 && y1 < 1.45 && x0 > .012 && x1 < .2 && c[2] > -.02 && piece.n >= 80) return { scapL: 1 }; // collarbone
  if (y0 > 1.5) return { head: 1 };
  if (y1 < 1.02 && y0 > .78) return { pelvis: 1 };
  return trunk(x1 < .05 ? c[1] : Math.max(1.2, c[1]) > 1.44 ? 1.4 : y0 > 1 ? 1.3 : c[1]);
}

// ---------- muscle groups and fibres ----------
const GROUPS = { none: 0, pecs: 1, lats: 2, traps: 3, delts: 4, biceps: 5, triceps: 6, forearms: 7, abs: 8, obliques: 9, lowerBack: 10, glutes: 11, quads: 12, hamstrings: 13, calves: 14, adductors: 15, deltFront: 16, bone: 17, tissue: 18, head: 19, deltRear: 20 };
const GROUP_OF = [
  [/^pectoralis_major/, "pecs"], [/latissimus|teres_major/, "lats"], [/trapezius|rhomboid/, "traps"], [/deltoid_anterior/, "deltFront"], [/deltoid_posterior/, "deltRear"], [/deltoid/, "delts"],
  [/biceps_brachii|^brachialis/, "biceps"], [/^triceps/, "triceps"], [/rectus_abd/, "abs"], [/oblique/, "obliques"], [/iliocostalis/, "lowerBack"], [/gluteus/, "glutes"],
  [/rectus_fem|vastus/, "quads"], [/biceps_fem|semi/, "hamstrings"], [/gastroc|soleus|plantaris/, "calves"], [/adductor|gracilis|pectineus/, "adductors"], [/^(?!.*(hallucis|digitorum_longus)).*(brachiorad|carpi|palmaris|digit|pollic|pronator|anconeus|indicis)/, "forearms"],
];
// Where the fibres of the fan-shaped muscles come from.
const FAN = { pectoralis_major: [.2, 1.31, -.01], latissimus: [.19, 1.36, -.03], trapezius_upper: [0, .95, -.12], trapezius_middle: [.9, 1.42, 0], trapezius_lower: [.2, 1.3, 0], external_oblique: [-.35, .75, .1], gluteus_maximus: [.32, .62, -.05], gluteus_medius: [.13, .8, 0], rectus_abdominis: [.04, -1, .1] };
// Deep muscles that never show: left out, to keep the file small.
const HIDDEN = /subscapularis|multifidus|quadratus_lumb|transversus_abd|internal_oblique|pronator_quadr|deep_head|supinator|piriformis|obturator|gemellus|quadratus_fem|gluteus_minimus|scalenus|splenius_colli|longissimus|spinalis|iliocostalis_thor|serratus_posterior|tibialis_posterior|popliteus|vastus_intermedius|adductor_brevis|flexor_digitorum_profundus|flexor_pollicis_longus|iliacus/;
const SMOOTHED = /^(pectoralis_major|deltoid|latissimus|trapezius|biceps_brachii|triceps|brachialis|gluteus_max|gluteus_med|teres|infraspin|rectus_fem|vastus|gastroc|soleus|external_obl|rectus_abd|semit|biceps_fem_long)/;

// ---------- the body, part by part ----------
const V = { pos: [], nor: [], bones: [], share: [], group: [], fibre: [], belly: [] }, middle = [], left = [];
let base = 0;
for (let part of parts) {
  if (/_right$/.test(part.name)) continue; // the right side is the left one mirrored
  const key = part.name.replace(/_left$/, ""), isBone = key === "skeleton", loose = /head_hands|connective/.test(key);
  if (HIDDEN.test(key)) continue;
  if (SMOOTHED.test(key)) part = subdivide(part);
  if (key === "external_oblique") { // its flat front hides the abs: open it
    const idx = [];
    for (let i = 0; i < part.idx.length; i += 3) { const t = part.idx.slice(i, i + 3); if (!t.every((v) => Math.abs(part.pos[v * 3]) < .082 && part.pos[v * 3 + 2] > .03)) idx.push(...t); }
    part = { ...part, idx };
  }
  const n = part.pos.length / 3, points = Array.from({ length: n }, (_, i) => part.pos.slice(i * 3, i * 3 + 3));
  const split = isBone || loose ? pieces(part) : null, list = split ? Array.from({ length: split.count }, () => ({ x0: 9, x1: -9, y0: 9, y1: -9, lo: 9, hi: -9, n: 0, c: [0, 0, 0] })) : [];
  if (split) {
    points.forEach(([x, y, z], i) => {
      const o = list[split.of[i]], a = Math.abs(x);
      o.n++; o.x0 = Math.min(o.x0, a); o.x1 = Math.max(o.x1, a); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); o.lo = Math.min(o.lo, x); o.hi = Math.max(o.hi, x); o.c[0] += a; o.c[1] += y; o.c[2] += z;
    });
    for (const o of list) { o.c = o.c.map((x) => x / o.n); o.arm = o.x0 > .2 && o.y1 < 1; o.band = o.x0 > .08 && o.y0 < .42 && o.y1 > .9; o.knee = o.y0 > .42 && o.y1 < .47; o.side = o.lo > -.0005 ? 1 : o.hi < .0005 ? -1 : 0; }
  }
  // the muscle's long axis, for its fibres and where it swells
  const centre = mean(points); let axis = [.1, 1, .1];
  for (let r = 0; r < 30; r++) { const o = [0, 0, 0]; for (const p of points) { const d = sub(p, centre), k = dot(d, axis); for (let a = 0; a < 3; a++) o[a] += d[a] * k; } axis = unit(o); }
  const e2 = unit(cross(axis, [.3, .1, 1])), e3 = cross(axis, e2), reach = points.map((p) => dot(sub(p, centre), axis)), t0 = Math.min(...reach), t1 = Math.max(...reach);
  const fan = Object.keys(FAN).find((k) => key.startsWith(k)), group = isBone ? "bone" : loose ? (key[0] === "c" ? "tissue" : "head") : GROUP_OF.find(([re]) => re.test(key))?.[1] ?? "none";
  let W = [];
  points.forEach((p, i) => {
    const m = [Math.abs(p[0]), p[1], p[2]];
    W.push(isBone ? boneWeights(list[split.of[i]], m, list) : loose ? looseWeights(list[split.of[i]], m) : muscleWeights(key, m));
    const d = sub(p, fan ? FAN[fan] : centre); V.fibre.push(fan ? Math.atan2(d[1], d[0]) : Math.atan2(dot(d, e3), dot(d, e2)));
    let belly = isBone || loose ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, (reach[i] - t0) / (t1 - t0)))) ** 1.5;
    if (key === "rectus_abdominis") belly = ramp(0, .012, Math.min(...[1.035, 1.095, 1.158].map((c) => Math.abs(m[1] - c)))) * ramp(.85, .93, m[1]) * ramp(1.258, 1.235, m[1]) * ramp(.002, .012, m[0]);
    V.belly.push(Math.round(255 * belly)); V.group.push(GROUPS[group]);
  });
  if (!isBone && !loose) { // smooth the weights over the surface
    const id = new Int32Array(n), places = new Map();
    points.forEach((p, i) => { const k = p.map((x) => Math.round(x * 1e5)).join(); if (!places.has(k)) places.set(k, places.size); id[i] = places.get(k); });
    const near = Array.from({ length: places.size }, () => new Set()); let U = Array(places.size);
    for (let i = 0; i < part.idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = id[part.idx[i + a]], y = id[part.idx[i + b]]; near[x].add(y); near[y].add(x); }
    W.forEach((w, i) => { U[id[i]] = w; });
    for (let r = 0; r < 4; r++) U = U.map((u, i) => { if (!near[i].size) return u; const o = {}; for (const j of near[i]) for (const b in U[j]) o[b] = (o[b] || 0) + U[j][b] / near[i].size; return mix(u, o, .5); });
    W = W.map((_, i) => U[id[i]]);
  }
  W.forEach((w, i) => {
    const top = Object.entries(w).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), total = top.reduce((s, x) => s + x[1], 0);
    for (let k = 0; k < 4; k++) { const [bone, x] = top[k] ?? [top[0][0], 0]; if (boneIndex[bone] === undefined) throw new Error(`${bone} (${key})`); V.bones.push(boneIndex[bone]); V.share.push(Math.min(255, Math.round(x / total * 64) * 4)); }
    V.pos.push(...points[i]); V.nor.push(...[0, 1, 2].map((a) => Math.round(Math.max(-1, Math.min(1, part.nor[i * 3 + a])) * 127)));
  });
  for (let i = 0; i < part.idx.length; i += 3) { const t = part.idx.slice(i, i + 3), side = split ? list[split.of[t[0]]].side : 1; if (side >= 0) (side ? left : middle).push(...t.map((x) => x + base)); }
  base += n;
}

// ---------- the file: vertices in order of use, differences, then gzip ----------
const order = new Map(), index = [];
let next = 0, middleVertices = 0;
for (const [k, list] of [middle, left].entries()) {
  for (const x of list) { const i = order.get(x); if (i === undefined) { order.set(x, next++); index.push(0); } else index.push(next - i); } // 0: a new vertex, n: the nth last one
  if (!k) middleVertices = next; }
const from = [...order.keys()], chunks = [];
/** Low bytes then high bytes: gzip likes it. */
const planes = (values) => { const out = Buffer.alloc(values.length * 2); values.forEach((x, i) => { out[i] = x & 255; out[values.length + i] = (x >> 8) & 255; }); return out; };
if (index.some((x) => x > 65535)) throw new Error("index step too large");
const steps = (read, width) => { const out = []; for (let k = 0; k < width; k++) { let last = 0; for (const v of from) { const x = read(v, k); out.push(x - last); last = x; } } return out; };
chunks.push(planes(index));
chunks.push(planes(steps((v, k) => Math.round((V.pos[v * 3 + k] + .5) / 2.5 * 65535), 3)));
chunks.push(Buffer.from(steps((v, k) => V.nor[v * 3 + k], 3).map((x) => x & 255)));
chunks.push(Buffer.from(steps((v, k) => V.bones[v * 4 + k], 4).map((x) => x & 255)));
chunks.push(Buffer.from(steps((v, k) => V.share[v * 4 + k], 4).map((x) => x & 255)));
chunks.push(Buffer.from(from.map((v) => V.group[v])));
chunks.push(Buffer.from(from.map((v) => Math.round((V.fibre[v] / Math.PI + 1) * 127.5) & 255)));
chunks.push(Buffer.from(steps((v) => V.belly[v], 1).map((x) => x & 255)));
const head = Buffer.alloc(16); [index.length, from.length, middle.length, middleVertices].forEach((x, i) => head.writeUInt32LE(x, i * 4));
const raw = Buffer.concat([head, ...chunks]), file = zlib.gzipSync(raw, { level: 9 }), hash = createHash("sha256").update(file).digest("hex");
fs.writeFileSync(OUT, file);

const short = (x) => Array.isArray(x) ? x.map(short) : Math.round(x * 1e4) / 1e4, line = (x) => JSON.stringify(x).replace(/,/g, ", ").replace(/"(\w+)":/g, "$1: ");
fs.writeFileSync(SKELETON, `/** Written by scripts/build-exercise-body.mjs: do not edit. The anatomical body at rest, left side, metres. */
type P = [number, number, number];
export const BODY_FILE = { url: "/models/anatomy/motion-body.bin?v=${hash.slice(0, 12)}", bytes: ${file.length}, rawBytes: ${raw.length} };
export const BONES = ${line(BONES)};
export const REST: Record<"shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle" | "ball" | "clavicle", P> = ${line(Object.fromEntries(Object.entries(J).map(([k, v]) => [k, short(v)])))};
/** Finger joints (thumb first), then the finger tips. */
export const KNUCKLES: P[][] = ${line(short(knuckles))};
export const TIPS: P[] = ${line(short(tips))};
export const SPINE = ${line(SPINE)};
export const GROUPS = ${line(GROUPS)};
`);
console.log({ vertices: from.length, triangles: index.length / 3, raw: raw.length, gzip: file.length });
