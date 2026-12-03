/**
 * The 3D exercise figure: how a movement is described and how a pose is solved from it.
 * Pure maths (no three.js), so the app, the thumbnail renderer and the tests share it.
 *
 * Units are metres, y up, the figure faces +z; the figure's left side is +x.
 * A movement has two poses (A, start; B, end). Between them the pelvis and the hands/feet move in
 * straight lines, the trunk tilts, and arms and legs are solved from their end point and an
 * elbow/knee hint, so limbs keep their length all through the movement.
 */

export type V3 = [number, number, number];
export type ArmPreset = "chest" | "head" | "hips" | "barBack" | "face" | "front";
export type Limb = { w?: V3; e?: V3; arm?: ArmPreset; a?: V3; k?: V3; t?: V3 };
export type PoseSpec = {
  /** Pelvis centre. */
  P: V3;
  /** Trunk tilt in degrees: 0 upright, + leaning forward (90 = face down), − leaning back (−90 = lying on the back). */
  pitch: number;
  /** Extra head tilt, degrees (+ chin down). */
  head?: number;
  /** Trunk rotation around its own axis, degrees (+ turns the chest to the figure's left). */
  twist?: number;
  /** Shoulders raised, metres (shrugs). */
  shrug?: number;
  L: Limb;
  /** Right side; by default the left side mirrored. */
  R?: Limb;
};

export type MuscleId = "pecs" | "lats" | "traps" | "delts" | "biceps" | "triceps" | "forearms" | "abs" | "obliques" | "lowerBack" | "glutes" | "quads" | "hamstrings" | "calves";

export type Gear =
  | { type: "bar"; between: [JointName, JointName]; length: number; plates?: number }
  | { type: "dumbbell"; at: JointName | "mid"; axis: "x" | "y" | "z" | "grip"; size?: number }
  | { type: "cable"; from: V3; to: JointName | "mid" }
  | { type: "rope"; at: "mid" }
  | { type: "wheel"; at: "mid" }
  | { type: "pad"; seg: [JointName, JointName]; t: number; r: number; length: number; offset?: number; out?: number }
  | { type: "plate"; between: [JointName, JointName]; normal: V3; size: [number, number] }
  | { type: "torsoPad"; size: [number, number, number] }
  | { type: "box"; c: V3; size: V3; along?: V3; material?: "frame" | "pad" | "steel" }
  | { type: "rod"; from: V3; to: V3; r: number; material?: "frame" | "steel" };

export type Motion = { A: PoseSpec; B: PoseSpec; muscles: MuscleId[]; gear: Gear[]; cycle?: number };

export const JOINTS = ["P", "C", "N", "H", "sL", "eL", "wL", "hL", "kL", "aL", "tL", "sR", "eR", "wR", "hR", "kR", "aR", "tR"] as const;
export type JointName = (typeof JOINTS)[number];
export type Joints = Record<JointName, V3>;
export type Frame = { x: V3; up: V3; fwd: V3 };
export type Solved = { J: Joints; frame: Frame; reachError: number };

export const LENGTHS = { spine: .42, neck: .12, head: .14, shoulder: .19, hip: .10, upper: .29, fore: .26, thigh: .42, shin: .42, foot: .16 };

// ---------- vectors ----------
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a: V3, b: V3, p: number): V3 => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
export const dist = (a: V3, b: V3) => len(sub(a, b));
const mirror = (a: V3): V3 => [-a[0], a[1], a[2]];
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Rodrigues rotation of v around a unit axis. */
function rotate(v: V3, axis: V3, deg: number): V3 {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)));
}

/** The trunk's axes for a tilt and a twist: x = the figure's left, up = pelvis → chest, fwd = where the chest faces. */
export function trunkFrame(pitch: number, twist = 0): Frame {
  const up: V3 = [0, Math.cos(rad(pitch)), Math.sin(rad(pitch))];
  let fwd: V3 = [0, -Math.sin(rad(pitch)), Math.cos(rad(pitch))];
  let x: V3 = [1, 0, 0];
  if (twist) { fwd = rotate(fwd, up, twist); x = rotate(x, up, twist); }
  return { x, up, fwd };
}

/** A point given in the trunk's own axes (left, up, forward) from a base point. */
export const local = (base: V3, f: Frame, lx: number, ly: number, lz: number): V3 => add(add(add(base, mul(f.x, lx)), mul(f.up, ly)), mul(f.fwd, lz));

/** Two-bone chain: from the root to the target, bending toward the hint. Returns the middle joint and the reached end. */
export function ik(root: V3, target: V3, hint: V3, l1: number, l2: number) {
  const toT = sub(target, root);
  const d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, len(toT)));
  const dir = norm(toT);
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const toH = sub(hint, root);
  let bend = sub(toH, mul(dir, dot(toH, dir)));
  if (len(bend) < 1e-6) bend = Math.abs(dir[1]) < .9 ? [0, 1, 0] : [0, 0, 1];
  bend = norm(bend);
  const mid = add(add(root, mul(dir, l1 * cosA)), mul(bend, l1 * sinA));
  const end = add(root, mul(dir, d));
  return { mid, end, error: dist(end, target) };
}

/** Where the hands go for the preset arm positions, from the trunk frame. */
function armPreset(preset: ArmPreset, side: 1 | -1, C: V3, H: V3, f: Frame) {
  switch (preset) {
    case "chest": return { w: local(C, f, .07 * side, -.12, .15), e: local(C, f, .26 * side, -.22, .05) };
    case "head": return { w: local(H, f, .07 * side, .0, -.1), e: local(H, f, .3 * side, .02, .02) };
    case "hips": return { w: local(C, f, .19 * side, -.38, .02), e: local(C, f, .38 * side, -.2, -.05) };
    case "barBack": return { w: local(C, f, .45 * side, .05, -.08), e: local(C, f, .42 * side, -.12, -.2) };
    case "face": return { w: local(H, f, .08 * side, -.04, .09), e: local(H, f, .22 * side, -.25, .1) };
    case "front": return { w: local(C, f, .05 * side, -.14, .33), e: local(C, f, .24 * side, -.22, .15) };
  }
}

const DEFAULT_TOE = (a: V3): V3 => [a[0] + (a[0] > 0 ? .01 : -.01), Math.max(.03, a[1] - .06), a[2] + .15];

/** The pose at p (0 = A, 1 = B). */
export function solve(motion: Motion, p: number): Solved {
  const { A, B } = motion;
  const P = lerp(A.P, B.P, p);
  const f = trunkFrame(A.pitch + (B.pitch - A.pitch) * p, (A.twist ?? 0) + ((B.twist ?? 0) - (A.twist ?? 0)) * p);
  const headPitch = A.pitch + (B.pitch - A.pitch) * p + (A.head ?? 0) + ((B.head ?? 0) - (A.head ?? 0)) * p;
  const hf = trunkFrame(headPitch, (A.twist ?? 0) + ((B.twist ?? 0) - (A.twist ?? 0)) * p);
  const shrug = (A.shrug ?? 0) + ((B.shrug ?? 0) - (A.shrug ?? 0)) * p;
  const C = add(P, mul(f.up, LENGTHS.spine));
  const N = local(C, f, 0, LENGTHS.neck, .01);
  const H = add(N, add(mul(hf.up, LENGTHS.head), mul(hf.fwd, .02)));
  const J = { P, C, N, H } as Joints;
  let reachError = 0;
  for (const side of [1, -1] as const) {
    const s = side === 1 ? "L" : "R";
    const limbA = side === 1 ? A.L : A.R ?? mirrorLimb(A.L), limbB = side === 1 ? B.L : B.R ?? mirrorLimb(B.L);
    const sh = local(C, f, LENGTHS.shoulder * side, .03 + shrug, 0);
    const hp = local(P, f, LENGTHS.hip * side, -.05, 0);
    const armA = armTargets(limbA, side, P, f), armB = armTargets(limbB, side, P, f);
    // Presets follow the trunk, so they are recomputed from the current frame.
    const presetA = limbA.arm ? armPreset(limbA.arm, side, C, H, f) : null, presetB = limbB.arm ? armPreset(limbB.arm, side, C, H, f) : null;
    const wA = presetA?.w ?? armA.w, wB = presetB?.w ?? armB.w, eA = presetA?.e ?? armA.e, eB = presetB?.e ?? armB.e;
    const arm = ik(sh, lerp(wA, wB, p), lerp(eA, eB, p), LENGTHS.upper, LENGTHS.fore);
    const legA = legTargets(limbA, side), legB = legTargets(limbB, side);
    const leg = ik(hp, lerp(legA.a, legB.a, p), lerp(legA.k, legB.k, p), LENGTHS.thigh, LENGTHS.shin);
    const toeDir = norm(lerp(norm(sub(legA.t, legA.a)), norm(sub(legB.t, legB.a)), p));
    reachError = Math.max(reachError, arm.error, leg.error);
    Object.assign(J, { ["s" + s]: sh, ["e" + s]: arm.mid, ["w" + s]: arm.end, ["h" + s]: hp, ["k" + s]: leg.mid, ["a" + s]: leg.end, ["t" + s]: add(leg.end, mul(toeDir, LENGTHS.foot)) });
  }
  return { J, frame: f, reachError };
}

function mirrorLimb(l: Limb): Limb {
  return { arm: l.arm, w: l.w && mirror(l.w), e: l.e && mirror(l.e), a: l.a && mirror(l.a), k: l.k && mirror(l.k), t: l.t && mirror(l.t) };
}

/** Arms hanging at the sides when nothing else is said. */
function armTargets(l: Limb, side: 1 | -1, P: V3, f: Frame) {
  const C = add(P, mul(f.up, LENGTHS.spine));
  return { w: l.w ?? local(C, f, .21 * side, -.52, .03), e: l.e ?? local(C, f, .22 * side, -.25, -.1) };
}

/** Legs straight under the hips when nothing else is said. */
function legTargets(l: Limb, side: 1 | -1) {
  const a = l.a ?? [.11 * side, .09, 0] as V3;
  return { a, k: l.k ?? [a[0], .5, a[2] + .15] as V3, t: l.t ?? DEFAULT_TOE(a) };
}

/** Points around the figure over the whole movement, to frame the camera. */
export function bounds(motion: Motion) {
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of [0, .5, 1]) for (const v of Object.values(solve(motion, p).J)) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], v[i]); max[i] = Math.max(max[i], v[i]); }
  return { min, max, center: mul(add(min, max), .5), size: Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) };
}

/** 0 → 1 → 0 with a short hold at each end. */
export function phase(t: number, cycle: number) {
  const x = (t % cycle) / cycle;
  return Math.min(1, Math.max(0, ((1 - Math.cos(2 * Math.PI * x)) / 2) * 1.15 - .075));
}
