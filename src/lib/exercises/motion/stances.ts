/** What the movements of the 3D demonstrations share: starting positions, families of movements, and the bigger machines. */
import { Vector3 } from "three";
import { spot, type Discs, type Gym, type Spot } from "./gym";
import { blend, LENGTHS, type Arm, type Joints, type Leg, type Pose, type V3 } from "./rig";
import { REST } from "./skeleton";

export type ViewName = "trois" | "face" | "profil" | "dos" | "dessus";
export type Move = {
  /** The pose at p: 0 = start of the repetition, 1 = its far end. */
  pose: (p: number) => Pose;
  gear: (gym: Gym) => void;
  /** What draws the path of the load. */
  path?: Spot;
  /** Where the eye stands, when the usual place would hide the work. */
  views?: Partial<Record<ViewName, V3>>;
};
export type Change = Omit<Partial<Pose>, "arm" | "leg"> & { arm?: Arm; leg?: Leg };

export const rad = (d: number) => (d * Math.PI) / 180, sin = (d: number) => Math.sin(rad(d)), cos = (d: number) => Math.cos(rad(d));
/** A direction in the side plane: 0 down, 90 forward, 180 up; `out` spreads it outward. */
export const swing = (degrees: number, out = 0): V3 => [out, -cos(degrees), sin(degrees)];
export const smooth = (t: number) => t * t * (3 - 2 * t), clamp = (t: number) => Math.min(1, Math.max(0, t));
export const Z = new Vector3(0, 0, 1);

/** Between two poses; what the second does not say stays as in the first. */
export function move(a: Pose, b: Change, gear: Move["gear"], more: Omit<Partial<Move>, "gear"> = {}): Move {
  const end: Pose = { ...a, ...b, arm: { ...a.arm, ...b.arm }, leg: { ...a.leg, ...b.leg } };
  if (a.armR) end.armR = { ...a.armR, ...b.armR };
  if (a.legR) end.legR = { ...a.legR, ...b.legR };
  return { pose: (p) => blend(a, end, p), gear, ...more };
}

/** The arms hang straight: halfway the bar is a little higher than on the straight line. */
export const hung = (m: Move, rise: number): Move => bow(m, [0, 0], [rise, 0]);
/** Hips and hands go round in an arc: how far (up, forward) they are from the straight line halfway. */
export function bow(m: Move, hips: [number, number], hands: [number, number]): Move {
  const off = ([x, y, z]: V3, [up, forward]: [number, number], k: number): V3 => [x, y + k * up, z + k * forward];
  return { ...m, pose: (p) => { const pose = m.pose(p), k = 4 * p * (1 - p); return { ...pose, at: off(pose.at, hips, k), arm: { ...pose.arm, grip: off(pose.arm.grip!, hands, k) } }; } };
}

// ---------- starting positions ----------
export const FEET: Leg = { ankle: [.11, .063, -.02], yaw: 8, pole: [.14, 0, 1] };
export const standing = (arm: Arm, more: Change = {}): Pose => ({ at: [0, .861, -.02], pelvis: 1, chest: 1, head: 2, leg: FEET, ...more, arm });
/** Bent forward from the hips, knees soft. */
export const bent = (lean: number, arm: Arm, at: V3 = [0, .81, -.16]): Pose => ({ at, pelvis: lean * .94, chest: lean, head: lean * .72, leg: { ankle: [.12, .063, -.02], yaw: 8, pole: [.14, 0, 1] }, arm });
export const seated = (arm: Arm, more: Change = {}): Pose => ({ at: [0, .56, 0], pelvis: 0, chest: 0, head: 2, leg: { ankle: [.16, .063, .37], yaw: 14, pole: [.12, 1, 1] }, ...more, arm });
/** On the back on a bench, head toward −z. */
export const lying = (arm: Arm, more: Change = {}): Pose => ({ at: [0, .545, .2], pelvis: -80, chest: -97, head: -88, leg: { ankle: [.25, .063, .56], yaw: 16, pole: [.25, 1, .35] }, ...more, arm });
export const BENCH = .43;
/** Hands along the body, a dumbbell in each. */
export const CARRY: Arm = { up: [.12, -1, .01], fore: [.05, -1, .13], palm: [-1, 0, 0], axis: [0, 0, 1], lift: 0 };

// ---------- presses ----------
export const shoulderAt = (at: V3, lean: number): V3 => [0, at[1] + .514 * cos(lean), at[2] + .514 * sin(lean)];
/** Where a point of the resting trunk (height, front) is once the body is in place. */
export const trunkPoint = (at: V3, lean: number, y: number, z: number): V3 => {
  const u = y - REST.hip[1], f = z - REST.hip[2];
  return [0, at[1] + u * cos(lean) - f * sin(lean), at[2] + u * sin(lean) + f * cos(lean)];
};
/** The bar comes down to a point of the chest and goes back over the shoulders. */
export function barPress(base: Pose, grip: number, gear: Move["gear"], { low = 1.235, pole = [.62, -.55, .42] as V3, reach = .572, forward = .012 } = {}): Move {
  const top = shoulderAt(base.at, base.chest), bottom = trunkPoint(base.at, base.chest, low, .14);
  const arm: Arm = { pole, palm: [0, .25, 1], axis: [1, 0, 0], retract: -10, lift: .12 };
  return {
    pose: (p) => ({ ...base, arm: { ...arm, grip: [grip, top[1] + reach + (bottom[1] - top[1] - reach) * p, top[2] + forward + (bottom[2] - top[2] - forward) * (1 - (1 - p) ** 1.5)] } }),
    gear, path: "mid", views: { trois: [.72, .72, .72], profil: [1, .16, .02], dos: [-.5, .45, -1], face: [0, .95, .8] },
  };
}
export const LYING_VIEWS: Move["views"] = { trois: [.78, .62, .72], face: [0, .95, .8], profil: [1, .16, .02], dos: [-.5, .5, -1] };
export const INCLINE = { at: [0, .52, .1] as V3, pelvis: -42, chest: -52, head: -44 };
export const inclined = (arm: Arm) => lying(arm, { ...INCLINE, leg: { ankle: [.2, .063, .52], yaw: 16, pole: [.2, 1, .5] } });
export const DECLINE = { at: [0, .56, .12] as V3, pelvis: -98, chest: -112, head: -104, leg: { ankle: [.12, .4, .62], yaw: 6, heel: -10, pole: [.1, 1, .25] } as Leg };

// ---------- curls: the forearm turns around a still elbow ----------
export const curl = (turn: number, gear: Move["gear"], up = .09): Move => move(
  standing({ up: [up, -1, -.08], fore: swing(14, .03), turn, wrist: 0, lift: 0, retract: -4 }),
  { chest: -2, arm: { up: [up, -1, .1], fore: swing(138, .02), wrist: 10 } }, gear, { path: "gL" });
export const CURL_DISCS: Discs = [["rubber", .15, .035]];

// ---------- squats: shins lean, the hips sit back, the trunk leans to keep the bar over the feet ----------
export function squat(arm: Arm, bar: V3, gear: Move["gear"], { depth = .405, shin = 33, stance = .175, yaw = 20 } = {}, more: Partial<Move> = {}): Move {
  const heels = -.03, ground = .063, legs = LENGTHS.shin + LENGTHS.thigh, tall = ground + (stance > .2 ? Math.sqrt(legs ** 2 - (stance - REST.hip[0]) ** 2) : legs) - .012;
  const pose = (p: number): Pose => {
    const a = 3 + (shin - 3) * p, knee: V3 = [stance + sin(a) * LENGTHS.shin * sin(yaw), ground + cos(a) * LENGTHS.shin, heels + sin(a) * LENGTHS.shin * cos(yaw)];
    const y = tall + (depth - tall) * p, dx = knee[0] - REST.hip[0], dy = y - knee[1], back = knee[2] - Math.sqrt(Math.max(0, LENGTHS.thigh ** 2 - dx * dx - dy * dy));
    const at: V3 = [0, y, .05 + (back - .05) * smooth(Math.min(1, p * 2.6))];
    let lo = -5, hi = 75;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (trunkPoint(at, m, bar[1], bar[2])[2] < .02) lo = m; else hi = m; }
    return { at, pelvis: lo * .93, chest: lo, head: lo * .42, leg: { ankle: [stance, ground, heels], yaw, pole: [sin(yaw) * 1.5, 0, 1] }, arm };
  };
  return { pose, gear, path: ["chest", bar], ...more, views: { dos: [0, .16, -1], ...more.views } };
}
export const BACK_BAR: V3 = [0, 1.425, -.137], FRONT_BAR: V3 = [0, 1.425, .115];
export const ON_BACK: Arm = { in: "chest", grip: [.36, BACK_BAR[1], BACK_BAR[2]], pole: [.35, -1, -.5], palm: [0, .1, 1], axis: [1, 0, 0], retract: -16 };
export const SQUAT_DISCS: Discs = [["red", .225, .034], ["blue", .225, .03]];

// ---------- hanging and dipping ----------
export const BAR = 2.28;
export function pullupRig(g: Gym) {
  g.put(g.barrel(.016, 1.5), "knurl", [0, BAR, 0]); g.box([0, BAR + .12, 0], [1.6, .06, .07]);
  g.pair((s) => { g.box([s * .76, 1.19, 0], [.07, 2.38, .07], g.post(s)); g.box([s * .76, .03, 0], [.09, .06, .9]); g.beam([s * .76, .06, -.38], [s * .76, .75, -.02], .05, g.post(s)); g.put(g.barrel(.024, .03), "steel", [s * .715, BAR, 0]); });
}
export const hanging = (arm: Arm, more: Change = {}): Pose => ({ at: [0, 1.135, -.03], pelvis: -2, chest: -2, head: -6, leg: { thigh: [.02, -1, .1], shin: [0, -.42, -.9], flex: 24 }, ...more, arm: { shrug: 9, ...arm } });
export const OVERHAND: Arm = { grip: [.35, BAR, 0], palm: [0, 0, 1], axis: [1, 0, 0], pole: [.7, -.5, .2] };
export const RAIL = 1.16;
export function dipRig(g: Gym) {
  g.pair((s) => {
    g.tube([s * .28, RAIL, -.34], [s * .28, RAIL, .42], .02); g.grip([s * .28, RAIL, .02], .16); g.box([s * .28, .03, .04], [.07, .06, 1.1]);
    for (const z of [-.34, .42]) g.box([s * .28, RAIL / 2, z], [.06, RAIL + .02, .06], g.post(s));
  });
}
export const dip = (lean: number, low: V3): Move => move(
  { at: [0, 1.245, 0], pelvis: 3, chest: 4, head: 4, leg: { thigh: [.03, -1, .12], shin: [0, -.45, -.9], flex: 24 }, arm: { grip: [.28, RAIL, .02], palm: [0, -1, 0], thumb: [0, 0, 1], swing: 88, pole: [.16, .12, -1], lift: 0, shrug: -3 } },
  { at: low, pelvis: lean * .8, chest: lean, head: lean * .5 }, dipRig, { path: ["chest", [0, 1.3, .1]] });

// ---------- cables ----------
/** Elbows still against the body, forearms pushed down. */
export const pushdown = (turn: number, spread: number, gear: Move["gear"]): Move => move(
  standing({ up: [.04, -1, .1], fore: swing(108, -.05), turn, lift: 0 }, { at: [0, .85, -.12], pelvis: 10, chest: 12, head: 12 }),
  { arm: { up: [.04, -1, .06], fore: swing(6, spread) } }, gear, { path: "mid", views: { trois: [.9, .22, .1], face: [.5, .15, .85] } });
/** The rope hangs from a hook that stays `d` metres from the hands, toward the pulley. */
export function ropeTo(g: Gym, tower: ReturnType<Gym["tower"]>, d: number) {
  const hook = (J: Joints) => { const m = spot(J, "mid"); return m.add(tower.from.clone().sub(m).normalize().multiplyScalar(d)); };
  g.cable(tower, hook); g.rope(hook);
}

// ---------- machines for the legs ----------
export const SEAT = { at: [0, .6, 0] as V3, pelvis: -10, chest: -14, head: -4 };
export const SIDE_HANDLES: Arm = { grip: [.27, .55, .05], pole: [.4, .2, -1], palm: [-1, 0, 0], axis: [0, 0, 1] };
export function machineSeat(g: Gym) {
  g.seat(SEAT.at, { depth: .46, ahead: .15, width: .4 }); g.backPad(SEAT.at, SEAT.chest, { length: .66, width: .36, up: .34 });
  g.box([0, .03, .1], [.5, .06, .9]); g.box([0, .28, -.2], [.08, .5, .08]);
  g.pair((s) => { g.box([s * .27, .5, .05], [.04, .1, .05]); g.grip([s * .27, .55, .05], .16); g.beam([s * .27, .46, .05], [s * .12, .46, .05], .035); });
}
export const PRESS = { at: [0, .43, 0] as V3, pelvis: -48, chest: -46, head: -22, arm: { ...SIDE_HANDLES, grip: [.28, .42, .06] as V3 } };
/** Feet on the plate of the 45° press, `out` metres from the hips. */
export const pressLeg = (out: number): Leg => ({ ankle: [.16, .47 + out * .7071, out * .7071 - .02], yaw: 8, heel: -135, pole: [.3, .7, -.7] });
export function legPress(g: Gym) {
  g.seat(PRESS.at, { depth: .34, ahead: .02, width: .42, under: .12, leg: false }); g.backPad(PRESS.at, PRESS.chest, { length: .78, width: .4, up: .38 });
  g.box([0, .03, .25], [.9, .06, 1.9]); g.box([0, .18, -.1], [.34, .28, .4]);
  g.pair((s) => {
    g.tube([s * .4, .24, .02], [s * .4, 1.36, 1.14], .024); g.beam([s * .4, .06, 1.1], [s * .4, 1.34, 1.13]); g.beam([s * .4, .06, -.02], [s * .4, .24, .02]);
    g.grip([s * .28, .42, .06]); g.beam([s * .28, .36, .06], [s * .15, .3, .02], .035);
  });
  const sled = g.assembly(); sled.rotation.x = rad(-45); g.box([0, 0, 0], [.62, .5, .03], "frame", 0, undefined, sled);
  g.pair((s) => { g.put(g.disc(.2, .05), g.post(s, "red"), [s * .43, -.05, .1], sled); g.put(g.barrel(.02, .2), g.post(s, "steel"), [s * .4, -.05, .1], sled); });
  g.keep((J) => [-1, 1].flatMap((s) => [-1, 1].map((k) => J.move("toeL", [.1, 0, .09]).setX(s * .45).add(new Vector3(0, .05 + k * .17, .05 + k * .1)))));
  g.each((J) => { const sole = J.move("toeL", [.1, 0, .09]); sled.position.set(0, sole.y + .012, sole.z + .012); });
}
/** A padded bench with a steel frame, `top` metres high. */
export function flatPad(g: Gym, x: number, top: number, z: number, length: number, width = .3) {
  g.box([x, top - .0375, z], [width, .075, length], "pad", 0, .022); g.box([x, top - .062, z], [width + .003, .006, length + .003], "seam", 0, .002); g.box([x, top - .1, z], [.07, .05, length * .88]);
}

// ---------- machines used by several exercises ----------
export function declineBench(g: Gym, rack = true) {
  g.backPad(DECLINE.at, -105, { length: 1, up: .18 }); g.box([0, .2, .16], [.07, .4, .07]); g.box([0, .13, -.38], [.07, .26, .07]); g.box([0, .03, -.1], [.09, .06, 1.2]); g.box([0, .03, .3], [.5, .06, .07]);
  if (rack) { g.uprights(-.62, .5, .86); g.box([0, .03, -.62], [1.04, .06, .07]); } g.beam([0, .06, .3], [0, .62, .62]);
  g.pair((s) => { g.put(g.barrel(.05, .2), "pad", [s * .13, .53, .57]); g.put(g.barrel(.05, .2), "pad", [s * .13, .3, .6]); });
}
/** The seat, the thigh rolls and the column of the lat pulldown; `d`: how far above the hands the cable is tied. */
export function latTower(g: Gym, d = .035) {
  g.seat([0, .56, 0], { ahead: .04 }); g.box([0, .03, .25], [.09, .06, 1.1]); g.box([0, .45, .52], [.07, .84, .07]); g.beam([0, .84, .52], [0, .68, .38], .04);
  g.pair((s) => { g.put(g.barrel(.055, .16), "pad", [s * .12, .68, .36]); }); g.put(g.barrel(.016, .4), "steel", [0, .68, .36]);
  const { lift } = g.tower({ z: .74, pulley: 2.18, height: 2.3 }); g.box([0, 2.2, .42], [.05, .07, .6]); g.put(g.barrel(.045, .018), "steel", [0, 2.17, .12]);
  g.cable({ from: new Vector3(0, 2.15, .12), lift }, (J) => spot(J, "mid").add(new Vector3(0, d, 0)));
}
export function rowBench(g: Gym) {
  flatPad(g, 0, .335, -.05, .9, .34); for (const z of [-.35, .3]) g.box([0, .14, z], [.07, .26, .07]); g.box([0, .03, .3], [.1, .06, 1.5]); g.box([0, .34, .77], [.52, .34, .03], "rubber", 18);
}
/** Two grips side by side tied to one hook, `off` from the middle of the hands. */
export function veeHandle(g: Gym, tower: ReturnType<Gym["tower"]> | null, off: V3) {
  const hook = (J: Joints) => spot(J, "mid").add(new Vector3(...off)); if (tower) g.cable(tower, hook); g.handles();
  const across = Math.abs(off[1]) > Math.abs(off[2]) ? new Vector3(0, 0, .05) : new Vector3(0, .05, 0);
  for (const s of ["L", "R"] as const) for (const k of [-1, 1]) { const side = g.link(.008, "steel"); g.each((J) => g.span(side, J[`g${s}`].clone().addScaledVector(across, k), hook(J).addScaledVector(across, k * .2))); }
}
export function preacher(g: Gym) {
  g.seat([0, .56, 0], { ahead: .02 }); g.box([0, .85, .34], [.56, .42, .07], "pad", -44, .025); g.box([0, .42, .42], [.07, .72, .07]); g.box([0, .03, .2], [.09, .06, .95]); for (const z of [.62, -.2]) g.box([0, .03, z], [.5, .06, .07]);
}
/** A flat bench across, .4375 high. */
export function benchAcross(g: Gym, z: number) {
  g.box([0, .4, z], [.95, .075, .32], "pad", 0, .022);
  g.box([0, .375, z], [.953, .006, .323], "seam", 0, .002); g.box([0, .34, z], [.85, .05, .07]);
  g.pair((s) => { g.box([s * .36, .17, z], [.07, .32, .07]); g.box([s * .36, .025, z], [.07, .05, .46]); });
}
/** Abduction and adduction: a pad on each knee, outside or `inside`, and a rest under each foot, on the same arm. */
export function hipMachine(g: Gym, inside = false) {
  machineSeat(g);
  g.pair((s) => {
    const pad = g.box([0, 0, 0], [.06, .13, .2], "pad", 0, .025), rest = g.box([0, 0, 0], [.1, .025, .16], "rubber"), lever = g.link(.02), down = g.link(.016), side = s > 0 ? "L" : "R";
    g.each((J) => {
      const knee = J[`k${side}`], ankle = J[`a${side}`], d = knee.clone().sub(J[`h${side}`]).setY(0).normalize(), out = new Vector3(d.z * s, 0, -d.x * s);
      pad.position.copy(knee).addScaledVector(d, -.05).addScaledVector(out, inside ? -.09 : .09); pad.quaternion.setFromUnitVectors(Z, d);
      const corner = pad.position.clone().addScaledVector(out, inside ? 0 : .04).setY(.5); rest.position.set(ankle.x, ankle.y - .085, ankle.z + .04);
      g.span(lever, new Vector3(s * .1, .42, .06), corner); g.span(down, corner, new Vector3(ankle.x + out.x * .06, ankle.y - .085, ankle.z));
    });
  });
}
/** The guided bar: two rails, and a carriage on each side at the height of the bar. */
export function smith(g: Gym, z: number, at: Spot = "mid") {
  g.box([0, 2.13, z], [1.3, .06, .07]);
  g.pair((s) => {
    g.put(g.barrel(.016, 2.06).rotateZ(Math.PI / 2), g.post(s, "steel"), [s * .59, 1.08, z]); g.box([s * .59, 1.06, z - .16], [.07, 2.12, .07], g.post(s)); g.box([s * .59, .03, z - .05], [.09, .06, 1]); g.box([s * .59, 2.1, z - .08], [.07, .06, .2], g.post(s));
    const slide = g.box([0, 0, 0], [.05, .13, .08], g.post(s)); g.each((J) => slide.position.set(s * .59, spot(J, at).y, z));
  });
}
/** A padded board in front of a trunk that leans on it, with its frame. */
export function chestPad(g: Gym, at: V3, lean: number) {
  const u = new Vector3(0, cos(lean), sin(lean)), front = new Vector3(0, -sin(lean), cos(lean)), c = new Vector3(...at).addScaledVector(u, .2).addScaledVector(front, .165), under = c.clone().addScaledVector(front, .05);
  g.box([0, c.y, c.z], [.27, .62, .07], "pad", lean, .022); const seam = c.clone().addScaledVector(front, .024); g.box([0, seam.y, seam.z], [.273, .623, .006], "seam", lean, .002); g.box([0, under.y, under.z], [.07, .56, .045], "frame", lean);
  g.beam([0, .06, under.z + .1], [0, under.y, under.z], .06); g.beam([0, .06, at[2] - .2], [0, under.y - .22, under.z - .24], .05); g.box([0, .03, (under.z + at[2]) / 2], [.07, .06, .62]); for (const z of [under.z + .12, at[2] - .2]) g.box([0, .03, z], [.5, .06, .07]);
}
export const PRONE = { at: [0, .74, -.12] as V3, pelvis: 46, chest: 48, head: 40, leg: { ball: [.14, .02, -.5], heel: 34, flat: true, yaw: 4, pole: [.1, -.2, 1] } as Leg };
/** Face down on the inclined bench. */
export const prone = (arm: Arm): Pose => ({ ...PRONE, arm });
/** A bar fixed at one end to the floor, held near the other; the discs are `load` metres past the hands. */
export function landmine(g: Gym, foot: V3, hold: Spot, load: number, discs: Discs = [["red", .2, .034]]) {
  const bar = g.link(.014, "steel"), sleeve = g.link(.025, "steel"), base = new Vector3(...foot), plates = g.assembly(); let x = 0;
  for (const [name, r, w] of discs) { g.put(g.disc(r, w), name, [x, 0, 0], plates); x += w + .002; }
  g.box([foot[0], .025, foot[2]], [.3, .05, .3]); g.put(g.barrel(.035, .08), "steel", foot);
  g.each((J) => { const h = spot(J, hold), d = h.clone().sub(base).normalize(), end = h.clone().addScaledVector(d, load); g.span(bar, base, end); g.span(sleeve, end.clone().addScaledVector(d, -.04), end.clone().addScaledVector(d, .2)); plates.position.copy(end).addScaledVector(d, .02); plates.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), d); });
}
/** Handles pushed at the end of two levers turning around `pivot`. */
export function levers(g: Gym, pivot: V3, off = .04) {
  g.pair((s) => { const lever = g.link(.022), from = new Vector3(s * pivot[0], pivot[1], pivot[2]); g.put(g.barrel(.04, .06), "steel", [from.x, from.y, from.z]); g.each((J) => { const h = s > 0 ? J.gL : J.gR; g.span(lever, from, new Vector3(h.x + s * off, h.y, h.z)); }); });
  g.handles();
}
/** On hands and knees. */
export const FLOOR_HAND: Arm = { grip: [.19, .035, .4], palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [.4, .1, -1], close: 0, lift: .1 };
export const KNEEL: Leg = { thigh: [.05, -1, 0], shin: [0, -.02, -1], flex: 62 };
export const quadruped = (more: Change = {}): Pose => ({ at: [0, .455, -.1], pelvis: 74, chest: 74, head: 66, leg: KNEEL, legR: KNEEL, armR: FLOOR_HAND, ...more, arm: { ...FLOOR_HAND, ...more.arm } });
/** Flat on the back on the floor. */
export const ON_FLOOR = { at: [0, .115, .05] as V3, pelvis: -88, chest: -93, head: -84 };
export const FLOOR_LEGS: Leg = { ankle: [.12, .063, .47], yaw: 6, pole: [.1, 1, .2] };
/** Hands flat beside the hips, for exercises on the back. */
export const BESIDE: Arm = { grip: [.27, .035, .08], palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [1, .1, .1], close: 0, lift: 0 };
/** An arm that does nothing. */
export const IDLE: Arm = { up: [.12, -1, -.02], fore: [.05, -1, .16], palm: [-1, 0, 0], axis: [0, 0, 1], close: .35, lift: 0 };
/** Arms crossed on the chest. */
export const CROSSED = { arm: { in: "chest", grip: [-.04, 1.3, .17], pole: [.8, -1, .2], palm: [-.1, 0, -1], axis: [0, 1, 0], close: .25, swing: 60 } as Arm, armR: { in: "chest", grip: [-.04, 1.255, .195], pole: [.8, -1, .2], palm: [-.1, 0, -1], axis: [0, 1, 0], close: .25, swing: 60 } as Arm };
/** A dumbbell held upright against the chest. */
export const GOBLET: Arm = { in: "chest", grip: [.055, 1.27, .21], pole: [.45, -1, .1], palm: [-1, 0, 0], axis: [0, 1, 0], lift: 0 };
export const goblet = (g: Gym) => { g.singleDumbbell((J) => new Vector3(0, -1, 0).applyQuaternion(J.turnOf("chest")), 1.35, .04); };
export const FRONT_FOOT: Leg = { ankle: [.12, .063, .12], yaw: 8, pole: [.14, 0, 1] }, BACK_FOOT: Leg = { ankle: [.12, .063, -.22], yaw: 14, pole: [.14, 0, 1] };
