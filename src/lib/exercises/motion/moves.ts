/**
 * The movements of the 3D demonstrations: for each strength exercise, the two ends of a repetition
 * (or the way between them when a straight blend would be wrong) and the equipment around.
 * See rig.ts for how a pose is written, gym.ts for the equipment, catalog.ts for muscles and rhythm.
 */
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
type Change = Omit<Partial<Pose>, "arm" | "leg"> & { arm?: Arm; leg?: Leg };

const rad = (d: number) => (d * Math.PI) / 180, sin = (d: number) => Math.sin(rad(d)), cos = (d: number) => Math.cos(rad(d));
/** A direction in the side plane: 0 down, 90 forward, 180 up; `out` spreads it outward. */
const swing = (degrees: number, out = 0): V3 => [out, -cos(degrees), sin(degrees)];
const smooth = (t: number) => t * t * (3 - 2 * t), clamp = (t: number) => Math.min(1, Math.max(0, t));
const Z = new Vector3(0, 0, 1);

/** Between two poses; what the second does not say stays as in the first. */
function move(a: Pose, b: Change, gear: Move["gear"], more: Omit<Partial<Move>, "gear"> = {}): Move {
  const end: Pose = { ...a, ...b, arm: { ...a.arm, ...b.arm }, leg: { ...a.leg, ...b.leg } };
  if (a.armR) end.armR = { ...a.armR, ...b.armR };
  if (a.legR) end.legR = { ...a.legR, ...b.legR };
  return { pose: (p) => blend(a, end, p), gear, ...more };
}

/** The arms hang straight: halfway the bar is a little higher than on the straight line. */
const hung = (m: Move, rise: number): Move => bow(m, [0, 0], [rise, 0]);
/** Hips and hands go round in an arc: how far (up, forward) they are from the straight line halfway. */
function bow(m: Move, hips: [number, number], hands: [number, number]): Move {
  const off = ([x, y, z]: V3, [up, forward]: [number, number], k: number): V3 => [x, y + k * up, z + k * forward];
  return { ...m, pose: (p) => { const pose = m.pose(p), k = 4 * p * (1 - p); return { ...pose, at: off(pose.at, hips, k), arm: { ...pose.arm, grip: off(pose.arm.grip!, hands, k) } }; } };
}

// ---------- starting positions ----------
const FEET: Leg = { ankle: [.11, .063, -.02], yaw: 8, pole: [.14, 0, 1] };
const standing = (arm: Arm, more: Change = {}): Pose => ({ at: [0, .861, -.02], pelvis: 1, chest: 1, head: 2, leg: FEET, ...more, arm });
/** Bent forward from the hips, knees soft. */
const bent = (lean: number, arm: Arm, at: V3 = [0, .81, -.16]): Pose => ({ at, pelvis: lean * .94, chest: lean, head: lean * .72, leg: { ankle: [.12, .063, -.02], yaw: 8, pole: [.14, 0, 1] }, arm });
const seated = (arm: Arm, more: Change = {}): Pose => ({ at: [0, .56, 0], pelvis: 0, chest: 0, head: 2, leg: { ankle: [.16, .063, .37], yaw: 14, pole: [.12, 1, 1] }, ...more, arm });
/** On the back on a bench, head toward −z. */
const lying = (arm: Arm, more: Change = {}): Pose => ({ at: [0, .545, .2], pelvis: -80, chest: -97, head: -88, leg: { ankle: [.25, .063, .56], yaw: 16, pole: [.25, 1, .35] }, ...more, arm });
const BENCH = .43;
/** Hands along the body, a dumbbell in each. */
const CARRY: Arm = { up: [.12, -1, .01], fore: [.05, -1, .13], palm: [-1, 0, 0], axis: [0, 0, 1], lift: 0 };

// ---------- presses ----------
const shoulderAt = (at: V3, lean: number): V3 => [0, at[1] + .514 * cos(lean), at[2] + .514 * sin(lean)];
/** Where a point of the resting trunk (height, front) is once the body is in place. */
const trunkPoint = (at: V3, lean: number, y: number, z: number): V3 => {
  const u = y - REST.hip[1], f = z - REST.hip[2];
  return [0, at[1] + u * cos(lean) - f * sin(lean), at[2] + u * sin(lean) + f * cos(lean)];
};
/** The bar comes down to a point of the chest and goes back over the shoulders. */
function barPress(base: Pose, grip: number, gear: Move["gear"], { low = 1.235, pole = [.62, -.55, .42] as V3, reach = .572, forward = .012 } = {}): Move {
  const top = shoulderAt(base.at, base.chest), bottom = trunkPoint(base.at, base.chest, low, .14);
  const arm: Arm = { pole, palm: [0, .25, 1], axis: [1, 0, 0], retract: -10, lift: .12 };
  return {
    pose: (p) => ({ ...base, arm: { ...arm, grip: [grip, top[1] + reach + (bottom[1] - top[1] - reach) * p, top[2] + forward + (bottom[2] - top[2] - forward) * (1 - (1 - p) ** 1.5)] } }),
    gear, path: "mid", views: { trois: [.72, .72, .72], profil: [1, .16, .02], dos: [-.5, .45, -1], face: [0, .95, .8] },
  };
}
const LYING_VIEWS: Move["views"] = { trois: [.78, .62, .72], face: [0, .95, .8], profil: [1, .16, .02], dos: [-.5, .5, -1] };
const INCLINE = { at: [0, .52, .1] as V3, pelvis: -42, chest: -52, head: -44 };
const inclined = (arm: Arm) => lying(arm, { ...INCLINE, leg: { ankle: [.2, .063, .52], yaw: 16, pole: [.2, 1, .5] } });
const DECLINE = { at: [0, .56, .12] as V3, pelvis: -98, chest: -112, head: -104, leg: { ankle: [.12, .4, .62], yaw: 6, heel: -10, pole: [.1, 1, .25] } as Leg };

// ---------- curls: the forearm turns around a still elbow ----------
const curl = (turn: number, gear: Move["gear"], up = .09): Move => move(
  standing({ up: [up, -1, -.08], fore: swing(14, .03), turn, wrist: 0, lift: 0, retract: -4 }),
  { chest: -2, arm: { up: [up, -1, .1], fore: swing(138, .02), wrist: 10 } }, gear, { path: "gL" });
const CURL_DISCS: Discs = [["rubber", .15, .035]];

// ---------- squats: shins lean, the hips sit back, the trunk leans to keep the bar over the feet ----------
function squat(arm: Arm, bar: V3, gear: Move["gear"], { depth = .405, shin = 33 } = {}, more: Partial<Move> = {}): Move {
  const stance = .175, yaw = 20, heels = -.03, ground = .063, tall = ground + LENGTHS.shin + LENGTHS.thigh - .012;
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
const BACK_BAR: V3 = [0, 1.425, -.137], FRONT_BAR: V3 = [0, 1.425, .115];
const ON_BACK: Arm = { in: "chest", grip: [.36, BACK_BAR[1], BACK_BAR[2]], pole: [.35, -1, -.5], palm: [0, .1, 1], axis: [1, 0, 0], retract: -16 };
const SQUAT_DISCS: Discs = [["red", .225, .034], ["blue", .225, .03]];

// ---------- hanging and dipping ----------
const BAR = 2.28;
function pullupRig(g: Gym) {
  g.put(g.barrel(.016, 1.5), "knurl", [0, BAR, 0]); g.box([0, BAR + .12, 0], [1.6, .06, .07]);
  g.pair((s) => { g.box([s * .76, 1.19, 0], [.07, 2.38, .07], g.post(s)); g.box([s * .76, .03, 0], [.09, .06, .9]); g.beam([s * .76, .06, -.38], [s * .76, .75, -.02], .05, g.post(s)); g.put(g.barrel(.024, .03), "steel", [s * .715, BAR, 0]); });
}
const hanging = (arm: Arm, more: Change = {}): Pose => ({ at: [0, 1.135, -.03], pelvis: -2, chest: -2, head: -6, leg: { thigh: [.02, -1, .1], shin: [0, -.42, -.9], flex: 24 }, ...more, arm: { shrug: 9, ...arm } });
const OVERHAND: Arm = { grip: [.35, BAR, 0], palm: [0, 0, 1], axis: [1, 0, 0], pole: [.7, -.5, .2] };
const RAIL = 1.16;
function dipRig(g: Gym) {
  g.pair((s) => {
    g.tube([s * .28, RAIL, -.34], [s * .28, RAIL, .42], .02); g.grip([s * .28, RAIL, .02], .16); g.box([s * .28, .03, .04], [.07, .06, 1.1]);
    for (const z of [-.34, .42]) g.box([s * .28, RAIL / 2, z], [.06, RAIL + .02, .06], g.post(s));
  });
}
const dip = (lean: number, low: V3): Move => move(
  { at: [0, 1.245, 0], pelvis: 3, chest: 4, head: 4, leg: { thigh: [.03, -1, .12], shin: [0, -.45, -.9], flex: 24 }, arm: { grip: [.28, RAIL, .02], palm: [0, -1, 0], thumb: [0, 0, 1], swing: 88, pole: [.16, .12, -1], lift: 0, shrug: -3 } },
  { at: low, pelvis: lean * .8, chest: lean, head: lean * .5 }, dipRig, { path: ["chest", [0, 1.3, .1]] });

// ---------- cables ----------
/** Elbows still against the body, forearms pushed down. */
const pushdown = (turn: number, spread: number, gear: Move["gear"]): Move => move(
  standing({ up: [.04, -1, .1], fore: swing(108, -.05), turn, lift: 0 }, { at: [0, .85, -.12], pelvis: 10, chest: 12, head: 12 }),
  { arm: { up: [.04, -1, .06], fore: swing(6, spread) } }, gear, { path: "mid", views: { trois: [.9, .22, .1], face: [.5, .15, .85] } });
/** The rope hangs from a hook that stays `d` metres from the hands, toward the pulley. */
function ropeTo(g: Gym, tower: ReturnType<Gym["tower"]>, d: number) {
  const hook = (J: Joints) => { const m = spot(J, "mid"); return m.add(tower.from.clone().sub(m).normalize().multiplyScalar(d)); };
  g.cable(tower, hook); g.rope(hook);
}

// ---------- machines for the legs ----------
const SEAT = { at: [0, .6, 0] as V3, pelvis: -10, chest: -14, head: -4 };
const SIDE_HANDLES: Arm = { grip: [.27, .55, .05], pole: [.4, .2, -1], palm: [-1, 0, 0], axis: [0, 0, 1] };
function machineSeat(g: Gym) {
  g.seat(SEAT.at, { depth: .46, ahead: .15, width: .4 }); g.backPad(SEAT.at, SEAT.chest, { length: .66, width: .36, up: .34 });
  g.box([0, .03, .1], [.5, .06, .9]); g.box([0, .28, -.2], [.08, .5, .08]);
  g.pair((s) => { g.box([s * .27, .5, .05], [.04, .1, .05]); g.grip([s * .27, .55, .05], .16); g.beam([s * .27, .46, .05], [s * .12, .46, .05], .035); });
}
const PRESS = { at: [0, .43, 0] as V3, pelvis: -48, chest: -46, head: -22, arm: { ...SIDE_HANDLES, grip: [.28, .42, .06] as V3 } };
/** Feet on the plate of the 45° press, `out` metres from the hips. */
const pressLeg = (out: number): Leg => ({ ankle: [.16, .47 + out * .7071, out * .7071 - .02], yaw: 8, heel: -135, pole: [.3, .7, -.7] });
function legPress(g: Gym) {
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
function flatPad(g: Gym, x: number, top: number, z: number, length: number, width = .3) {
  g.box([x, top - .0375, z], [width, .075, length], "pad", 0, .022); g.box([x, top - .062, z], [width + .003, .006, length + .003], "seam", 0, .002); g.box([x, top - .1, z], [.07, .05, length * .88]);
}

export const MOVES: Record<string, Move> = {
  // ================= Chest =================
  "strength-developpe-couche-barre": barPress(lying({}), .38, (g) => { g.pressBench(BENCH); g.barbell(); }),
  "strength-developpe-couche-prise-serree": barPress(lying({}), .185, (g) => { g.pressBench(BENCH); g.barbell(); }, { low: 1.2, pole: [.3, -.5, .8], reach: .64 }),
  "strength-developpe-couche-halteres": move(
    lying({ grip: [.2, 1.125, -.3], pole: [.62, -.55, .42], palm: [-.25, .15, 1], axis: [1, 0, 0], retract: -8, lift: .12 }),
    { arm: { grip: [.36, .72, -.24], palm: [0, .15, 1] } },
    (g) => { g.pressBench(BENCH, false); g.dumbbells(); }, { path: "gL", views: LYING_VIEWS }),
  "strength-developpe-incline-barre": barPress(inclined({}), .36, (g) => { g.adjustableBench(INCLINE.at, INCLINE.chest); g.uprights(-.62, .5, 1.12); g.barbell(); }, { low: 1.315, pole: [.6, -.8, .2], reach: .575, forward: .03 }),
  "strength-developpe-incline-halteres": move(
    inclined({ grip: [.19, 1.415, -.26], pole: [.6, -.8, .2], palm: [-.25, .1, 1], axis: [1, 0, 0], retract: -8, lift: .12 }),
    { arm: { grip: [.35, 1.03, -.13], palm: [0, .1, 1] } },
    (g) => { g.adjustableBench(INCLINE.at, INCLINE.chest); g.dumbbells(); }, { path: "gL", views: { trois: [.8, .4, .75], face: [0, .5, 1] } }),
  "strength-developpe-decline": barPress(lying({}, DECLINE), .38, (g) => {
    g.backPad(DECLINE.at, -105, { length: 1, up: .18 }); g.box([0, .2, .16], [.07, .4, .07]); g.box([0, .13, -.38], [.07, .26, .07]); g.box([0, .03, -.1], [.09, .06, 1.2]); g.box([0, .03, .3], [.5, .06, .07]);
    g.uprights(-.62, .5, .86); g.box([0, .03, -.62], [1.04, .06, .07]); g.beam([0, .06, .3], [0, .62, .62]);
    g.pair((s) => { g.put(g.barrel(.05, .2), "pad", [s * .13, .53, .57]); g.put(g.barrel(.05, .2), "pad", [s * .13, .3, .6]); }); g.barbell();
  }, { low: 1.2, reach: .572, forward: .03 }),
  "strength-ecarte-halteres": move(
    lying({ up: [.33, 1, .06], fore: [-.24, 1, 0], palm: [-1, .1, 0], axis: [0, 0, 1], retract: -8, lift: .1 }),
    { arm: { up: [1, -.16, .16], fore: [.9, .5, .1], palm: [-.35, 1, 0] } },
    (g) => { g.pressBench(BENCH, false); g.dumbbells(); }, { path: "gL", views: { ...LYING_VIEWS, trois: [.55, .75, .85] } }),
  "strength-ecarte-poulie-vis-a-vis": move(
    { ...standing({ up: [1, -.12, -.12], fore: [.86, .2, .5], palm: [-.45, -.1, 1], axis: [0, 1, 0], lift: .2 }), at: [0, .84, -.06], pelvis: 10, chest: 14, head: 6, leg: { ankle: [.1, .063, .2], yaw: 4, pole: [.1, 0, 1] }, legR: { ball: [.12, .02, -.26], heel: 28, flat: true, yaw: 6, pole: [.1, 0, 1] } },
    { arm: { up: [.42, -.62, .72], fore: [-.72, -.12, .7], palm: [-1, 0, .1], lift: 0 } },
    (g) => { g.pair((s) => g.cable(g.tower({ x: s * 1.25, z: -.16, pulley: 1.86, toward: [-s, 0, 0] }), s > 0 ? "gL" : "gR")); g.handles(); }, { path: "gL", views: { trois: [.45, .3, 1] } }),
  "strength-pec-deck-butterfly": move(
    seated({ up: [1, -.06, -.06], fore: [.12, 1, .06], turn: 95, lift: .05, close: .75 }, { pelvis: -4, chest: -5 }),
    { arm: { up: [.12, -.06, 1], fore: [.02, 1, .1] } },
    (g) => {
      g.seat([0, .56, 0]); g.backPad([0, .56, 0], -5, { length: .8, up: .4 }); g.box([0, 1, -.32], [.1, 2, .1]); g.box([0, .03, -.05], [.09, .06, .7]); g.box([0, .03, -.38], [.5, .06, .09]); g.box([0, 1.98, -.16], [.42, .07, .4]);
      g.pair((s) => { // a pad inside each forearm, on an arm that turns above the shoulder
        const pad = g.box([0, 0, 0], [.13, .3, .06], "pad", 0, .02), across = g.link(.022), down = g.link(.022), hand = s > 0 ? "L" : "R";
        g.each((J) => {
          const e = J[`e${hand}`], out = e.clone().sub(J[`s${hand}`]).setY(0).normalize(), inside = out.applyAxisAngle(new Vector3(0, 1, 0), (-s * Math.PI) / 2), p = pad.position.copy(e).lerp(J[`w${hand}`], .48).addScaledVector(inside, .07);
          pad.quaternion.setFromUnitVectors(Z, inside); g.span(across, new Vector3(p.x, 1.94, p.z), new Vector3(s * .17, 1.94, -.12)); g.span(down, new Vector3(p.x, 1.94, p.z), new Vector3(p.x, p.y + .1, p.z));
        });
      });
    }, { path: "gL", views: { trois: [.6, .3, .9] } }),
  "strength-pompes": move(
    { at: [0, .425, -.05], pelvis: 69, chest: 69, head: 58, leg: { ball: [.09, .02, -.805], heel: 72, flat: true, pole: [0, -1, .4] }, arm: { grip: [.25, .035, .43], palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [.6, .15, -1], close: 0, lift: .1 } },
    { at: [0, .205, -.03], pelvis: 86, chest: 86, head: 74 },
    (g) => { g.floorMat(-.15, 2.1); }, { path: ["chest", [0, 1.3, .1]], views: { trois: [.95, .42, .6], profil: [1, .12, 0], face: [.12, .3, 1] } }),
  "strength-dips-pectoraux": dip(34, [0, 1.03, -.17]),
  "strength-pull-over-haltere": move(
    lying({ up: [-.02, 1, -.02], fore: [-.42, 1, -.06], palm: [0, 1, .3], axis: [1, 0, 0], swing: 75, lift: .15 }),
    { chest: -99, arm: { up: [.06, .16, -1], fore: [-.44, -.06, -1], palm: [0, .1, -1] } },
    (g) => { g.pressBench(BENCH, false); g.singleDumbbell((J) => new Vector3(0, -1, 0).lerp(J.gL.clone().add(J.gR).sub(J.eL).sub(J.eR).normalize(), .3)); }, { path: "mid", views: { trois: [.9, .5, .5], profil: [1, .16, .02] } }),

  // ================= Back =================
  "strength-tractions": move(hanging(OVERHAND), { at: [0, 1.62, -.13], pelvis: -10, chest: -14, head: -16, arm: { pole: [.75, -1, -.15], shrug: -4 } },
    pullupRig, { path: ["chest", [0, 1.3, .1]], views: { trois: [-.6, .12, -.9], dos: [0, .08, -1] } }),
  "strength-tractions-prise-neutre": move(
    hanging({ grip: [.2, BAR - .06, .06], palm: [-1, 0, 0], axis: [0, 0, 1], pole: [.4, -.5, .6] }, { at: [0, 1.06, -.02] }),
    { at: [0, 1.57, -.12], pelvis: -10, chest: -14, head: -16, arm: { pole: [.45, -1, .2], shrug: -4 } },
    (g) => { pullupRig(g); g.pair((s) => { g.grip([s * .2, BAR - .06, .06], .16); for (const z of [-.02, .14]) g.tube([s * .2, BAR - .06, z], [s * .2, BAR, z > .1 ? .02 : -.01], .011); }); },
    { path: ["chest", [0, 1.3, .1]], views: { trois: [-.6, .12, -.9], dos: [0, .08, -1] } }),
  "strength-rowing-barre": move(
    bent(55, { grip: [.29, .475, .2], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.55, .3, -1], lift: .08 }), { arm: { grip: [.29, .79, .075], retract: -16 } },
    (g) => { g.barbell(); }, { path: "mid", views: { trois: [-.75, .35, -.7] } }),
  "strength-rowing-haltere-unilateral": move(
    {
      at: [0, .845, -.12], pelvis: 76, chest: 79, head: 62, twist: 0, leg: { thigh: [.06, -.36, .2], shin: [0, -.03, -1], flex: 62 }, legR: { ankle: [.17, .063, -.2], yaw: 6, pole: [.2, 0, 1] },
      arm: { grip: [.14, .475, .36], palm: [0, -1, .1], thumb: [-1, 0, .3], swing: 85, close: .1, pole: [.6, .2, -.6], lift: .05 }, armR: { up: [.05, -1, 0], fore: [0, -1, .06], palm: [-1, 0, 0], axis: [0, 0, 1], retract: 0 },
    },
    { chest: 77, twist: -8, armR: { up: [.16, .3, -1], fore: [.02, -1, .12], retract: -14 } },
    (g) => { flatPad(g, .13, BENCH, .02, 1.12); for (const z of [-.36, .4]) { g.box([.13, .17, z], [.07, .33, .07]); g.box([.13, .025, z], [.46, .05, .07]); } g.dumbbells(["R"]); }, { path: "gR", views: { trois: [-.85, .4, -.5], profil: [-1, .12, 0] } }),
  "strength-rowing-machine": move(
    seated({ grip: [.2, 1, .64], palm: [-1, 0, 0], axis: [0, 1, .1], pole: [.3, -.3, -1], lift: .1, retract: 0 }, { pelvis: 4, chest: 8, head: 2, leg: { ankle: [.17, .2, .42], heel: -16, yaw: 10, pole: [.12, 1, 1] } }),
    { chest: 2, pelvis: 1, arm: { grip: [.22, .95, .19], retract: -18 } },
    (g) => {
      g.seat([0, .56, 0], { ahead: .02 }); g.box([0, 1.02, .22], [.26, .38, .07], "pad", 0, .022); g.box([0, 1.02, .26], [.07, .3, .05]); g.beam([0, .06, .72], [0, .96, .3], .07);
      g.box([0, .03, .3], [.09, .06, 1.2]); g.box([0, .03, -.2], [.5, .06, .07]); g.box([0, .14, .5], [.5, .03, .16], "rubber", -16); g.box([0, .5, 1], [.4, 1, .1]); g.box([0, .03, .95], [.6, .06, .3]);
      g.pair((s) => { const lever = g.link(.022), foot = new Vector3(s * .24, .32, .86); g.put(g.barrel(.04, .06), "steel", [foot.x, foot.y, foot.z]); g.each((J) => { const h = s > 0 ? J.gL : J.gR; g.span(lever, foot, new Vector3(h.x + s * .035, h.y - .07, h.z + .01)); }); }); g.handles();
    }, { path: "gL", views: { trois: [-.8, .3, -.65] } }),
  "strength-tirage-vertical-poulie": move(
    seated({ grip: [.42, 1.695, .11], palm: [0, 0, 1], axis: [1, 0, 0], pole: [.7, -.6, .2], shrug: 7 }, { pelvis: -6, chest: -8, head: -10 }),
    { pelvis: -12, chest: -18, head: -14, arm: { grip: [.42, 1.15, .115], pole: [.6, -1, -.12], shrug: -4 } },
    (g) => {
      g.seat([0, .56, 0], { ahead: .04 }); g.box([0, .03, .25], [.09, .06, 1.1]); g.box([0, .45, .52], [.07, .84, .07]); g.beam([0, .84, .52], [0, .68, .38], .04);
      g.pair((s) => { g.put(g.barrel(.055, .16), "pad", [s * .12, .68, .36]); }); g.put(g.barrel(.016, .4), "steel", [0, .68, .36]);
      const { lift } = g.tower({ z: .74, pulley: 2.18, height: 2.3 }); g.box([0, 2.2, .42], [.05, .07, .6]); g.put(g.barrel(.045, .018), "steel", [0, 2.17, .12]);
      g.cable({ from: new Vector3(0, 2.15, .12), lift }, (J) => spot(J, "mid").add(new Vector3(0, .035, 0))); g.cableBar(1.15, .07);
    }, { path: "mid", views: { trois: [-.7, .22, -.85] } }),
  "strength-tirage-horizontal-poulie": move(
    { at: [0, .43, 0], pelvis: 6, chest: 16, head: 6, leg: { ankle: [.13, .39, .7], yaw: 6, heel: -72, pole: [.1, 1, .2] }, arm: { grip: [.045, .78, .62], palm: [-1, 0, 0], axis: [0, 1, 0], pole: [.35, -.5, -1], lift: .08, retract: 0 } },
    { pelvis: -2, chest: -6, head: 0, arm: { grip: [.045, .7, .155], retract: -18 } },
    (g) => {
      flatPad(g, 0, .335, -.05, .9, .34); for (const z of [-.35, .3]) g.box([0, .14, z], [.07, .26, .07]); g.box([0, .03, .3], [.1, .06, 1.5]); g.box([0, .34, .77], [.52, .34, .03], "rubber", 18);
      const hook = (J: Joints) => spot(J, "mid").add(new Vector3(0, 0, .1)); g.cable(g.tower({ z: 1.16, pulley: .78, height: 1.7 }), hook); g.handles();
      for (const s of ["L", "R"] as const) for (const y of [-.05, .05]) { const side = g.link(.008, "steel"); g.each((J) => g.span(side, J[`g${s}`].clone().add(new Vector3(0, y, 0)), hook(J).add(new Vector3(0, y * .2, 0)))); }
    }, { path: "mid", views: { trois: [-.8, .35, -.65] } }),
  "strength-souleve-de-terre": hung(move(
    { at: [0, .555, -.31], pelvis: 52, chest: 57, head: 38, leg: { ankle: [.115, .063, -.04], yaw: 10, pole: [.2, 0, 1] }, arm: { grip: [.235, .225, .085], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.4, 0, -1], lift: 0 } },
    { at: [0, .858, -.02], pelvis: 0, chest: -2, head: 2, arm: { grip: [.235, .765, .105] } },
    (g) => { g.barbell([["red", .225, .034], ["red", .225, .034]]); }, { path: "mid", views: { trois: [.75, .28, .75] } }), .06),
  "strength-pull-over-poulie": move(
    bent(24, { up: swing(132, .02), fore: swing(118, .02), turn: 168, lift: .12 }, [0, .84, -.1]), { chest: 18, arm: { up: swing(-2, .04), fore: swing(20, .03) } },
    (g) => { g.cable(g.tower({ z: 1.02, pulley: 2 }), "mid"); g.cableBar(.55); }, { path: "mid", views: { trois: [-.75, .25, -.75] } }),
  "strength-hyperextensions": move(
    {
      at: [0, .98, 0], pelvis: 92, chest: 128, head: 122, leg: { thigh: [.05, -.72, -.69], shin: [0, -.72, -.69], flex: 0 },
      arm: { in: "chest", grip: [-.04, 1.3, .17], pole: [.8, -1, .2], palm: [-.1, 0, -1], axis: [0, 1, 0], close: .25, swing: 60 }, armR: { in: "chest", grip: [-.04, 1.255, .195], pole: [.8, -1, .2], palm: [-.1, 0, -1], axis: [0, 1, 0], close: .25, swing: 60 },
    },
    { pelvis: 48, chest: 42, head: 36 },
    (g) => {
      g.pair((s) => { g.box([s * .1, .87, .055], [.17, .09, .24], "pad", 46, .03); g.put(g.barrel(.05, .17), "pad", [s * .11, .33, -.5]); }); g.put(g.barrel(.015, .4), "steel", [0, .33, -.5]);
      g.beam([0, .06, .12], [0, .84, .1], .07); g.beam([0, .08, -.8], [0, .8, .05]); g.box([0, .25, -.72], [.46, .03, .2], "rubber", 46); g.box([0, .03, -.25], [.09, .06, 1.2]); for (const z of [.3, -.82]) g.box([0, .03, z], [.55, .06, .07]);
    }, { path: ["chest", [0, 1.4, .1]], views: { trois: [-.85, .35, -.4] } }),

  // ================= Shoulders =================
  "strength-developpe-militaire-barre": move(
    { ...standing({ grip: [.27, 1.405, .115], pole: [.45, -1, .3], palm: [0, .25, 1], axis: [1, 0, 0], lift: .1 }), chest: -4, head: -10 }, { chest: 0, head: 3, arm: { grip: [.27, 1.985, -.03], pole: [.8, -.2, .3], lift: .3 } },
    (g) => { g.barbell(); }, { path: "mid" }),
  "strength-developpe-epaules-halteres": move(
    seated({ grip: [.33, 1.17, -.03], pole: [.7, -1, .2], palm: [0, .1, 1], axis: [1, 0, 0], lift: .18 }, { pelvis: -8, chest: -10, head: -4 }), { arm: { grip: [.215, 1.655, -.08], palm: [-.2, .1, 1], pole: [.9, -.2, .2], lift: .3 } },
    (g) => { g.adjustableBench([0, .56, 0], -10); g.dumbbells(); }, { path: "gL" }),
  "strength-arnold-press": move(
    seated({ grip: [.14, 1.16, .17], pole: [.35, -1, .25], palm: [-.12, .05, -1], thumb: [1, 0, -.12], lift: .15 }, { pelvis: -8, chest: -10, head: -4 }), { arm: { grip: [.215, 1.655, -.08], palm: [-.12, .1, 1], thumb: [-1, 0, -.12], pole: [.9, -.2, .2], lift: .3 } },
    (g) => { g.adjustableBench([0, .56, 0], -10); g.dumbbells(); }, { path: "gL" }),
  "strength-elevations-laterales": move(
    standing({ up: [.12, -1, .03], fore: [.04, -1, .16], palm: [-1, 0, 0], axis: [0, 0, 1], lift: .2 }), { arm: { up: [1, -.04, .14], fore: [1, -.1, .32], palm: [0, -1, 0] } },
    (g) => { g.dumbbells(); }, { path: "gL", views: { trois: [.45, .22, .9] } }),
  "strength-elevations-frontales": move(
    standing({ up: [.06, -1, .04], fore: [0, -1, .16], palm: [0, 0, -1], axis: [1, 0, 0], lift: .15 }), { chest: -2, arm: { up: [.02, 0, 1], fore: [-.02, .04, 1], palm: [0, -1, 0] } },
    (g) => { g.dumbbells(); }, { path: "gL" }),
  "strength-oiseau-halteres": move(
    bent(74, { up: [.06, -1, .02], fore: [0, -1, .08], palm: [-1, 0, 0], axis: [0, 0, 1], lift: .05, retract: 0 }), { arm: { up: [1, .06, .12], fore: [1, 0, .24], palm: [0, -1, 0], retract: -12 } },
    (g) => { g.dumbbells(); }, { path: "gL", views: { trois: [-.55, .55, -.75] } }),
  "strength-face-pull": move(
    { ...standing({ grip: [.05, 1.46, .505], pole: [.8, -.4, 0], palm: [-1, 0, 0], axis: [0, 1, 0], lift: .12, retract: 0 }), at: [0, .85, -.08], pelvis: -2, chest: -2, leg: { ankle: [.12, .063, .1], yaw: 8, pole: [.14, 0, 1] }, legR: { ankle: [.12, .063, -.22], yaw: 14, pole: [.14, 0, 1] } },
    { chest: -5, arm: { grip: [.21, 1.57, .1], pole: [1, -.1, -.35], palm: [-.8, 0, -.5], axis: [-.3, 1, 0], retract: -16 } },
    (g) => { ropeTo(g, g.tower({ z: 1.35, pulley: 1.56 }), .13); }, { path: "gL", views: { trois: [-.7, .28, -.75] } }),
  "strength-shrugs-halteres": move(standing({ ...CARRY, shrug: -4 }), { arm: { shrug: 26 } }, (g) => { g.dumbbells(); }, { path: "gL", views: { trois: [-.7, .2, -.75] } }),

  // ================= Arms =================
  "strength-curl-barre": curl(4, (g) => { g.barbell(CURL_DISCS, { short: true }); }),
  "strength-curl-barre-ez": curl(22, (g) => { g.ezBar(); }),
  "strength-curl-halteres": move(
    standing({ up: [.1, -1, -.08], fore: swing(12, .05), turn: 80, wrist: 0, lift: 0, retract: -4 }), { chest: -2, arm: { up: [.1, -1, .06], fore: swing(138, .03), turn: 4, wrist: 12 } },
    (g) => { g.dumbbells(); }, { path: "gL" }),
  "strength-curl-marteau": curl(84, (g) => { g.dumbbells(); }, .1),
  "strength-curl-inverse": curl(168, (g) => { g.barbell(CURL_DISCS, { short: true }); }),
  "strength-curl-poulie-basse": curl(4, (g) => { g.cable(g.tower({ z: .82, pulley: .14, height: 1.7 }), "mid"); g.cableBar(.6); }),
  "strength-curl-incline": move(
    { ...inclined({ up: [.12, -1, -.1], fore: [.05, -1, .06], turn: 60, wrist: 0, lift: 0 }), at: [0, .56, .12], pelvis: -36, chest: -42, head: -30 }, { arm: { up: [.12, -1, .02], fore: [.05, .74, .7], turn: 4, wrist: 10 } },
    (g) => { g.adjustableBench([0, .56, .12], -42); g.dumbbells(); }, { path: "gL" }),
  "strength-curl-pupitre-larry-scott": move(
    seated({ up: [-.02, -.72, .7], fore: [0, -.5, .86], turn: 14, wrist: 0, lift: 0 }, { pelvis: 10, chest: 16, head: 14, leg: { ankle: [.24, .063, .3], yaw: 20, pole: [.3, 1, 1] } }), { arm: { fore: [0, .97, .1], wrist: 10 } },
    (g) => {
      g.seat([0, .56, 0], { ahead: .02 }); g.box([0, .85, .34], [.56, .42, .07], "pad", -44, .025); g.box([0, .42, .42], [.07, .72, .07]); g.box([0, .03, .2], [.09, .06, .95]); for (const z of [.62, -.2]) g.box([0, .03, z], [.5, .06, .07]);
      g.ezBar();
    }, { path: "mid" }),
  "strength-barre-au-front": move(
    lying({ up: [.02, 1, -.16], fore: [-.05, 1, -.14], turn: 168, lift: .1 }), { arm: { up: [.02, 1, -.24], fore: [-.05, -.36, -1] } },
    (g) => { g.pressBench(BENCH, false); g.ezBar(); }, { path: "mid", views: LYING_VIEWS }),
  "strength-extension-poulie-haute-corde": pushdown(82, .12, (g) => { ropeTo(g, g.tower({ z: .62, pulley: 2 }), .17); }),
  "strength-extension-poulie-haute-barre": pushdown(166, 0, (g) => { g.cable(g.tower({ z: .62, pulley: 2 }), "mid"); g.cableBar(.5); }),
  "strength-extension-nuque-haltere": move(
    seated({ up: [.16, 1, .08], fore: [-.5, -.72, -.55], palm: [0, 1, 0], axis: [1, 0, .4], swing: 80, lift: .22 }, { pelvis: -4, chest: -5, head: 6 }), { arm: { up: [.12, 1, .02], fore: [-.46, 1, -.02], palm: [0, 1, .2] } },
    (g) => { g.adjustableBench([0, .56, 0], -5); g.singleDumbbell(() => new Vector3(0, -1, 0)); }, { path: "mid", views: { trois: [.9, .2, .35] } }),
  "strength-dips-triceps": dip(8, [0, 1, -.03]),
  "strength-kickback-haltere": move(
    bent(72, { up: [.08, .22, -1], fore: [.02, -1, .08], turn: 82, lift: 0 }), { arm: { up: [.08, .26, -1], fore: [.02, .1, -1] } },
    (g) => { g.dumbbells(); }, { path: "gL", views: { trois: [.85, .35, -.45] } }),

  // ================= Legs =================
  "strength-squat": squat(ON_BACK, BACK_BAR, (g) => { g.squatRack(); g.barbell(SQUAT_DISCS); }),
  "strength-front-squat": squat({ in: "chest", grip: [-.11, FRONT_BAR[1] + .012, FRONT_BAR[2]], pole: [.1, .12, 1], palm: [0, -1, -.3], axis: [1, 0, 0], swing: 84, close: .7, lift: .25 }, FRONT_BAR, (g) => { g.squatRack(); g.barbell(SQUAT_DISCS, { at: ["chest", FRONT_BAR] }); }, { depth: .42, shin: 37 }, { views: { trois: [.8, .2, .75] } }),
  "strength-good-morning": move(
    { ...standing(ON_BACK), leg: { ankle: [.14, .063, -.03], yaw: 12, pole: [.2, 0, 1] } }, { at: [0, .8, -.21], pelvis: 66, chest: 72, head: 52 },
    (g) => { g.squatRack(); g.barbell([["red", .225, .034]]); }, { path: ["chest", BACK_BAR], views: { trois: [-.85, .3, -.5], dos: [0, .16, -1] } }),
  "strength-presse-a-cuisses": move({ ...PRESS, leg: pressLeg(.74) }, { pelvis: -52, leg: pressLeg(.42) }, legPress, { path: ["footL", [.09, 0, .02]], views: { trois: [.95, .42, .25] } }),
  "strength-mollets-a-la-presse": move(
    { ...PRESS, leg: { ball: [.11, 1, .52], yaw: 4, heel: -150, pole: [.1, .7, -.7] } }, { leg: { ball: [.11, 1.055, .575], heel: -106 } }, legPress, { path: ["footL", [.09, 0, .02]], views: { trois: [.95, .42, .25] } }),
  "strength-leg-extension": move(
    { ...SEAT, arm: SIDE_HANDLES, leg: { thigh: [.08, 0, 1], shin: [0, -1, -.12], flex: 0 } }, { leg: { shin: [0, .02, 1], flex: -6 } },
    (g) => { machineSeat(g); g.roller("shinL", [.086, .13, .045], [0, .6, .43]); g.beam([0, .06, .3], [0, .42, .4]); }, { path: ["shinL", [.086, .13, .045]] }),
  "strength-leg-curl-assis": move(
    { ...SEAT, arm: SIDE_HANDLES, leg: { thigh: [.08, 0, 1], shin: [0, -.06, 1], flex: -6 } }, { leg: { shin: [0, -.88, -.5], flex: -10 } },
    (g) => { machineSeat(g); g.roller("shinL", [.086, .13, -.085], [0, .6, .43]); g.put(g.barrel(.055, .4), "pad", [0, .725, .3]); g.pair((s) => g.beam([s * .24, .725, .3], [s * .24, .6, .43], .04)); g.beam([0, .06, .3], [0, .42, .4]); },
    { path: ["shinL", [.086, .13, -.085]], views: { trois: [.85, .05, -.35], dos: [-.6, .1, -1] } }),
  "strength-leg-curl-allonge": move(
    { at: [0, .6, 0], pelvis: 86, chest: 92, head: 78, leg: { thigh: [.05, -.04, -1], shin: [0, 0, -1], flex: 20 }, arm: { grip: [.2, .42, .8], pole: [1, -.2, -.1], palm: [-1, 0, 0], axis: [0, 1, 0] } }, { pelvis: 88, leg: { shin: [0, .98, -.1], flex: 0 } },
    (g) => {
      flatPad(g, 0, .495, .06, 1.36, .4); for (const z of [.5, -.4]) g.box([0, .2, z], [.08, .34, .08]); g.box([0, .03, 0], [.09, .06, 1.3]); for (const z of [.55, -.6]) g.box([0, .03, z], [.5, .06, .07]);
      g.roller("shinL", [.086, .13, -.085], [0, .565, -.42], { x: .27 }); g.pair((s) => { g.put(g.barrel(.016, .14).rotateZ(Math.PI / 2), "rubber", [s * .2, .42, .8]); g.beam([s * .2, .36, .8], [0, .36, .66], .035); });
    }, { path: ["shinL", [.086, .13, -.085]], views: { trois: [.8, .42, -.6] } }),
  "strength-fentes-marchees": {
    pose: (p) => {
      const step = smooth(clamp(p / .8)), down = smooth(clamp((p - .25) / .75)), air = Math.sin(Math.PI * step);
      return {
        at: [0, .861 - .015 * step - .375 * down, -.42 + .42 * p], pelvis: 2 + 3 * p, chest: 2 + 5 * p, head: 2, arm: CARRY,
        leg: { ankle: [.1, .063 + .13 * air, -.42 + .83 * step], heel: 14 * air, yaw: 4, pole: [.1, 0, 1] }, legR: { ball: [.1, .02, -.305], heel: 66 * smooth(p), flat: true, yaw: 4, pole: [.05, -.3, 1] },
      };
    },
    gear: (g) => { g.dumbbells(); }, path: ["pelvis", [0, .9, .1]], views: { trois: [.85, .22, .6] },
  },
  "strength-squat-bulgare": move(
    { at: [0, .815, -.04], pelvis: 6, chest: 6, head: 4, leg: { ankle: [.1, .063, .16], yaw: 4, pole: [.12, 0, 1] }, legR: { ankle: [.1, .5, -.56], heel: 96, yaw: 2, pole: [.1, -1, .5] }, arm: CARRY },
    { at: [0, .475, -.11], pelvis: 12, chest: 18, head: 8, legR: { pole: [.1, -1, .15] } },
    (g) => { g.dumbbells(); g.box([0, .4, -.72], [.95, .075, .32], "pad", 0, .022); g.box([0, .375, -.72], [.953, .006, .323], "seam", 0, .002); g.box([0, .34, -.72], [.85, .05, .07]); g.pair((s) => { g.box([s * .36, .17, -.72], [.07, .32, .07]); g.box([s * .36, .025, -.72], [.07, .05, .46]); }); },
    { path: ["pelvis", [0, .9, .1]], views: { trois: [.9, .2, .5] } }),
  "strength-hack-squat": move(
    { at: [0, .8, .02], pelvis: -24, chest: -24, head: -14, leg: { ankle: [.15, .165, .42], yaw: 12, heel: -20, pole: [.2, .5, 1] }, arm: { in: "chest", grip: [.2, 1.43, .13], pole: [.35, -1, .3], palm: [0, 0, 1], axis: [1, 0, 0], lift: 0 } }, { at: [0, .452, .175], pelvis: -26 },
    (g) => {
      g.pair((s) => { g.tube([s * .36, .2, .3], [s * .36, 1.86, -.44], .026); g.beam([s * .36, .06, -.44], [s * .36, 1.86, -.45]); }); g.box([0, .03, .02], [.86, .06, 1.2]); g.box([0, .1, .47], [.6, .04, .36], "rubber", -20); g.box([0, 1.88, -.45], [.8, .06, .07]);
      const sled = g.assembly(); g.box([0, .33, -.15], [.42, .78, .07], "pad", 0, .022, sled); g.box([0, .33, -.2], [.76, .1, .05], "frame", 0, undefined, sled);
      g.pair((s) => { g.box([s * .13, .585, 0], [.09, .06, .24], "pad", 0, .025, sled); g.tube([s * .13, .56, .1], [s * .27, .56, .13], .015, "rubber", sled); g.put(g.disc(.19, .05), g.post(s, "red"), [s * .46, .33, -.2], sled); });
      g.each((J) => { sled.position.copy(J.P); sled.quaternion.copy(J.turnOf("chest")); });
    }, { path: ["pelvis", [0, .9, .1]], views: { trois: [.85, .25, .65] } }),
  "strength-souleve-de-terre-jambes-tendues": hung(move(
    { at: [0, .855, -.03], pelvis: 0, chest: -1, head: 2, leg: { ankle: [.11, .063, -.03], yaw: 6, pole: [.12, 0, 1] }, arm: { grip: [.235, .765, .1], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.4, 0, -1], lift: 0 } }, { at: [0, .835, -.19], pelvis: 70, chest: 80, head: 62, arm: { grip: [.235, .365, .15] } },
    (g) => { g.barbell(); }, { path: "mid", views: { trois: [-.85, .3, -.5] } }), .075),
  "strength-hip-thrust": move(
    { at: [0, .235, 0], pelvis: -48, chest: -62, head: -40, leg: { ankle: [.17, .063, .47], yaw: 12, pole: [.2, 1, .4] }, arm: { in: "pelvis", grip: [.3, .885, .125], pole: [.8, .2, -.6], palm: [0, -1, .1], axis: [1, 0, 0], swing: 75, lift: 0 } }, { at: [0, .475, .06], pelvis: -92, chest: -88, head: -52 },
    (g) => {
      g.box([0, .375, -.55], [1.1, .09, .36], "pad", 0, .03); g.box([0, .34, -.55], [1.103, .006, .363], "seam", 0, .002); g.box([0, .17, -.55], [.95, .28, .24]);
      g.barbell(SQUAT_DISCS, { at: ["pelvis", [0, .885, .125]] }); g.on("pelvis", [0, .885, .125], g.put(g.barrel(.038, .4), "pad"));
    }, { path: ["pelvis", [0, .885, .125]], views: { trois: [.85, .4, .55] } }),
  "strength-abduction-machine": move(
    { ...SEAT, arm: SIDE_HANDLES, leg: { thigh: [.06, .02, 1], shin: [0, -1, -.05], flex: 0 } }, { leg: { thigh: [.72, .02, .8], shin: [.02, -1, -.04] } },
    (g) => {
      machineSeat(g);
      g.pair((s) => { // a pad outside each knee and a rest under each foot, on the same arm
        const pad = g.box([0, 0, 0], [.06, .13, .2], "pad", 0, .025), rest = g.box([0, 0, 0], [.1, .025, .16], "rubber"), lever = g.link(.02), down = g.link(.016), side = s > 0 ? "L" : "R";
        g.each((J) => {
          const knee = J[`k${side}`], ankle = J[`a${side}`], d = knee.clone().sub(J[`h${side}`]).setY(0).normalize(), out = new Vector3(d.z * s, 0, -d.x * s);
          pad.position.copy(knee).addScaledVector(d, -.05).addScaledVector(out, .09); pad.quaternion.setFromUnitVectors(Z, d);
          const corner = pad.position.clone().addScaledVector(out, .04).setY(.5); rest.position.set(ankle.x, ankle.y - .085, ankle.z + .04);
          g.span(lever, new Vector3(s * .1, .42, .06), corner); g.span(down, corner, new Vector3(ankle.x + out.x * .06, ankle.y - .085, ankle.z));
        });
      });
    }, { path: ["shinL", [.086, .44, .05]], views: { trois: [.45, .4, 1], face: [0, .25, 1] } }),
  "strength-kickback-poulie": move(
    { at: [0, .85, -.05], pelvis: 14, chest: 26, head: 14, leg: { thigh: [.03, -1, .28], shin: [0, -1, -.12], flex: -4 }, legR: { ankle: [.09, .063, -.04], yaw: 6, pole: [.1, 0, 1] }, arm: { grip: [.17, 1.08, .52], pole: [.6, -1, -.2], palm: [0, -1, .2], axis: [1, 0, 0], swing: 60, lift: .1 } },
    { pelvis: 24, chest: 32, head: 18, leg: { thigh: [.05, -.8, -.62], shin: [0, -.68, -.74], flex: 0 } },
    (g) => {
      g.put(g.barrel(.018, .5), "steel", [0, 1.08, .52]); g.pair((s) => g.beam([s * .2, 1.08, .52], [s * .14, 1.08, .8], .035));
      g.cable(g.tower({ z: .82, pulley: .14, height: 1.7 }), ["shinL", [.086, .1, 0]]); g.on("shinL", [.086, .115, -.035], g.put(g.barrel(.052, .05).rotateZ(Math.PI / 2), "seam"));
    }, { path: ["shinL", [.086, .1, 0]], views: { trois: [.85, .25, -.5] } }),
  "strength-mollets-debout": move(
    { at: [0, .945, 0], pelvis: 1, chest: 1, head: 2, leg: { ball: [.1, .14, .08], heel: -20, flat: true, yaw: 4, pole: [.05, 0, 1] }, arm: { in: "chest", grip: [.2, 1.36, .2], pole: [.4, -1, .1], palm: [0, 0, 1], axis: [1, 0, 0], lift: 0 } }, { at: [0, 1.045, .04], leg: { heel: 40 } },
    (g) => {
      g.box([0, .06, .12], [.6, .12, .2], "rubber"); g.box([0, .03, -.1], [.8, .06, 1.1]); g.box([0, 1, .56], [.12, 1.95, .1]);
      g.pair((s) => { const pad = g.box([0, 0, 0], [.1, .07, .26], "pad", 0, .028), arm = g.box([0, 0, 0], [.05, .05, .56]), hold = g.put(g.barrel(.016, .13), "rubber"); g.each((J) => { const y = J.sL.y + .088; pad.position.set(s * .145, y, J.sL.z); arm.position.set(s * .145, y + .05, .28); hold.position.set(s * .2, J.gL.y, J.gL.z); }); });
      const cross = g.box([0, 0, .54], [.36, .1, .14]); g.each((J) => { cross.position.y = J.sL.y + .138; });
    }, { path: ["footL", [.086, .02, -.09]], views: { trois: [-.7, .1, -.8], profil: [-1, .05, 0] } }),
  "strength-mollets-assis": move(
    seated({ grip: [.14, .72, .42], pole: [.6, -.6, -.2], palm: [0, -1, 0], axis: [1, 0, 0], swing: 70, lift: 0 }, { pelvis: 8, chest: 12, head: 8, leg: { ball: [.11, .14, .47], heel: -18, flat: true, yaw: 4, pole: [.05, 1, 1] } }), { leg: { heel: 34 }, arm: { grip: [.14, .81, .4] } },
    (g) => {
      g.seat([0, .56, 0], { ahead: 0 }); g.box([0, .06, .51], [.5, .12, .18], "rubber"); g.box([0, .03, .25], [.09, .06, 1.1]); g.box([0, .03, -.2], [.5, .06, .07]); g.box([0, .33, .78], [.07, .62, .07]); g.pair((s) => g.put(g.disc(.17, .05), "red", [s * .1, .66, .84]));
      const pad = g.put(g.barrel(.055, .42), "pad"), arm = g.link(.025), rail = g.put(g.barrel(.015, .42), "steel"), post = new Vector3(0, .62, .78);
      g.each((J) => { pad.position.copy(J.move("thighL", [.085, .48, .085])).setX(0); rail.position.set(0, J.gL.y, J.gL.z); g.span(arm, post, pad.position); });
    }, { path: ["footL", [.086, .02, -.09]], views: { trois: [.9, .15, -.3] } }),

  // ================= Core =================
  "strength-crunch": move(
    { at: [0, .115, .05], pelvis: -88, chest: -93, head: -84, leg: { ankle: [.12, .063, .47], yaw: 6, pole: [.1, 1, .2] }, arm: { in: "head", grip: [.085, 1.6, -.06], pole: [1, .05, .05], palm: [-.6, 0, 1], axis: [0, 1, 0], close: .15, swing: 60, lift: .2 } }, { pelvis: -85, chest: -62, head: -46 },
    (g) => { g.floorMat(-.05, 1.9); }, { path: ["chest", [0, 1.4, .1]], views: { trois: [.9, .45, .55], face: [.15, .6, 1] } }),
  "strength-crunch-poulie": move(
    { at: [0, .455, -.08], pelvis: 14, chest: 24, head: 28, leg: { thigh: [.05, -1, .06], shin: [0, -.02, -1], flex: 62 }, arm: { in: "head", grip: [.075, 1.6, .16], pole: [.45, -1, .35], turn: 84, lift: .1 } }, { at: [0, .44, -.14], pelvis: 34, chest: 90, head: 92, leg: { thigh: [.05, -1, .2] } },
    (g) => { g.floorMat(-.2, 1.5); ropeTo(g, g.tower({ z: .95, pulley: 2 }), .16); }, { path: "mid", views: { trois: [.9, .25, .35] } }),
  "strength-releve-de-jambes-suspendu": move(
    hanging(OVERHAND, { leg: { thigh: [.03, -1, .04], shin: [0, -1, 0], flex: 22 } }), { at: [0, 1.15, -.06], pelvis: -38, chest: -6, head: 4, leg: { thigh: [.05, .1, 1], shin: [0, .1, 1] } }, pullupRig, { path: ["footL", [.09, .05, .05]] }),
  "strength-gainage-planche": move(
    { at: [0, .262, -.02], pelvis: 80, chest: 82, head: 70, leg: { ball: [.08, .02, -.79], heel: 72, flat: true, pole: [0, -1, .4] }, arm: { up: [.03, -1, -.02], fore: [-.2, -.06, 1], turn: 84, lift: 0 } }, { chest: 81, head: 72 },
    (g) => { g.floorMat(-.15, 2); }, { views: { trois: [.95, .42, .6], profil: [1, .12, 0], face: [.12, .3, 1] } }),
  "strength-roue-abdominale": bow(move(
    { at: [0, .455, -.02], pelvis: 48, chest: 72, head: 66, leg: { ankle: [.08, .129, -.41], heel: 88, pole: [0, -1, .6] }, arm: { grip: [.13, .1, .47], palm: [0, -1, -.1], axis: [1, 0, 0], swing: 75, pole: [.4, .3, -1], lift: .15 } }, { at: [0, .255, .33], pelvis: 80, chest: 90, head: 80, arm: { grip: [.13, .1, 1.4] } },
    (g) => {
      g.floorMat(.35, 2.4); const wheel = g.assembly(); g.put(g.barrel(.1, .05), "rubber", undefined, wheel); g.put(g.barrel(.078, .054), "seam", undefined, wheel); g.put(g.barrel(.05, .058), "frame", undefined, wheel); g.put(g.barrel(.013, .4), "steel", undefined, wheel);
      for (let i = 0; i < 5; i++) g.put(g.barrel(.008, .06), "steel", [0, .064 * cos(i * 72), .064 * sin(i * 72)], wheel); g.pair((s) => g.put(g.barrel(.017, .12), "rubber", [s * .13, 0, 0], wheel));
      g.each((J) => { const { z } = spot(J, "mid"); wheel.position.set(0, .116, z); wheel.rotation.x = z / .1; });
    }, { path: "mid", views: { trois: [.95, .35, .45] } }), [.045, .04], [0, .15]),
  "strength-russian-twist": move(
    { at: [0, .115, 0], pelvis: -42, chest: -36, head: -24, twist: -42, leg: { ankle: [.08, .27, .5], heel: -12, yaw: 2, pole: [.1, 1, -.1] }, arm: { in: "chest", grip: [.07, 1.17, .34], pole: [.7, -.8, -.1], palm: [-1, 0, 0], axis: [0, 1, 0], lift: 0 } }, { twist: 42 },
    (g) => { g.floorMat(.05, 1.6); g.singleDumbbell((J) => new Vector3(1, 0, 0).applyQuaternion(J.turnOf("chest")), 1.15, 0); }, { path: "mid", views: { trois: [.6, .4, .85] } }),

  // ================= Forearms and carries =================
  "strength-curl-poignets": move(
    seated({ up: [.02, -.93, -.32], fore: [-.02, -.05, 1], turn: 4, wrist: -38, lift: 0 }, { at: [0, .53, -.04], pelvis: 30, chest: 44, head: 30, leg: { ankle: [.17, .063, .37], yaw: 10, pole: [.12, 1, 1] } }), { arm: { wrist: 48 } },
    (g) => { flatPad(g, 0, .44, -.02, .5, .34); g.box([0, .19, -.02], [.07, .36, .07]); g.box([0, .025, -.02], [.46, .05, .4]); g.barbell([["rubber", .12, .03]], { short: true }); }, { path: "mid", views: { trois: [.75, .5, .7] } }),
  "strength-marche-du-fermier": {
    // One full stride: each foot spends 60 % of it on the floor, sliding back, then swings forward.
    pose: (p) => {
      const leg = (stride: number): Leg => {
        const u = stride % 1, ground = u < .6, air = ground ? 0 : Math.sin((Math.PI * (u - .6)) / .4), off = ground ? smooth(clamp((u - .42) / .18)) : 1 - smooth(clamp((u - .6) / .16));
        const toeUp = u < .08 ? 1 - u / .08 : u > .84 ? smooth((u - .84) / .16) : 0;
        return { ankle: [.095, .063 + .075 * air + .055 * off, ground ? .24 - .5 * (u / .6) : -.26 + .5 * smooth((u - .6) / .4)], heel: 34 * off - 14 * toeUp, yaw: 5, pole: [.08, 0, 1] };
      };
      return { at: [0, .842 + .008 * Math.cos(p * 4 * Math.PI), 0], pelvis: 3, chest: 3, head: 2, twist: 3 * Math.sin(p * 2 * Math.PI), leg: leg(p), legR: leg(p + .5), arm: { ...CARRY, shrug: 2 } };
    },
    // Marks on the floor go by under the feet.
    gear: (g) => { g.dumbbells(); for (let i = 0; i < 6; i++) { const mark = g.box([0, .003, 0], [.9, .004, .02], "seam", 0, 0); mark.castShadow = false; g.each((_, p) => { mark.position.z = 1.25 - ((i * .4166 + p * .8333) % 2.5); }); } },
  },
};
