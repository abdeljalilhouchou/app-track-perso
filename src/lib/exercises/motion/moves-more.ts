/**
 * The variants, upper body: chest, back, shoulders and arms. Same writing as moves.ts, which gathers them;
 * the lower body and the core are in moves-lower.ts.
 */
import { Vector3 } from "three";
import { spot, type Gym } from "./gym";
import type { Arm, Leg, Pose, V3 } from "./rig";
import {
  BACK_FOOT, BAR, BENCH, CURL_DISCS, DECLINE, FLOOR_LEGS, FRONT_FOOT, IDLE, INCLINE, LYING_VIEWS, ON_FLOOR, OVERHAND, PRONE, benchAcross, bent, chestPad, clamp, curl, declineBench, flatPad, hanging, inclined, landmine, latTower, levers, lying, move, preacher, prone, pullupRig, pushdown, ropeTo, rowBench, seated, smith, smooth, standing, swing, veeHandle, type Move,
} from "./stances";

const NEUTRAL: Arm = { palm: [-1, 0, 0], axis: [0, 0, 1] }, UNDER: Arm = { palm: [0, 0, 1], axis: [1, 0, 0] }, OVER: Arm = { palm: [0, 0, -1], axis: [1, 0, 0] };
/** Feet one in front of the other, to resist a cable. */
const split = (arm: Arm, more: Partial<Pose> = {}): Pose => ({ ...standing(arm), at: [0, .84, -.06], leg: FRONT_FOOT, legR: BACK_FOOT, ...more });
const LEGS_UP: Leg = { thigh: [.02, -1, .1], shin: [0, -.42, -.9], flex: 24 };
/** Hands on something, body straight: from the elevation of the legs, and the lean of the trunk. */
const plank = (at: V3, lean: number, ball: V3, heel: number, arm: Arm): Pose => ({ at, pelvis: lean, chest: lean, head: lean - 12, leg: { ball, heel, flat: true, pole: [0, -1, .4] }, arm: { palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [.6, .15, -1], close: 0, lift: .1, ...arm } });
const PLANK_VIEWS: Move["views"] = { trois: [.95, .42, .6], profil: [1, .12, 0], face: [.12, .3, 1] };
const BEHIND: Move["views"] = { trois: [-.75, .35, -.7] }, HANG_VIEWS: Move["views"] = { trois: [-.6, .12, -.9], dos: [0, .08, -1] };
const twoTowers = (g: Gym, x: number, z: number, pulley: number, crossed = false) => g.pair((s) => g.cable(g.tower({ x: s * x, z, pulley, toward: [-s, 0, 0] }), s > 0 !== crossed ? "gL" : "gR"));
const UPRIGHT = { pelvis: -8, chest: -10, head: -4 }, uprightBench = (g: Gym) => g.adjustableBench([0, .56, 0], -10);
/** A raise of both arms: hanging, then `up`. */
const raised = (start: Pose, up: V3, fore: V3, palm: V3, gear: Move["gear"], more: Partial<Move> = {}) => move(start, { arm: { up, fore, palm } }, gear, { path: "gL", ...more });
/** One arm after the other: how much each is bent at p. */
const turns = (p: number) => [smooth(clamp(1 - 2 * p)), smooth(clamp(2 * p - 1))] as const;
const between = (a: V3, b: V3, k: number): V3 => { const q = new Vector3(...a).normalize(), r = new Vector3(...b).normalize(), t = q.angleTo(r), s = Math.sin(t) || 1; return q.multiplyScalar(Math.sin((1 - k) * t) / s).addScaledVector(r, Math.sin(k * t) / s).toArray() as V3; };

export const MORE_MOVES: Record<string, Move> = {
  // ================= Chest =================
  "strength-developpe-decline-halteres": move(
    lying({ grip: [.2, 1, -.335], pole: [.62, -.55, .42], palm: [-.25, .15, 1], axis: [1, 0, 0], retract: -8, lift: .12 }, DECLINE), { arm: { grip: [.36, .61, -.25], palm: [0, .15, 1] } },
    (g) => { declineBench(g, false); g.dumbbells(); }, { path: "gL", views: LYING_VIEWS }),
  "strength-developpe-halteres-serres": move(
    lying({ grip: [.075, 1.12, -.29], pole: [.7, -.6, .3], ...NEUTRAL, retract: -4, lift: .1 }), { arm: { grip: [.075, .79, -.21] } },
    (g) => { g.pressBench(BENCH, false); g.dumbbells(); }, { path: "gL", views: LYING_VIEWS }),
  "strength-developpe-assis-machine": move(
    seated({ grip: [.23, 1, .5], pole: [1, -.25, -.1], palm: [0, -1, .1], axis: [1, 0, 0], lift: .1, retract: -4 }, { pelvis: -6, chest: -8 }), { arm: { grip: [.33, .98, .16], retract: -12 } },
    (g) => { g.seat([0, .56, 0]); g.backPad([0, .56, 0], -8, { length: .8, up: .4 }); g.box([0, .95, -.34], [.1, 1.9, .1]); g.box([0, .03, -.05], [.09, .06, .8]); g.box([0, .03, -.38], [.6, .06, .09]); g.box([0, 1.86, -.2], [.92, .07, .1]); g.pair((s) => g.box([s * .42, 1.78, -.2], [.06, .16, .08], g.post(s))); levers(g, [.42, 1.72, -.18], .06); }, { path: "gL", views: { trois: [.75, .3, .85] } }),
  "strength-developpe-couche-smith": move(
    lying({ grip: [.38, 1.045, -.19], pole: [.62, -.55, .42], palm: [0, .25, 1], axis: [1, 0, 0], retract: -10, lift: .12 }), { arm: { grip: [.38, .645, -.19] } },
    (g) => { g.pressBench(BENCH, false); smith(g, -.19); g.barbell(); }, { path: "mid", views: LYING_VIEWS }),
  "strength-developpe-incline-smith": move(
    inclined({ grip: [.36, 1.39, -.19], pole: [.6, -.8, .2], palm: [0, .1, 1], axis: [1, 0, 0], retract: -10, lift: .12 }), { arm: { grip: [.36, .925, -.19] } },
    (g) => { g.adjustableBench(INCLINE.at, INCLINE.chest); smith(g, -.19); g.barbell(); }, { path: "mid" }),
  "strength-ecarte-incline-halteres": move(
    inclined({ up: [.33, 1, .06], fore: [-.24, 1, 0], palm: [-1, .1, 0], axis: [0, 0, 1], retract: -8, lift: .1 }), { arm: { up: [1, -.12, .1], fore: [.9, .5, .1], palm: [-.35, 1, 0] } },
    (g) => { g.adjustableBench(INCLINE.at, INCLINE.chest); g.dumbbells(); }, { path: "gL", views: { trois: [.6, .5, .9], face: [0, .5, 1] } }),
  "strength-ecarte-poulie-haute": move(
    split({ up: [1, .22, -.12], fore: [.86, .4, .4], palm: [-.4, -.5, .8], axis: [0, 1, .3], lift: .3 }, { pelvis: 12, chest: 18, head: 10 }), { arm: { up: [.36, -.86, .5], fore: [-.62, -.62, .5], palm: [-1, 0, 0], axis: [0, 0, 1], lift: 0 } },
    (g) => { twoTowers(g, 1.25, -.1, 2.1); g.handles(); }, { path: "gL", views: { trois: [.45, .3, 1] } }),
  "strength-ecarte-poulie-basse": move(
    split({ up: [.62, -.8, -.16], fore: [.52, -.72, .3], palm: [0, .2, 1], axis: [.7, .7, 0], lift: .1 }, { pelvis: 4, chest: 4 }), { arm: { up: [.3, -.12, .95], fore: [-.6, .36, .8], palm: [-.6, .8, 0], axis: [.8, .6, .3], lift: .2 } },
    (g) => { twoTowers(g, 1.25, -.16, .14); g.handles(); }, { path: "gL", views: { trois: [.45, .3, 1] } }),
  "strength-developpe-debout-poulie": move(
    split({ grip: [.22, 1.2, .58], pole: [1, -.4, -.2], palm: [0, -1, .1], axis: [1, 0, 0], lift: .1 }, { pelvis: 10, chest: 14, head: 6 }), { arm: { grip: [.34, 1.14, .21], retract: -12 } },
    (g) => { twoTowers(g, .62, -.95, 1.25); g.handles(); }, { path: "gL", views: { trois: [.75, .3, .85] } }),
  "strength-pompes-inclinees": {
    ...move(plank([0, .636, -.305], 44, [.09, .02, -.9], 54, { grip: [.25, .473, .36], pole: [.7, -.2, -1] }), { at: [0, .43, -.147], pelvis: 61, chest: 61, head: 49, leg: { heel: 70 } }, (g) => { benchAcross(g, .4); g.box([0, .008, -.75], [.6, .016, .5], "mat", 0, .006); }, { path: ["chest", [0, 1.3, .1]], views: PLANK_VIEWS }),
  },
  "strength-pompes-declinees": move(
    plank([0, .535, .05], 83, [.09, .457, -.79], 92, { grip: [.25, .035, .53] }), { at: [0, .34, .06], pelvis: 98, chest: 98, head: 86, leg: { heel: 106 } },
    (g) => { g.floorMat(.3, 1.3); benchAcross(g, -.84); }, { path: ["chest", [0, 1.3, .1]], views: PLANK_VIEWS }),
  "strength-pompes-prise-large": move(
    plank([0, .365, -.05], 71, [.09, .02, -.805], 72, { grip: [.42, .035, .43], pole: [1, .1, -.4], thumb: [-1, 0, .3] }), { at: [0, .215, -.03], pelvis: 86, chest: 86, head: 74 },
    (g) => { g.floorMat(-.15, 2.1); }, { path: ["chest", [0, 1.3, .1]], views: PLANK_VIEWS }),
  "strength-pompes-diamant": move(
    plank([0, .425, -.05], 69, [.09, .02, -.805], 72, { grip: [.075, .035, .4], pole: [.7, .1, -1], thumb: [-1, 0, .5] }), { at: [0, .235, -.03], pelvis: 85, chest: 85, head: 74 },
    (g) => { g.floorMat(-.15, 2.1); }, { path: ["chest", [0, 1.3, .1]], views: PLANK_VIEWS }),
  "strength-developpe-au-sol-barre": move(
    { ...ON_FLOOR, leg: FLOOR_LEGS, arm: { grip: [.36, .655, -.45], pole: [.75, -.55, .4], palm: [0, .25, 1], axis: [1, 0, 0], retract: -8, lift: .1 } }, { arm: { grip: [.36, .4, -.36] } },
    (g) => { g.floorMat(-.05, 1.9); g.barbell([["red", .225, .034]]); }, { path: "mid", views: LYING_VIEWS }),
  "strength-developpe-au-sol-halteres": move(
    { ...ON_FLOOR, leg: FLOOR_LEGS, arm: { grip: [.2, .715, -.45], pole: [.75, -.55, .4], palm: [-.25, .15, 1], axis: [1, 0, 0], retract: -8, lift: .1 } }, { arm: { grip: [.37, .4, -.36], palm: [0, .15, 1] } },
    (g) => { g.floorMat(-.05, 1.9); g.dumbbells(); }, { path: "gL", views: LYING_VIEWS }),

  // ================= Back =================
  "strength-tractions-supination": move(
    hanging({ grip: [.19, BAR, 0], ...UNDER, palm: [0, 0, -1], pole: [.15, -.4, 1] }), { at: [0, 1.63, -.13], pelvis: -10, chest: -14, head: -16, arm: { pole: [.3, -1, .45], shrug: -4 } }, pullupRig, { path: ["chest", [0, 1.3, .1]], views: { trois: [.6, .1, .9], dos: [0, .08, -1] } }),
  "strength-tractions-prise-large": move(
    hanging({ ...OVERHAND, grip: [.52, BAR, 0], pole: [1, -.3, .1] }, { at: [0, 1.245, -.03] }), { at: [0, 1.6, -.13], pelvis: -10, chest: -14, head: -16, arm: { pole: [1, -1, -.1], shrug: -4 } }, pullupRig, { path: ["chest", [0, 1.3, .1]], views: HANG_VIEWS }),
  "strength-rowing-inverse": move(
    { at: [0, .267, .046], pelvis: -75, chest: -75, head: -62, leg: { ankle: [.09, .075, .814], heel: -66, yaw: 4, pole: [.05, 1, .3] }, arm: { grip: [.33, .93, -.17], palm: [0, 0, 1], axis: [1, 0, 0], pole: [.8, -.6, .1], lift: .05, retract: 4 } }, { at: [0, .53, .165], pelvis: -54, chest: -54, head: -44, arm: { retract: -16 } },
    (g) => {
      g.put(g.barrel(.016, 1.4), "knurl", [0, .93, -.17]); g.pair((s) => { g.box([s * .72, .75, -.17], [.07, 1.5, .07], g.post(s)); g.box([s * .72, .03, -.17], [.09, .06, .9]); g.box([s * .69, .93, -.17], [.05, .09, .1], g.post(s)); }); g.box([0, 1.48, -.17], [1.44, .06, .07]); g.floorMat(.35, 1.4);
    }, { path: ["chest", [0, 1.3, .1]], views: { trois: [.85, .4, .7], profil: [1, .12, 0], face: [.1, .6, 1] } }),
  "strength-rowing-t-bar": move(
    bent(50, { grip: [.055, .52, .24], ...NEUTRAL, pole: [.4, .2, -1], lift: .08 }), { arm: { grip: [.055, .83, .13], retract: -16 } },
    (g) => {
      landmine(g, [0, .06, -1.15], "mid", .46, [["red", .16, .034], ["red", .16, .034], ["red", .16, .034]]); g.handles();
      for (const s of ["L", "R"] as const) for (const k of [-1, 1]) { const rod = g.link(.008, "steel"); g.each((J) => g.span(rod, J[`g${s}`].clone().add(new Vector3(0, 0, k * .05)), spot(J, "mid").add(new Vector3(0, -.03, k * .05)))); }
    }, { path: "mid", views: BEHIND }),
  "strength-rowing-pendlay": move(
    bent(84, { grip: [.31, .235, .33], ...OVER, pole: [.6, .3, -1], lift: .05 }, [0, .79, -.18]), { arm: { grip: [.31, .655, .22], retract: -16 } },
    (g) => { g.barbell([["red", .225, .034]]); }, { path: "mid", views: BEHIND }),
  "strength-rowing-barre-supination": move(
    bent(46, { grip: [.22, .565, .22], palm: [0, 0, 1], axis: [1, 0, 0], pole: [.25, .2, -1], lift: .08 }), { arm: { grip: [.22, .86, .115], retract: -16 } }, (g) => { g.barbell(); }, { path: "mid", views: BEHIND }),
  "strength-rowing-halteres-buste-penche": move(
    bent(60, { grip: [.2, .46, .29], ...NEUTRAL, pole: [.45, .2, -1], lift: .08 }), { arm: { grip: [.24, .8, .08], retract: -16 } }, (g) => { g.dumbbells(); }, { path: "gL", views: BEHIND }),
  "strength-rowing-poitrine-appuyee": move(
    prone({ grip: [.21, .48, .27], ...NEUTRAL, pole: [.5, .2, -1], lift: .05, retract: 2 }), { arm: { grip: [.25, .82, .12], retract: -16 } }, (g) => { chestPad(g, PRONE.at, PRONE.chest); g.dumbbells(); }, { path: "gL", views: BEHIND }),
  "strength-renegade-row": move(
    { ...plank([0, .47, -.06], 66, [.2, .02, -.805], 70, { grip: [.2, .11, .43], palm: [-1, 0, 0], axis: [0, 0, 1], close: 1, pole: [.6, .15, -1], thumb: undefined }), armR: { grip: [.2, .11, .43], ...NEUTRAL, pole: [.4, .4, -1], swing: 88, close: 1, lift: .1 } }, { twist: -6, armR: { grip: [.22, .45, .2], retract: -14 } },
    (g) => { g.floorMat(-.15, 2.1); g.dumbbells(); }, { path: "gR", views: { trois: [-.95, .42, .6], profil: [-1, .12, 0], face: [-.12, .3, 1] } }),
  "strength-tirage-vertical-prise-serree": move(
    seated({ grip: [.05, 1.72, .12], ...NEUTRAL, pole: [.5, -.6, .5], shrug: 7 }, { pelvis: -6, chest: -8, head: -10 }), { pelvis: -14, chest: -22, head: -16, arm: { grip: [.05, 1.18, .16], pole: [.5, -1, .1], shrug: -4 } },
    (g) => { latTower(g, .13); veeHandle(g, null, [0, .13, 0]); }, { path: "mid", views: { trois: [-.7, .22, -.85] } }),
  "strength-tirage-vertical-supination": move(
    seated({ grip: [.17, 1.72, .11], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.2, -.4, 1], shrug: 7 }, { pelvis: -6, chest: -8, head: -10 }), { pelvis: -12, chest: -18, head: -14, arm: { grip: [.17, 1.17, .115], pole: [.3, -1, .2], shrug: -4 } },
    (g) => { latTower(g); g.cableBar(.6); }, { path: "mid", views: { trois: [-.7, .22, -.85] } }),
  "strength-tirage-horizontal-prise-large": move(
    { at: [0, .43, 0], pelvis: 6, chest: 14, head: 6, leg: { ankle: [.13, .39, .7], yaw: 6, heel: -72, pole: [.1, 1, .2] }, arm: { grip: [.36, .84, .6], palm: [0, -1, -.2], axis: [1, 0, 0], pole: [.8, .1, -.6], lift: .08, retract: 0 } }, { pelvis: -2, chest: -6, head: 0, arm: { grip: [.36, .8, .16], retract: -18 } },
    (g) => { rowBench(g); g.cable(g.tower({ z: 1.16, pulley: .86, height: 1.7 }), "mid"); g.cableBar(1); }, { path: "mid", views: { trois: [-.8, .35, -.65] } }),
  "strength-rowing-unilateral-poulie": move(
    split(IDLE, { at: [0, .8, -.12], pelvis: 14, chest: 20, head: 8, leg: { ...FRONT_FOOT, ankle: [.12, .063, .16] }, legR: { ...BACK_FOOT, ankle: [.12, .063, -.3] }, armR: { grip: [.13, 1.03, .55], palm: [-1, 0, 0], axis: [0, 1, .1], pole: [.3, -.5, -1], lift: .1, retract: 2 } }), { twist: -8, chest: 16, armR: { grip: [.2, .98, .14], retract: -18 } },
    (g) => { g.cable(g.tower({ x: -.12, z: 1.35, pulley: 1.02 }), "gR"); g.handles(["R"]); }, { path: "gR", views: { trois: [-.8, .3, -.6], profil: [-1, .12, 0] } }),
  "strength-superman": move(
    { at: [0, .125, -.05], pelvis: 90, chest: 89, head: 80, leg: { thigh: [.05, -.03, -1], shin: [0, -.03, -1], flex: 70 }, arm: { up: [.12, -.12, 1], fore: [0, -.1, 1], palm: [0, -1, 0], axis: [1, 0, 0], close: 0, lift: .2 } }, { pelvis: 86, chest: 70, head: 58, leg: { thigh: [.05, .26, -1], shin: [0, .22, -1] }, arm: { up: [.12, .2, 1], fore: [0, .16, 1] } },
    (g) => { g.floorMat(.05, 2.3); }, { path: ["chest", [0, 1.4, .1]], views: { trois: [.9, .42, .65], profil: [1, .1, 0] } }),

  // ================= Shoulders =================
  "strength-shrugs-barre": move(
    standing({ up: [.08, -1, .2], fore: [.02, -1, .46], ...OVER, shrug: -4, lift: 0 }), { arm: { shrug: 26 } }, (g) => { g.barbell([["red", .225, .034], ["red", .225, .034]]); }, { path: "mid", views: { trois: [-.7, .2, -.75] } }),
  "strength-developpe-militaire-assis": move(
    seated({ grip: [.27, 1.105, .115], pole: [.5, -1, .25], palm: [0, .25, 1], axis: [1, 0, 0], lift: .1 }, { ...UPRIGHT, head: -10 }), { arm: { grip: [.27, 1.665, -.04], pole: [.8, -.2, .3], lift: .3 }, head: 0 },
    (g) => { uprightBench(g); g.uprights(-.5, .5, 1.3); g.barbell(); }, { path: "mid" }),
  "strength-developpe-epaules-machine": move(
    seated({ grip: [.3, 1.14, .07], pole: [.6, -1, .1], palm: [0, .1, 1], axis: [1, 0, 0], lift: .15 }, UPRIGHT), { arm: { grip: [.26, 1.63, 0], pole: [.9, -.2, .2], lift: .3 } },
    (g) => { g.seat([0, .56, 0]); g.backPad([0, .56, 0], -10, { length: .8, up: .4 }); g.box([0, .8, -.4], [.1, 1.6, .1]); g.box([0, .03, -.05], [.09, .06, .85]); g.box([0, .03, -.42], [.6, .06, .09]); g.box([0, 1.2, -.42], [.86, .07, .1]); levers(g, [.42, 1.2, -.4], .06); }, { path: "gL" }),
  "strength-developpe-epaules-smith": move(
    seated({ grip: [.31, 1.12, .12], pole: [.6, -1, .1], palm: [0, .1, 1], axis: [1, 0, 0], lift: .12 }, { ...UPRIGHT, head: -8 }), { arm: { grip: [.31, 1.6, .12], pole: [.9, -.2, .2], lift: .3 } },
    (g) => { uprightBench(g); smith(g, .12); g.barbell(); }, { path: "mid" }),
  "strength-push-press": {
    pose: (p) => {
      const dip = Math.sin(Math.PI * clamp(p / .36)) * .11, k = smooth(clamp((p - .2) / .8)), a: V3 = [.27, 1.405, .115], b: V3 = [.27, 1.985, -.03];
      return { ...standing({ grip: a.map((v, i) => v + (b[i] - v) * k - (i === 1 ? dip * (1 - k) : 0)) as V3, pole: between([.45, -1, .3], [.8, -.2, .3], k), palm: [0, .25, 1], axis: [1, 0, 0], lift: .1 + .2 * k }), at: [0, .861 - dip, -.02 - dip * .25], chest: -4 + 4 * k, head: -10 + 13 * k, leg: { ankle: [.13, .063, -.02], yaw: 12, pole: [.25, 0, 1] } };
    }, gear: (g) => { g.barbell(); }, path: "mid",
  },
  "strength-developpe-halteres-debout": move(
    standing({ grip: [.33, 1.475, .03], pole: [.7, -1, .2], palm: [0, .1, 1], axis: [1, 0, 0], lift: .18 }), { arm: { grip: [.215, 1.965, -.01], palm: [-.2, .1, 1], pole: [.9, -.2, .2], lift: .3 } }, (g) => { g.dumbbells(); }, { path: "gL" }),
  "strength-landmine-press": move(
    split({ grip: [.14, 1.33, .24], pole: [.4, -1, -.1], palm: [-1, .1, .1], axis: [0, -.7, .7], lift: .1 }, { pelvis: 8, chest: 10, head: 4, armR: IDLE, leg: { ...BACK_FOOT }, legR: { ...FRONT_FOOT } }), { chest: 14, pelvis: 11, arm: { grip: [.06, 1.62, .55], pole: [.8, -.4, 0], lift: .3 } },
    (g) => { landmine(g, [0, .06, 1.75], "gL", -.22, [["red", .2, .034]]); }, { path: "gL", views: { trois: [.95, .25, .35] } }),
  "strength-pompes-piquees": move(
    { at: [0, .85, 0], pelvis: 120, chest: 126, head: 122, leg: { ball: [.1, .02, -.3], heel: 34, flat: true, pole: [0, -.2, 1] }, arm: { grip: [.24, .035, .75], palm: [0, -1, 0], thumb: [-1, 0, .2], swing: 88, pole: [.7, .4, -1], close: 0, lift: .3 } }, { at: [0, .73, .17], pelvis: 134, chest: 141, head: 128, leg: { heel: 50 } },
    (g) => { g.floorMat(.3, 1.7); }, { path: ["chest", [0, 1.4, 0]], views: { trois: [.95, .32, .5], profil: [1, .1, 0] } }),
  "strength-pompes-en-equilibre": move(
    { at: [0, 1.165, .03], pelvis: 176, chest: 180, head: 172, leg: { thigh: [.02, 1, .16], shin: [0, 1, .06], flex: 40 }, arm: { grip: [.24, .035, -.05], palm: [0, -1, 0], thumb: [-1, 0, .2], swing: 88, pole: [.8, .1, -.7], close: 0, lift: .3 } }, { at: [0, .905, .06], chest: 180, head: 166 },
    (g) => { g.floorMat(-.1, 1.1); g.box([0, 1.1, .33], [1.3, 2.2, .08], g.post(0), 0, .01); }, { path: ["chest", [0, 1.4, 0]], views: { trois: [-.75, .15, -.8], face: [0, .12, -1], profil: [-1, .08, -.05], dos: [.7, .2, -.8] } }),
  "strength-elevations-laterales-poulie": raised(
    { ...standing({ up: [-.02, -1, .16], fore: [-.24, -1, .2], ...NEUTRAL, palm: [-1, 0, -.2], lift: .2 }), armR: IDLE }, [1, -.04, .14], [1, -.1, .3], [0, -1, 0], (g) => { g.cable(g.tower({ x: -.85, z: .2, pulley: .14, toward: [1, 0, 0], height: 1.7 }), "gL"); g.handles(["L"]); }, { views: { trois: [.45, .22, .9] } }),
  "strength-elevations-laterales-assis": raised(
    seated({ up: [.2, -1, .02], fore: [.1, -1, .16], ...NEUTRAL, lift: .2 }, UPRIGHT), [1, -.04, .1], [1, -.1, .28], [0, -1, 0], (g) => { uprightBench(g); g.dumbbells(); }, { views: { trois: [.45, .22, .9] } }),
  "strength-elevations-frontales-poulie": raised(
    standing({ up: [-.06, -1, .2], fore: [-.1, -1, .46], ...OVER, lift: .15 }, { leg: { ankle: [.17, .063, -.02], yaw: 10, pole: [.2, 0, 1] } }), [-.04, 0, 1], [-.1, .04, 1], [0, -1, 0], (g) => { g.cable(g.tower({ z: -.95, pulley: .14, toward: [0, 0, 1], height: 1.7 }), "mid"); g.cableBar(.42); }, { path: "mid" }),
  "strength-elevations-frontales-barre": raised(
    standing({ up: [.04, -1, .2], fore: [0, -1, .46], ...OVER, lift: .15 }), [.02, 0, 1], [-.02, .04, 1], [0, -1, 0], (g) => { g.barbell([["rubber", .11, .03]], { short: true }); }, { path: "mid" }),
  "strength-elevations-frontales-disque": raised(
    standing({ up: [0, -1, .12], fore: [0, -1, .22], palm: [-1, 0, 0], axis: [0, .2, 1], lift: .15 }), [0, .04, 1], [0, .1, 1], [-1, 0, 0], (g) => {
      const plate = g.assembly(); g.put(g.disc(.19, .035), "red", undefined, plate);
      g.each((J) => { const m = spot(J, "mid"), out = m.clone().sub(J.sL.clone().lerp(J.sR, .5)).normalize(); plate.position.copy(m).addScaledVector(out, .02); plate.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), new Vector3(0, out.z, -out.y)); });
    }, { path: "mid" }),
  "strength-rowing-menton-barre": move(
    standing({ grip: [.17, .8, .12], ...OVER, pole: [1, .2, -.1], lift: .1 }), { arm: { grip: [.17, 1.27, .15], pole: [1, .9, -.05], lift: .5, shrug: 8 } }, (g) => { g.barbell([["rubber", .15, .035]]); }, { path: "mid" }),
  "strength-rowing-menton-halteres": move(
    standing({ grip: [.18, .8, .12], ...OVER, pole: [1, .2, -.1], lift: .1 }), { arm: { grip: [.19, 1.26, .16], pole: [1, .9, -.05], lift: .5, shrug: 8 } }, (g) => { g.dumbbells(); }, { path: "gL" }),
  "strength-oiseau-poulie": move(
    standing({ up: [.02, -.04, 1], fore: [-.3, 0, 1], palm: [-1, 0, -.2], axis: [0, 1, 0], lift: .2, retract: 2 }), { arm: { up: [1, -.04, .06], fore: [1, .02, .12], palm: [-.05, 0, 1], retract: -14 } }, (g) => { twoTowers(g, 1.2, .62, 1.5, true); g.handles(); }, { path: "gL", views: { trois: [-.55, .3, -.95] } }),
  "strength-oiseau-machine": move(
    seated({ up: [.12, -.06, 1], fore: [-.06, 0, 1], palm: [-1, 0, 0], axis: [0, 1, 0], lift: .2, retract: 2 }, { pelvis: 4, chest: 6 }), { arm: { up: [1, -.06, .08], fore: [1, 0, .2], palm: [-.1, 0, 1], retract: -14 } },
    (g) => {
      g.seat([0, .56, 0], { ahead: .02 }); g.box([0, 1.0, .215], [.26, .42, .07], "pad", 0, .022); g.box([0, 1, .7], [.1, 2, .1]); g.box([0, 1, .45], [.07, .1, .42]); g.box([0, .03, .3], [.09, .06, 1]); g.box([0, .03, -.2], [.5, .06, .07]); g.box([0, .03, .74], [.5, .06, .09]); g.box([0, 1.98, .35], [.42, .07, .75]); g.handles();
      g.pair((s) => { const across = g.link(.022), down = g.link(.022); g.each((J) => { const h = s > 0 ? J.gL : J.gR, top = h.clone().setY(1.94); g.span(across, top, new Vector3(s * .17, 1.94, .05)); g.span(down, top, h.clone().setY(h.y + .06)); }); });
    }, { path: "gL", views: { trois: [-.6, .35, -.85] } }),
  "strength-oiseau-banc-incline": move(
    prone({ up: [.08, -1, 0], fore: [0, -1, .08], ...NEUTRAL, lift: .05, retract: 0 }), { arm: { up: [1, .1, .1], fore: [1, .04, .22], palm: [0, -1, 0], retract: -12 } }, (g) => { chestPad(g, PRONE.at, PRONE.chest); g.dumbbells(); }, { path: "gL", views: { trois: [-.6, .5, -.75] } }),
  "strength-elevations-en-y": move(
    prone({ up: [.08, -1, 0], fore: [0, -1, .08], ...NEUTRAL, lift: .05, retract: 0 }), { arm: { up: [.55, .62, .75], fore: [.4, .66, .8], palm: [-1, 0, .5], axis: [.3, .7, .7], lift: .3, retract: -8 } }, (g) => { chestPad(g, PRONE.at, PRONE.chest); g.dumbbells(); }, { path: "gL", views: { trois: [-.75, .4, -.7] } }),
  "strength-rotation-externe-poulie": move(
    { ...standing({ up: [.08, -1, .02], fore: [-.62, 0, .78], palm: [-.78, 0, -.62], axis: [0, 1, 0], lift: 0 }), armR: IDLE }, { arm: { fore: [.8, 0, .6], palm: [-.6, 0, .8], retract: -8 } },
    (g) => { g.cable(g.tower({ x: -1, z: .3, pulley: 1.1, toward: [1, 0, 0] }), "gL"); g.handles(["L"]); }, { path: "gL", views: { trois: [.55, .35, .9] } }),

  // ================= Arms: biceps =================
  "strength-curl-concentre": move(
    seated({ up: [.06, -1, -.02], fore: [-.05, -1, .1], turn: 4, wrist: 0, lift: 0 }, { at: [0, .53, -.02], pelvis: 36, chest: 50, head: 44, leg: { ankle: [.3, .063, .36], yaw: 28, pole: [.8, 1, .8] }, armR: { grip: [.28, .52, .36], palm: [0, -1, 0], thumb: [-1, 0, .3], pole: [1, .3, -.4], close: .2, swing: 85, lift: 0 } }), { arm: { fore: [-.3, .84, .5], wrist: 10 } },
    (g) => { flatPad(g, 0, .435, -.02, .5, .34); g.box([0, .19, -.02], [.07, .36, .07]); g.box([0, .025, -.02], [.46, .05, .4]); g.dumbbells(["L"]); }, { path: "gL", views: { trois: [.45, .35, 1] } }),
  "strength-curl-halteres-alterne": {
    pose: (p) => { const [l, r] = turns(p), arm = (k: number): Arm => ({ up: between([.1, -1, -.08], [.1, -1, .06], k), fore: between(swing(12, .05), swing(138, .03), k), turn: 80 - 76 * k, wrist: 12 * k, lift: 0, retract: -4 }); return standing(arm(l), { armR: arm(r), chest: -1 }); },
    gear: (g) => { g.dumbbells(); },
  },
  "strength-curl-marteau-croise": {
    pose: (p) => { const [l, r] = turns(p), arm = (k: number): Arm => ({ up: between([.1, -1, -.06], [.06, -1, .08], k), fore: between(swing(12, .05), [-.46, .72, .52], k), turn: 84, wrist: 0, lift: 0, retract: -4 }); return standing(arm(l), { armR: arm(r), chest: -1 }); },
    gear: (g) => { g.dumbbells(); },
  },
  "strength-curl-halteres-assis": move(
    seated({ up: [.14, -1, -.06], fore: [.06, -1, .16], turn: 70, wrist: 0, lift: 0, retract: -4 }, UPRIGHT), { arm: { up: [.14, -1, .06], fore: swing(138, .05), turn: 4, wrist: 12 } }, (g) => { uprightBench(g); g.dumbbells(); }, { path: "gL" }),
  "strength-curl-araignee": move(
    prone({ up: [.03, -1, .02], fore: [0, -1, .14], turn: 16, wrist: 0, lift: 0 }), { arm: { up: [.03, -1, .05], fore: [0, .5, .86], wrist: 10 } }, (g) => { chestPad(g, PRONE.at, PRONE.chest); g.ezBar(); }, { path: "mid", views: { trois: [.8, .35, .7] } }),
  "strength-curl-poulie-haute": move(
    standing({ up: [1, .04, .1], fore: [1, .1, .12], palm: [0, 1, 0], axis: [0, 0, 1], lift: .2 }), { arm: { up: [1, .06, .06], fore: [-.5, .86, .08], palm: [-.86, -.5, 0] } }, (g) => { twoTowers(g, 1.3, .06, 1.75); g.handles(); }, { path: "gL", views: { trois: [.4, .2, 1] } }),
  "strength-curl-marteau-corde": curl(84, (g) => { ropeTo(g, g.tower({ z: .82, pulley: .14, height: 1.7 }), .16); }, .04),
  "strength-drag-curl": move(
    standing({ up: [.12, -1, -.06], fore: swing(14, .02), turn: 4, wrist: 0, lift: 0, retract: -4 }), { arm: { up: [.12, -.66, -.75], fore: [.02, .5, .87], wrist: 14, retract: -14 } }, (g) => { g.barbell(CURL_DISCS, { short: true }); }, { path: "gL", views: { trois: [.95, .2, .45] } }),
  "strength-curl-pupitre-haltere": move(
    seated({ up: [-.02, -.72, .7], fore: [0, -.5, .86], turn: 6, wrist: 0, lift: 0 }, { pelvis: 10, chest: 16, head: 14, leg: { ankle: [.24, .063, .3], yaw: 20, pole: [.3, 1, 1] }, armR: { up: [-.1, -.72, .7], fore: [-.55, .1, .8], palm: [0, -1, 0], axis: [1, 0, 0], close: .2, lift: 0 } }), { arm: { fore: [0, .97, .1], wrist: 10 } },
    (g) => { preacher(g); g.dumbbells(["L"]); }, { path: "gL" }),
  "strength-curl-inverse-halteres": curl(168, (g) => { g.dumbbells(); }, .1),

  // ================= Arms: triceps =================
  "strength-extension-nuque-corde": move(
    split({ up: [.12, .72, .69], fore: [-.18, .12, -1], turn: 82, lift: .25 }, { at: [0, .8, -.1], pelvis: 24, chest: 34, head: 26, leg: { ...FRONT_FOOT, ankle: [.12, .063, .2] }, legR: { ...BACK_FOOT, ankle: [.12, .063, -.34] } }), { arm: { up: [.1, .68, .74], fore: [-.06, .56, .83] } },
    (g) => { const tower = g.tower({ z: -1.15, pulley: 1.72, toward: [0, 0, 1] }); ropeTo(g, tower, .15); }, { path: "mid", views: { trois: [.95, .25, .35] } }),
  "strength-extension-nuque-barre-ez": move(
    seated({ up: [.05, 1, .03], fore: [-.05, -.5, -.86], turn: 168, lift: .22 }, { pelvis: -4, chest: -5, head: 6 }), { arm: { fore: [-.05, 1, -.02] } }, (g) => { g.adjustableBench([0, .56, 0], -5); g.ezBar(); }, { path: "mid", views: { trois: [.9, .2, .35] } }),
  "strength-barre-au-front-halteres": move(
    lying({ up: [.02, 1, -.16], fore: [0, 1, -.14], turn: 82, lift: .1 }), { arm: { up: [.02, 1, -.24], fore: [0, -.36, -1] } }, (g) => { g.pressBench(BENCH, false); g.dumbbells(); }, { path: "gL", views: LYING_VIEWS }),
  "strength-extension-poulie-unilaterale": (() => {
    const m = pushdown(166, .02, (g) => { g.cable(g.tower({ z: .62, pulley: 2 }), "gL"); g.handles(["L"]); });
    return { ...m, pose: (p: number) => ({ ...m.pose(p), armR: IDLE }), path: "gL" } satisfies Move;
  })(),
  "strength-extension-poulie-prise-inversee": pushdown(4, 0, (g) => { g.cable(g.tower({ z: .62, pulley: 2 }), "mid"); g.cableBar(.5); }),
  "strength-dips-sur-banc": move(
    { at: [0, .445, -.05], pelvis: 0, chest: 2, head: 2, leg: { ankle: [.1, .075, .62], heel: -46, yaw: 6, pole: [.05, 1, .5] }, arm: { grip: [.23, .4725, -.2], palm: [0, -1, 0], thumb: [-1, 0, .3], swing: 88, pole: [.2, 0, -1], close: 0, lift: 0 } }, { at: [0, .27, -.03], pelvis: 2, chest: 6, head: 4, arm: { shrug: 6 } },
    (g) => { benchAcross(g, -.36); }, { path: ["chest", [0, 1.3, .1]], views: { trois: [.9, .28, .55] } }),
  "strength-kickback-poulie-triceps": move(
    { ...bent(58, { up: [.08, .1, -1], fore: [.02, -1, .16], turn: 82, lift: 0 }), leg: { ...FRONT_FOOT, ankle: [.12, .063, .04] }, legR: { ...BACK_FOOT, ankle: [.12, .063, -.2] }, armR: { grip: [.15, .56, .1], palm: [0, -.5, -1], axis: [1, 0, 0], pole: [1, 0, -.3], close: .3, swing: 80, lift: 0 } }, { arm: { up: [.08, .14, -1], fore: [.02, .02, -1] } },
    (g) => { g.cable(g.tower({ x: .2, z: 1.05, pulley: .7, height: 1.7 }), "gL"); g.handles(["L"]); }, { path: "gL", views: { trois: [.9, .3, -.3] } }),
  "strength-extension-nuque-un-bras": move(
    seated({ up: [.12, 1, .02], fore: [-.62, -.6, -.5], turn: 100, lift: .22 }, { pelvis: -4, chest: -5, head: 4, armR: { grip: [.17, .62, .2], palm: [0, -1, 0], axis: [1, 0, 0], pole: [1, 0, -.4], close: .2, swing: 80, lift: 0 } }), { arm: { up: [.08, 1, .02], fore: [-.06, 1, -.02] } },
    (g) => { flatPad(g, 0, .465, 0, .5, .34); g.box([0, .2, 0], [.07, .4, .07]); g.box([0, .025, 0], [.46, .05, .4]); g.dumbbells(["L"]); }, { path: "gL", views: { trois: [.8, .25, -.55] } }),

  // ================= Forearms and carries =================
  "strength-curl-poignets-inverse": move(
    seated({ up: [.02, -.93, -.32], fore: [-.02, -.05, 1], turn: 168, wrist: 44, lift: 0 }, { at: [0, .53, -.04], pelvis: 30, chest: 44, head: 30, leg: { ankle: [.17, .063, .37], yaw: 10, pole: [.12, 1, 1] } }), { arm: { wrist: -42 } },
    (g) => { flatPad(g, 0, .44, -.02, .5, .34); g.box([0, .19, -.02], [.07, .36, .07]); g.box([0, .025, -.02], [.46, .05, .4]); g.barbell([["rubber", .1, .03]], { short: true }); }, { path: "mid", views: { trois: [.75, .5, .7] } }),
  "strength-suspension-a-la-barre": move(hanging(OVERHAND, { leg: LEGS_UP }), { at: [0, 1.14, -.03] }, pullupRig, { views: HANG_VIEWS }),
};
