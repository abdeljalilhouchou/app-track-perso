/**
 * The skeleton of the anatomical body and its poses. A movement says where the pelvis is, how the
 * trunk leans, and for each limb either what the hand or the foot must reach, or the direction of
 * its two segments; everything else (elbows, knees, shoulder blades, wrists, fingers) is solved here.
 *
 * Metres and degrees, y up, the body faces +z and its left side is +x. Limbs are described for the
 * left side: for the right one, x means "outward" too, so one description serves both.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { BONES, KNUCKLES, REST, SPINE, TIPS } from "./skeleton";

export type V3 = [number, number, number];
type Bone = "chest" | "head" | "pelvis";
export type Arm = {
  /** What the hand holds, in the room, or on the resting body when `in` names a bone. */
  grip?: V3;
  /** Which way the elbow points. */
  pole?: V3;
  /** Or: directions of the upper arm and of the forearm. */
  up?: V3; fore?: V3;
  in?: Bone;
  /** How the hand is turned: where the palm faces, and the handle it closes on (toward the thumb with `thumb`). */
  palm?: V3; axis?: V3; thumb?: V3;
  /** Or: forearm turn (0 palm up in a curl, 85 hammer, 170 palm down) and wrist flexion. */
  turn?: number; wrist?: number;
  /** The most the wrist may bend to follow the handle. */
  swing?: number;
  /** Shoulder blade: pulled back (negative) and raised; `lift` is how much it follows the arm. */
  retract?: number; shrug?: number; lift?: number;
  /** Fingers: 1 closed on a handle, 0 flat. */
  close?: number;
};
export type Leg = {
  ankle?: V3;
  /** Or: where the ball of the foot stays, for heels that rise. */
  ball?: V3;
  pole?: V3;
  /** Or: directions of the thigh and of the shin. */
  thigh?: V3; shin?: V3;
  /** Toes turned out, heel raised (the foot in the room), or `flex`: foot against the shin, + pointed. */
  yaw?: number; heel?: number; flex?: number;
  /** Toes stay flat on the floor when the heel rises. */
  flat?: boolean;
  /** The foot clears the floor halfway (a step). */
  step?: number;
};
export type Pose = {
  /** Middle of the hip joints. */
  at: V3;
  /** Leans: 0 upright, 90 face down, −90 on the back. */
  pelvis: number; chest: number; head: number;
  twist?: number;
  /** The whole body turned around its length: −90 lying on the left side. */
  side?: number;
  arm: Arm; armR?: Arm; leg: Leg; legR?: Leg;
};
type Side = "L" | "R";
export type Joints = Record<`${"s" | "e" | "w" | "g" | "h" | "k" | "a" | "b"}${Side}` | "P" | "top", Vector3> & {
  hand: Record<Side, Quaternion>;
  /** How far hands and feet stay from their target. */
  miss: number;
  /** Largest wrist bend and forearm turn, degrees. */
  wrist: number;
  turn: Record<Side, number>;
  /** A point of the resting body, moved with its bone. */
  move: (bone: string, point: V3) => Vector3;
  turnOf: (bone: string) => Quaternion;
};

const vec = (a: V3) => new Vector3(a[0], a[1], a[2]), rad = (d: number) => (d * Math.PI) / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const about = (axis: Vector3, degrees: number) => new Quaternion().setFromAxisAngle(axis, rad(degrees));

// ---------- between two poses ----------
const DIRECTIONS = new Set(["up", "fore", "pole", "palm", "axis", "thumb", "thigh", "shin"]);
function between(a: V3, b: V3, t: number): V3 {
  const x = vec(a).normalize(), y = vec(b).normalize(), angle = x.angleTo(y);
  if (angle < 1e-4) return a;
  const s = Math.sin(angle), p = Math.sin((1 - t) * angle) / s, q = Math.sin(t * angle) / s;
  return [x.x * p + y.x * q, x.y * p + y.y * q, x.z * p + y.z * q];
}
/** The pose at t between two poses written the same way: positions in line, directions along an arc. */
export function blend<T>(a: T, b: T, t: number, name = ""): T {
  if (typeof a === "number") return ((a as number) + ((b as number) - a) * t) as T;
  if (Array.isArray(a)) return (DIRECTIONS.has(name) ? between(a as unknown as V3, b as unknown as V3, t) : a.map((x, i) => x + ((b as number[])[i] - x) * t)) as T;
  if (a && typeof a === "object") return Object.fromEntries(Object.keys({ ...a, ...b }).map((k) => { const key = k as keyof T; return [k, a[key] === undefined ? b[key] : b[key] === undefined ? a[key] : blend(a[key], b[key], t, k)]; })) as T;
  return a;
}

// ---------- the solver ----------
/** Rotation taking a resting pair (direction, hinge) to the posed pair. */
function toward(d0: Vector3, h0: Vector3, d1: Vector3, h1: Vector3) {
  const basis = (d: Vector3, h: Vector3) => { const y = d.clone().normalize(), x = h.clone().addScaledVector(y, -h.dot(y)).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y))); };
  return basis(d1, h1).multiply(basis(d0, h0).invert());
}
/** Two segments from a joint to a target, bending toward the pole. */
function reach(root: Vector3, target: Vector3, pole: Vector3, l1: number, l2: number) {
  const to = target.clone().sub(root), d = Math.min(l1 + l2 - .0008, Math.max(Math.abs(l1 - l2) + .01, to.length())), dir = to.normalize();
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c)), bend = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return { mid: root.clone().addScaledVector(dir, l1 * c).addScaledVector(bend, l1 * s), end: root.clone().addScaledVector(dir, d) };
}

const at = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<string, number>;
const GRIP: V3 = [.272, .766, .072];
const side = (s: Side) => {
  const m = (p: V3) => new Vector3(s === "L" ? p[0] : -p[0], p[1], p[2]);
  return { shoulder: m(REST.shoulder), elbow: m(REST.elbow), wrist: m(REST.wrist), hip: m(REST.hip), knee: m(REST.knee), ankle: m(REST.ankle), ball: m(REST.ball), clavicle: m(REST.clavicle), knuckles: KNUCKLES.map((f) => f.map(m)), tips: TIPS.map(m), grip: m(GRIP) };
};
const rest = { L: side("L"), R: side("R") };
export const LENGTHS = { upper: rest.L.shoulder.distanceTo(rest.L.elbow), fore: rest.L.elbow.distanceTo(rest.L.wrist), thigh: rest.L.hip.distanceTo(rest.L.knee), shin: rest.L.knee.distanceTo(rest.L.ankle) };

export function createRig() {
  const n = BONES.length, q = Array.from({ length: n }, () => new Quaternion()), shift = Array.from({ length: n }, () => new Vector3());
  /** Two vec4 per bone (dual quaternion), read by the body's shader. */
  const bones = new Float32Array(n * 8);
  // the bone turns by r around its resting point `from`, which goes to `to`
  const set = (bone: string, r: Quaternion, from: Vector3, to: Vector3) => { const i = at[bone]; q[i].copy(r); shift[i].copy(to).sub(from.clone().applyQuaternion(r)); };
  const move = (bone: string, p: Vector3) => p.clone().applyQuaternion(q[at[bone]]).add(shift[at[bone]]);

  function solve(P: Pose): Joints {
    const J = { hand: {}, turn: {}, miss: 0, wrist: 0 } as unknown as Joints;
    const side = P.side ?? 0, turned = about(Y, side + (P.twist ?? 0)), pelvis = about(X, P.pelvis).multiply(about(Y, side)), chest = about(X, P.chest).multiply(turned), head = about(X, P.head).multiply(turned);
    const hips = new Vector3(0, rest.L.hip.y, rest.L.hip.z);
    set("pelvis", pelvis, hips, vec(P.at));
    ["pelvis", "sp1", "sp2", "sp3", "chest"].forEach((bone, i, all) => { if (!i) return; const p = new Vector3(0, SPINE[i - 1] + .035, -.045); set(bone, pelvis.clone().slerp(chest, i / 4), p, move(all[i - 1], p)); });
    let p = new Vector3(0, 1.44, -.045); set("neck", chest.clone().slerp(head, .5), p, move("chest", p));
    p = new Vector3(0, 1.535, -.02); set("head", head, p, move("neck", p));
    for (const s of ["L", "R"] as const) { arm(J, s, s === "R" && P.armR ? P.armR : P.arm); leg(J, s, s === "R" && P.legR ? P.legR : P.leg); }
    J.P = vec(P.at); J.top = move("head", new Vector3(0, 1.7, 0));
    J.move = (bone, point) => move(bone, vec(point)); J.turnOf = (bone) => q[at[bone]].clone();
    for (let i = 0; i < n; i++) {
      const a = q[i], b = shift[i];
      bones.set([a.x, a.y, a.z, a.w, .5 * (b.x * a.w + b.y * a.z - b.z * a.y), .5 * (-b.x * a.z + b.y * a.w + b.z * a.x), .5 * (b.x * a.y - b.y * a.x + b.z * a.w), -.5 * (b.x * a.x + b.y * a.y + b.z * a.z)], i * 8);
    }
    return J;
  }

  function arm(J: Joints, s: Side, A: Arm) {
    const R = rest[s], out = s === "L" ? 1 : -1, chest = q[at.chest], frame = A.in ? q[at[A.in]] : null;
    const dir = (v: V3) => { const d = new Vector3(v[0] * out, v[1], v[2]); return frame ? d.applyQuaternion(frame) : d; };
    const goal = A.grip ? (() => { const g = new Vector3(A.grip[0] * out, A.grip[1], A.grip[2]); return A.in ? move(A.in, g) : g; })() : null;
    const hinge0 = new Vector3(-1, 0, 0), upper0 = R.elbow.clone().sub(R.shoulder), fore0 = R.wrist.clone().sub(R.elbow), knuckle = new Vector3(-1, .12 * out, 0).normalize();
    let raise = 0, hand: Quaternion | null = null, turn = 0, shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3(), upperQ = new Quaternion(), foreQ = new Quaternion(), forward = new Vector3();
    const held = () => R.grip.clone().sub(R.wrist).applyQuaternion(hand!);
    // The shoulder blade follows the arm, the hand follows what it holds: settled in a few rounds.
    for (let round = 0; round < 10; round++) {
      const blade = chest.clone().multiply(new Quaternion().setFromEuler(new Euler(0, rad((A.retract ?? 0) * out), rad((raise + (A.shrug ?? 0)) * out))));
      set("scap" + s, blade, R.clavicle, move("chest", R.clavicle)); shoulder = move("scap" + s, R.shoulder);
      if (goal) {
        const solved = reach(shoulder, hand ? goal.clone().sub(held()) : goal.clone().sub(new Vector3(0, .09, 0)), dir(A.pole ?? [.35, -1, -.4]), LENGTHS.upper, LENGTHS.fore);
        elbow = solved.mid; wrist = solved.end;
      } else {
        elbow = shoulder.clone().addScaledVector(dir(A.up!).normalize(), LENGTHS.upper); wrist = elbow.clone().addScaledVector(dir(A.fore!).normalize(), LENGTHS.fore);
      }
      const du = elbow.clone().sub(shoulder), df = wrist.clone().sub(elbow);
      const hinge = du.clone().cross(df);
      if (hinge.lengthSq() < 1e-7) hinge.copy(du).cross(dir(A.pole ?? [0, 0, -1]).negate()); // a straight arm: the elbow keeps its side
      hinge.normalize();
      upperQ = toward(upper0, hinge0, du, hinge); foreQ = toward(fore0, hinge0, df, hinge); forward = df.normalize();
      if (A.palm) {
        const palm = dir(A.palm).normalize(); let thumb = dir(A.thumb ?? A.axis ?? [1, 0, 0]); thumb.addScaledVector(palm, -thumb.dot(palm)).normalize();
        let fingers = thumb.clone().cross(palm).multiplyScalar(out);
        if (!A.thumb && fingers.dot(forward) < 0) { thumb = thumb.negate(); fingers = fingers.negate(); }
        // resting hand: thumb outward, palm forward, fingers down
        const target = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(thumb.clone().multiplyScalar(out), fingers.clone().negate(), palm));
        const change = target.multiply(foreQ.clone().invert());
        turn = 2 * Math.atan2(change.x * forward.x + change.y * forward.y + change.z * forward.z, change.w);
        while (turn * out < -rad(70)) turn += out * Math.PI * 2;
        while (turn * out > rad(290)) turn -= out * Math.PI * 2;
        const swing = change.multiply(new Quaternion().setFromAxisAngle(forward, -turn)), angle = 2 * Math.acos(Math.min(1, Math.abs(swing.w))), most = rad(A.swing ?? 50);
        J.wrist = round === 9 ? Math.max(J.wrist, (angle * 180) / Math.PI) : J.wrist;
        hand = new Quaternion().slerp(swing, angle > most ? most / angle : 1).multiply(new Quaternion().setFromAxisAngle(forward, turn)).multiply(foreQ);
      } else {
        turn = rad(A.turn ?? 0) * out;
        hand = new Quaternion().setFromAxisAngle(forward, turn).multiply(foreQ).multiply(about(knuckle, A.wrist ?? 0));
      }
      const raised = (du.normalize().angleTo(new Vector3(0, -1, 0).applyQuaternion(chest)) * 180) / Math.PI;
      raise += (Math.max(0, raised - 35) * (A.lift ?? .3) - raise) * .7;
    }
    set("uarm" + s, upperQ, R.shoulder, shoulder);
    for (let k = 0; k < 4; k++) set(`f${k}${s}`, new Quaternion().setFromAxisAngle(forward, (turn * k) / 3).multiply(foreQ), R.elbow, elbow);
    set("hand" + s, hand!, R.wrist, wrist);
    const close = A.close ?? 1;
    for (let i = 0; i < 5; i++) {
      let parent = "hand" + s;
      R.knuckles[i].forEach((joint, k) => {
        const next = R.knuckles[i][k + 1] ?? R.tips[i], along = next.clone().sub(joint).normalize();
        const axis = i ? knuckle : along.cross(new Vector3(-.75 * out, -.1, .75)).normalize();
        // resting fingers are slightly bent: a flat hand opens them
        const angle = i ? -14 + ([62, 82, 48][k] + (i - 2) * 3 + 14) * close : -6 + ([46, 52][k] + 6) * close;
        const bone = `g${i}${k}${s}`; set(bone, q[at[parent]].clone().multiply(about(axis, angle)), joint, move(parent, joint)); parent = bone;
      });
    }
    J[`s${s}`] = shoulder; J[`e${s}`] = elbow; J[`w${s}`] = wrist; J[`g${s}`] = move("hand" + s, R.grip); J.hand[s] = hand!; J.turn[s] = (turn * out * 180) / Math.PI;
    if (goal) J.miss = Math.max(J.miss, J[`g${s}`].distanceTo(goal));
  }

  function leg(J: Joints, s: Side, L: Leg) {
    const R = rest[s], out = s === "L" ? 1 : -1, dir = (v: V3) => new Vector3(v[0] * out, v[1], v[2]), hip = move("pelvis", R.hip);
    const yaw = rad(L.yaw ?? 0) * out; let foot = new Quaternion().setFromEuler(new Euler(rad(L.heel ?? 0), yaw, 0, "YXZ")), knee: Vector3, ankle: Vector3;
    if (L.thigh && L.shin) { knee = hip.clone().addScaledVector(dir(L.thigh).normalize(), LENGTHS.thigh); ankle = knee.clone().addScaledVector(dir(L.shin).normalize(), LENGTHS.shin); }
    else {
      const goal = L.ball ? dir(L.ball).sub(R.ball.clone().sub(R.ankle).applyQuaternion(foot)) : dir(L.ankle!), solved = reach(hip, goal, dir(L.pole ?? [.1, 0, 1]), LENGTHS.thigh, LENGTHS.shin);
      knee = solved.mid; ankle = solved.end; J.miss = Math.max(J.miss, ankle.distanceTo(goal));
    }
    const dt = knee.clone().sub(hip), ds = ankle.clone().sub(knee), hinge = dt.clone().cross(ds);
    if (hinge.lengthSq() < 1e-5) hinge.set(1, 0, 0).applyQuaternion(q[at.pelvis]); // a straight leg
    hinge.normalize();
    if (hinge.x < 0 && Math.abs(hinge.x) > .3) hinge.negate(); // the knee only bends one way
    const shin = toward(R.ankle.clone().sub(R.knee), X, ds, hinge);
    set("thigh" + s, toward(R.knee.clone().sub(R.hip), X, dt, hinge), R.hip, hip); set("shin" + s, shin, R.knee, knee);
    if (L.flex !== undefined) foot = shin.clone().multiply(about(X, L.flex));
    set("foot" + s, foot, R.ankle, ankle);
    const ball = move("foot" + s, R.ball);
    set("toe" + s, L.flat ? new Quaternion().setFromAxisAngle(Y, yaw) : foot, R.ball, ball);
    J[`h${s}`] = hip; J[`k${s}`] = knee; J[`a${s}`] = ankle; J[`b${s}`] = ball;
  }
  return { solve, bones, count: n };
}
export type Rig = ReturnType<typeof createRig>;
