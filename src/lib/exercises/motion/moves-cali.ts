/** Movements that only Calisthenics has (keys "calisthenics-" + the exercise's own key), and the body-weight squat. */
import type { Gym } from "./gym";
import { LENGTHS, blend, type Arm, type Leg, type Pose, type V3 } from "./rig";
import {
  BAR, BENCH, IDLE, KNEEL, OVERHAND, RAIL, clamp, cos, dipRig, hanging, move, pullupRig, quadruped, sin, smooth, squat, standing, swing, type Move,
} from "./stances";

const HANG_VIEWS: Move["views"] = { trois: [-.6, .12, -.9], dos: [0, .08, -1] }, SIDE: Move["views"] = { trois: [.95, .22, .5] }, FLOOR: Move["views"] = { trois: [.95, .42, .6], profil: [1, .12, 0], face: [.12, .3, 1] };
const LEVER: Move["views"] = { trois: [.95, -.02, .5], profil: [1, .04, 0] };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k, dot: Move["path"] = ["chest", [0, 1.3, .1]];
const FLAT: Arm = { palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [.6, .15, -1], close: 0, lift: .1 };
const push = (at: V3, lean: number, ball: V3, heel: number, arm: Arm): Pose => ({ at, pelvis: lean, chest: lean, head: lean - 12, leg: { ball, heel, flat: true, pole: [0, -1, .4] }, arm: { ...FLAT, ...arm } });
const LEGS_UP: Leg = { thigh: [.02, -1, .1], shin: [0, -.42, -.9], flex: 24 }, PULLED = { at: [0, 1.62, -.13] as V3, pelvis: -10, chest: -14, head: -16, arm: { pole: [.75, -1, -.15] as V3, shrug: -4 } };
/** From one pose to the next, each one reached at its own moment. */
const through = (...stops: [number, Pose][]) => (p: number): Pose => {
  const i = Math.max(1, stops.findIndex(([at]) => p <= at)), [from, a] = stops[i - 1], [to, b] = stops[i];
  return blend(a, b, (p - from) / (to - from));
};
const hinged = (a: Pose, b: Omit<Partial<Pose>, "arm"> & { arm?: Arm }): Pose => ({ ...a, ...b, arm: { ...a.arm, ...b.arm } });
const wall = (g: Gym, z: number) => g.box([0, 1.1, z], [1.3, 2.2, .08], g.post(0), 0, .01);

/** Face up under the bar, straight arms: the shoulders are `behind` metres behind the bar. */
const frontLever = (behind: number, leg: Leg, more: Partial<Pose> = {}): Pose => ({ at: [0, BAR - Math.sqrt(.585 ** 2 - behind ** 2), .514 - behind], pelvis: -90, chest: -90, head: -80, leg, arm: { ...OVERHAND, grip: [.26, BAR, 0], pole: [.4, -1, .2], lift: .1, retract: -6 }, ...more });
/** Face down under the bar, arms behind the back. */
const backLever = (ahead: number, leg: Leg, more: Partial<Pose> = {}): Pose => ({ at: [0, BAR - Math.sqrt(.575 ** 2 - ahead ** 2), ahead - .514], pelvis: 90, chest: 90, head: 80, leg, arm: { grip: [.24, BAR, 0], palm: [0, .2, -1], axis: [1, 0, 0], pole: [.5, 0, 1], lift: 0, retract: -14, swing: 80 }, ...more });
/** Straight arms on two low bars, the body carried in front of the hands. */
const LOW = .17, lowBars = (g: Gym) => { g.floorMat(-.1, 2.1); g.pair((s) => { g.tube([s * .22, LOW, -.17], [s * .22, LOW, .17], .019); g.grip([s * .22, LOW, 0], .2); for (const z of [-.13, .13]) { g.box([s * .22, LOW / 2, z], [.035, LOW, .035]); g.box([s * .22, .024, z], [.2, .02, .05]); } }); };
const planche = (ahead: number, leg: Leg, more: Partial<Pose> = {}, reach = .56): Pose => ({ at: [0, LOW + Math.sqrt(reach ** 2 - ahead ** 2), ahead - .514], pelvis: 89, chest: 90, head: 76, leg, arm: { grip: [.22, LOW, 0], palm: [0, -1, 0], thumb: [0, 0, 1], swing: 88, pole: [.2, .1, -1], retract: 10, lift: 0 }, ...more });
const OVER_TUCK: Leg = { thigh: [.05, 1, -.4], shin: [0, -.25, 1], flex: 30 }, UNDER_TUCK: Leg = { thigh: [.05, -.8, .7], shin: [0, .02, -1], flex: 34 };
const mat = (g: Gym) => { g.floorMat(-.1, 2.1); };

const PISTOL = squat({ palm: [-1, 0, 0] }, [0, 1.25, .12], () => {}, { depth: .4, shin: 37, stance: .075, yaw: 4 });
const POST = .05;

const CALI: Record<string, Move> = {
  // ================= Push =================
  "wall-push-up": move(
    { ...push([0, .835, -.255], 18, [.1, .02, -.52], 20, { grip: [.24, 1.285, .465], palm: [0, 0, 1], thumb: [-1, 0, 0], pole: [.7, -1, -.4] }), head: 10 }, { at: [0, .752, -.08], pelvis: 31, chest: 31, head: 12, leg: { heel: 35 } },
    (g) => { wall(g, .54); g.floorMat(-.35, .9); }, { path: dot, views: { trois: [-.8, .25, -.55], profil: [-1, .1, 0] } }),
  "pseudo-planche-push-up": move(
    push([0, .395, -.04], 75, [.09, .02, -.8], 74, { grip: [.25, .035, .22], thumb: [-.15, 0, 1], pole: [.05, .2, -1], retract: 8 }), { at: [0, .215, -.02], pelvis: 87, chest: 87, head: 74, leg: { heel: 80 } }, mat, { path: dot, views: FLOOR }),
  "archer-push-up": move(
    push([0, .345, -.05], 72, [.13, .02, -.8], 72, { grip: [.46, .035, .42], pole: [.7, .2, -1], thumb: [-1, 0, .5] }), { at: [.15, .215, -.012], pelvis: 85, chest: 85, head: 73 }, mat, { path: dot, views: { ...FLOOR, trois: [.55, .45, .95] } }),
  // ================= Pull =================
  "scapular-pull-up": move(hanging(OVERHAND, { leg: LEGS_UP }), { at: [0, 1.195, -.055], pelvis: -7, chest: -10, head: -10, arm: { shrug: -14, retract: -14 } }, pullupRig, { path: dot, views: HANG_VIEWS }),
  "assisted-pull-up": move(
    hanging(OVERHAND, { leg: { thigh: [.01, -1, .16], shin: [-.02, -1, -.06], flex: 12 } }), PULLED,
    (g) => { pullupRig(g); for (const s of [-1, 1]) { const band = g.link(.011, "seam"); g.each((J) => { const foot = J.move("footL", [.1, .012, .02]).lerp(J.move("footR", [-.1, .012, .02]), .5); g.span(band, foot.clone().setX(s * .1), foot.clone().set(s * .035, BAR, 0)); }); } const under = g.link(.011, "seam"); g.each((J) => { const foot = J.move("footL", [.1, .012, .02]); g.span(under, foot.clone().setX(-.1), foot.clone().setX(.1)); }); },
    { path: dot, views: HANG_VIEWS }),
  "negative-pull-up": move(
    hinged(hanging(OVERHAND), { ...PULLED, arm: PULLED.arm }), { at: [0, 1.135, -.03], pelvis: -2, chest: -2, head: -6, arm: { ...OVERHAND, shrug: 9 } }, (g) => { pullupRig(g); g.box([0, .2, .5], [.5, .4, .36], "rubber", 0, .015); g.box([0, .385, .5], [.503, .012, .363], "seam", 0, .003); }, { path: dot, views: HANG_VIEWS }),
  "archer-pull-up": move(
    hanging({ ...OVERHAND, grip: [.5, BAR, 0], pole: [1, -.4, .1] }, { at: [0, 1.225, -.03] }), { at: [.222, 1.6, -.11], pelvis: -8, chest: -12, head: -14, arm: { pole: [1, -1, -.1], shrug: 0 } }, pullupRig, { path: dot, views: HANG_VIEWS }),
  "l-sit-pull-up": move(hanging(OVERHAND, { pelvis: -14, leg: { thigh: [.03, .02, 1], shin: [0, .04, 1], flex: 28 } }), { ...PULLED, pelvis: -20 }, pullupRig, { path: dot, views: { trois: [.8, .1, .75] } }),
  "muscle-up-progression": {
    pose: through(...([
      [0, hanging({ ...OVERHAND, grip: [.27, BAR, 0] }, { at: [0, 1.14, -.05] })],
      [.42, hanging({ ...OVERHAND, grip: [.27, BAR, 0], pole: [.55, -1, -.35], shrug: -4 }, { at: [0, 1.71, -.3], pelvis: -14, chest: -20, head: -10 })],
      [.6, hanging({ grip: [.27, BAR, 0], palm: [0, -.8, .6], axis: [1, 0, 0], pole: [.4, .1, -1], swing: 80, shrug: 4 }, { at: [0, 1.93, -.27], pelvis: 16, chest: 32, head: 16 })],
      [1, hanging({ grip: [.27, BAR, 0], palm: [0, -1, .15], axis: [1, 0, 0], pole: [.16, .12, -1], swing: 88, shrug: -3, lift: 0 }, { at: [0, 2.365, -.11], pelvis: 6, chest: 10, head: 8 })],
    ] as [number, Pose][]).map(([at, pose]): [number, Pose] => [at, { ...pose, arm: { ...pose.arm, thumb: [-1, 0, 0] } }])),
    gear: pullupRig, path: dot, views: { trois: [.95, .1, .35], profil: [1, .06, 0] },
  },
  // ================= Legs =================
  "calf-raise": move(
    { ...standing(IDLE), at: [0, .945, 0], leg: { ball: [.1, .14, .08], heel: -20, flat: true, yaw: 4, pole: [.05, 0, 1] } }, { at: [0, 1.045, .02], leg: { heel: 40 } }, (g) => { g.box([0, .06, .12], [.6, .12, .2], "rubber"); }, { path: ["footL", [.086, .02, -.09]], views: { trois: [-.7, .1, -.8], profil: [-1, .05, 0], dos: [0, .1, -1] } }),
  "assisted-pistol-squat": {
    ...PISTOL,
    pose: (p) => {
      const body = PISTOL.pose(p), y = lerp(1.2, .88, p), hold = { palm: [-1, 0, 0] as V3, axis: [0, 1, 0] as V3, pole: [.5, -1, -.2] as V3, lift: .1 }, k = smooth(clamp(p * 1.4));
      return { ...body, arm: { ...hold, grip: [POST + .01, y, .43] }, armR: { ...hold, grip: [-POST + .01, y - .1, .43] }, legR: { thigh: [.08, lerp(-.92, .06, k), lerp(.4, 1, p)], shin: [.05, lerp(-.92, .05, k), lerp(.4, 1, p)], flex: 4 } };
    },
    gear: (g) => { g.put(g.barrel(.02, 2.2).rotateZ(Math.PI / 2), "steel", [POST, 1.1, .43]); g.put(g.barrel(.11, .02).rotateZ(Math.PI / 2), "frame", [POST, .012, .43]); }, views: { trois: [.9, .2, .5] },
  },
  // ================= Core =================
  "side-plank": move(
    { at: [0, .35, -.08], pelvis: 74.5, chest: 74.5, head: 78, side: -90, leg: { thigh: [0, -.215, -.96], shin: [0, -.215, -.96], flex: 4 }, legR: { thigh: [0, -.32, -.94], shin: [0, -.32, -.94], flex: 4 }, arm: { up: [.02, -1, .02], fore: [-1, -.04, .12], turn: 84, lift: 0 }, armR: { up: [.05, 1, .02], fore: [.03, 1, 0], palm: [.35, 0, 1], axis: [1, 0, -.35], close: .1, lift: .1 } },
    { at: [0, .362, -.08] }, mat, { views: { trois: [-.8, .35, .75], profil: [-1, .12, 0], face: [-.2, .2, 1], dos: [1, .15, 0] } }),
  "dragon-flag": {
    pose: (p) => { const a = lerp(62, 6, p), leg: V3 = [.02, sin(a), cos(a)]; return { at: [0, .56 + .514 * sin(a), -.36 + .514 * cos(a)], pelvis: -90 - a, chest: -90 - a * .93, head: -84, leg: { thigh: leg, shin: leg, flex: 34 }, arm: { grip: [.15, .45, -.66], palm: [-.6, 0, 1], axis: [0, 1, .2], pole: [.6, 1, -.2], lift: .25, swing: 80 } }; },
    gear: (g) => { g.pressBench(BENCH, false); }, path: ["footL", [.09, .05, .05]], views: { trois: [.9, .35, .55], profil: [1, .1, 0] },
  },
  // ================= Skills =================
  "wall-handstand-hold": move(
    { at: [0, 1.165, .03], pelvis: 176, chest: 180, head: 172, leg: { thigh: [.02, 1, .16], shin: [0, 1, .06], flex: 40 }, arm: { ...FLAT, grip: [.21, .035, -.05], thumb: [-1, 0, .2], pole: [.8, .1, -.7], lift: .3 } }, { at: [0, 1.172, .03] },
    (g) => { g.floorMat(-.1, 1.1); wall(g, .33); }, { views: { trois: [-.75, .15, -.8], face: [0, .12, -1], profil: [-1, .08, -.05], dos: [.7, .2, -.8] } }),
  "freestanding-handstand": move(
    { at: [0, 1.168, -.03], pelvis: 179, chest: 179, head: 170, leg: { thigh: [0, 1, -.02], shin: [-.055, 1, 0], flex: 44 }, arm: { ...FLAT, grip: [.21, .035, -.05], thumb: [-1, 0, .2], pole: [.8, .1, -.7], lift: .3 } }, { at: [0, 1.17, -.045], pelvis: 181, chest: 181, leg: { thigh: [0, 1, .02], shin: [-.055, 1, .02] } },
    (g) => { g.floorMat(-.05, 1.3); }, { views: { trois: [-.75, .12, -.8], face: [0, .08, -1], profil: [-1, .06, 0], dos: [0, .08, 1] } }),
  "tuck-l-sit": move(
    { at: [0, 1.22, -.03], pelvis: -10, chest: 4, head: 2, leg: { thigh: [.05, .42, 1], shin: [0, -1, .02], flex: 30 }, arm: { grip: [.28, RAIL, .02], palm: [0, -1, 0], thumb: [0, 0, 1], swing: 88, pole: [.16, .12, -1], lift: 0, shrug: -4 } }, { at: [0, 1.228, -.03], leg: { thigh: [.05, .46, 1] } }, dipRig, { views: { trois: [.85, .25, .7] } }),
  "tuck-front-lever": move(frontLever(.27, OVER_TUCK, { pelvis: -98 }), { ...frontLever(.27, OVER_TUCK), at: [0, frontLever(.265, OVER_TUCK).at[1], .249], pelvis: -97 }, pullupRig, { views: LEVER }),
  "front-lever-progression": move(frontLever(.27, OVER_TUCK, { pelvis: -97 }), frontLever(.4, { thigh: [.02, 0, 1], shin: [0, 0, 1], flex: 40 }), pullupRig, { path: ["footL", [.09, .05, .05]], views: LEVER }),
  "back-lever-progression": move(backLever(.27, UNDER_TUCK, { pelvis: 96 }), backLever(.36, { thigh: [.02, 0, -1], shin: [0, 0, -1], flex: 40 }), pullupRig, { path: ["footL", [.09, .05, .05]], views: LEVER }),
  "tuck-planche": move(planche(.26, UNDER_TUCK, { pelvis: 76, chest: 92 }, .525), planche(.27, UNDER_TUCK, { pelvis: 78, chest: 92 }, .53), lowBars, { views: FLOOR }),
  "planche-progression": move(planche(.26, UNDER_TUCK, { pelvis: 76, chest: 92 }, .525), planche(.37, { thigh: [.02, .03, -1], shin: [0, .05, -1], flex: 40 }), lowBars, { path: ["footL", [.09, .05, .05]], views: FLOOR }),
  // ================= Mobility =================
  "wrist-mobility": move(quadruped({ at: [0, .434, -.29], pelvis: 72, chest: 72, head: 62, arm: { grip: [.19, .035, .34] }, leg: { ...KNEEL, thigh: [.05, -1, .38] }, legR: { ...KNEEL, thigh: [.05, -1, .38] } }), { at: [0, .456, -.07], pelvis: 77, chest: 77, head: 64, leg: { thigh: [.05, -1, -.17] }, legR: { thigh: [.05, -1, -.17] } }, (g) => { g.floorMat(0, 1.7); }, { path: dot, views: { trois: [.95, .35, .5], profil: [1, .12, 0] } }),
  "shoulder-mobility": {
    pose: (p) => { const a = lerp(14, 206, p), way: V3 = [.72, -cos(a), sin(a)]; return standing({ up: way, fore: way, palm: [0, -sin(a), -cos(a)], axis: [1, 0, 0], pole: [0, sin(a), cos(a)], lift: .3 }, { chest: lerp(1, 3, p) }); },
    gear: (g) => { const stick = g.link(.012, "seam"); g.each((J) => { const out = J.gL.clone().sub(J.gR).setLength(.12); g.span(stick, J.gR.clone().sub(out), J.gL.clone().add(out)); }); }, path: "gL", views: { trois: [.75, .25, .8] },
  },
  "hip-mobility": {
    pose: (p) => { const a = lerp(4, 40, p), up = smooth(p); return { at: [0, .058 + LENGTHS.thigh * cos(a), -.24 + LENGTHS.thigh * sin(a)], pelvis: -4 * p, chest: lerp(2, -7, p), head: lerp(2, -6, p), leg: { ankle: [.12, .063, .36], yaw: 4, pole: [.14, 1, 1] }, legR: { thigh: [.02, -cos(a), -sin(a)], shin: [0, -.02, -1], flex: 62 }, arm: { up: swing(lerp(40, 172, up), .16), fore: swing(lerp(60, 178, up), .02), palm: [-1, 0, 0], axis: [0, -sin(lerp(50, 175, up)), -cos(lerp(50, 175, up))], close: .1, lift: .3 } }; },
    gear: (g) => { g.floorMat(0, 1.7); }, path: ["pelvis", [0, .9, .1]], views: SIDE,
  },
};

export const CALI_MOVES: Record<string, Move> = {
  "bodyweight-squat": squat({ up: [.04, .02, 1], fore: [-.1, .05, 1], palm: [0, -1, 0], axis: [1, 0, 0], close: .1, lift: .2 }, [0, 1.25, .1], () => {}, { depth: .405, shin: 36 }, { path: ["pelvis", [0, .9, .1]], views: { trois: [.8, .2, .75] } }),
  ...Object.fromEntries(Object.entries(CALI).map(([key, value]) => [`calisthenics-${key}`, value])),
};
