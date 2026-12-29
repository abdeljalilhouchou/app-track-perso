/** The variants, lower body and core. Same writing as moves.ts, which gathers them; the upper body is in moves-more.ts. */
import { SphereGeometry, TorusGeometry, Vector3 } from "three";
import { spot, type Gym } from "./gym";
import { LENGTHS, type Arm, type Leg, type Pose, type V3 } from "./rig";
import {
  BACK_BAR, BESIDE, CARRY, CROSSED, FLOOR_LEGS, FRONT_BAR, GOBLET, IDLE, ON_BACK, ON_FLOOR, OVERHAND, PRESS, RAIL, SIDE_HANDLES, SQUAT_DISCS, clamp, cos, declineBench, DECLINE, dipRig, flatPad, goblet, hanging, hipMachine, hung, legPress, move, pressLeg, pullupRig, quadruped, ropeTo, sin, smith, smooth, squat, standing, SEAT, type Move,
} from "./stances";

const SIDE: Move["views"] = { trois: [.9, .22, .5] }, FLOOR_VIEWS: Move["views"] = { trois: [.9, .45, .55], profil: [1, .14, 0], face: [.15, .6, 1] }, HINGE: Move["views"] = { trois: [-.85, .3, -.5] };
const mat = (g: Gym) => { g.floorMat(-.05, 1.9); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mix = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const STILL_LEG = { thigh: [.03, .02, 1] as V3, shin: [0, .02, 1] as V3, flex: 14 };
/** The dumbbells hang wider than the thighs. */
const WIDE_CARRY: Arm = { up: [.34, -1, .02], fore: [.12, -1, .1], palm: [-1, 0, 0], axis: [0, 0, 1], lift: 0 };
/** One dumbbell under both hands, between the legs. */
const BETWEEN: Arm = { up: [-.2, -1, .1], fore: [-.26, -1, .06], palm: [-1, 0, 0], axis: [0, 0, 1], close: .5, lift: 0 };
/** Rear foot on its toes. */
const toe = (z: number, heel: number): Leg => ({ ball: [.1, .02, z], heel, flat: true, yaw: 4, pole: [.05, -.3, 1] });
const calfBlock = (g: Gym) => { g.box([0, .06, .12], [.6, .12, .2], "rubber"); };
const HIGH_HEEL: Leg = { ball: [.1, .14, .08], heel: -20, flat: true, yaw: 4, pole: [.05, 0, 1] };
/** Hands behind the head, lying. */
const AT_HEAD: Arm = { in: "head", grip: [.085, 1.6, -.06], pole: [1, .05, .05], palm: [-.6, 0, 1], axis: [0, 1, 0], close: .15, swing: 60, lift: .2 };
/** A kettlebell hanging from both hands. */
function kettlebell(g: Gym, hang: (J: Parameters<Parameters<Gym["each"]>[0]>[0]) => Vector3) {
  const bell = g.assembly(); g.put(new SphereGeometry(.1, 36, 24), "rubber", [0, -.17, 0], bell); g.put(new TorusGeometry(.062, .0165, 14, 36), "steel", [0, -.04, 0], bell); g.put(g.barrel(.055, .02).rotateZ(Math.PI / 2), "rubber", [0, -.262, 0], bell); g.put(g.barrel(.075, .012).rotateZ(Math.PI / 2), "seam", [0, -.16, 0], bell).scale.set(1.36, 1, 1.36);
  g.keep((J) => [spot(J, "mid").addScaledVector(hang(J).normalize(), .28)]);
  g.each((J) => { bell.position.copy(spot(J, "mid")); bell.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), hang(J).normalize()); });
}
const GOBLET_SQUAT = squat(GOBLET, [0, 1.2, .16], goblet, { depth: .42, shin: 37 }, { views: { trois: [.8, .2, .75] } });
const SMITH_SQUAT = squat(ON_BACK, BACK_BAR, (g) => { smith(g, .02); g.barbell(SQUAT_DISCS); });
/** Front squat arms with the bar in the hands, elbows low, ready to press. */
const RACK: Arm = { in: "chest", grip: [.24, 1.43, .13], pole: [.4, -1, .45], palm: [0, .25, 1], axis: [1, 0, 0], lift: .1 };
const THRUSTER = squat(RACK, FRONT_BAR, () => {}, { depth: .42, shin: 37 });
/** Legs of someone who climbs without moving: 0 foot far behind, 1 knee under the chest. */
const climb = (k: number): Leg => ({ ball: [.09, .02 + .1 * k + .05 * Math.sin(Math.PI * k), lerp(-.805, -.2, k)], heel: lerp(72, 92, k), flat: k < .05, pole: [.12 * k, lerp(-1, -.25, smooth(clamp(k * 3))), lerp(.4, 1, smooth(clamp(k * 3)))] });

export const LOWER_MOVES: Record<string, Move> = {
  // ================= Quadriceps =================
  "strength-goblet-squat": GOBLET_SQUAT,
  "strength-squat-halteres": squat(WIDE_CARRY, [0, 1.15, .02], (g) => { g.dumbbells(); }, { depth: .43, shin: 33 }, { views: { trois: [.75, .22, .8] } }),
  "strength-squat-sumo-haltere": squat(BETWEEN, [0, 1.2, .1], (g) => { g.singleDumbbell(() => new Vector3(0, -1, 0)); }, { depth: .5, shin: 18, stance: .33, yaw: 40 }, { path: "mid", views: { trois: [.5, .2, 1], face: [0, .1, 1] } }),
  "strength-squat-smith": SMITH_SQUAT,
  "strength-box-squat": squat(ON_BACK, BACK_BAR, (g) => { g.squatRack(-1.05); g.barbell(SQUAT_DISCS); g.box([0, .2, -.35], [.46, .4, .36], "rubber", 0, .015); g.box([0, .385, -.35], [.463, .012, .363], "seam", 0, .003); }, { depth: .505, shin: 16 }, { views: { trois: [.9, .22, .5] } }),
  "strength-squat-zercher": squat({ in: "chest", grip: [.1, 1.27, .3], pole: [.6, -1, -.1], palm: [-.6, .5, -.7], axis: [.6, .6, 0], close: 1, lift: 0 }, [0, 1.13, .19], (g) => { g.barbell(SQUAT_DISCS, { at: ["chest", [0, 1.13, .19]] }); }, { depth: .43, shin: 36 }, { views: { trois: [.8, .2, .75] } }),
  "strength-overhead-squat": squat({ in: "chest", grip: [.48, 1.865, -.06], pole: [1, -.2, -.3], palm: [0, .1, 1], axis: [1, 0, 0], lift: .35 }, [0, 1.865, -.06], (g) => { g.barbell(); }, { depth: .42, shin: 37 }, { path: "mid", views: { trois: [.7, .2, .85] } }),
  "strength-thruster": {
    pose: (p) => {
      const body = THRUSTER.pose(smooth(clamp((p - .22) / .78))), k = 1 - smooth(clamp(p / .42));
      return { ...body, arm: { ...RACK, grip: mix(RACK.grip!, [.26, 1.975, -.02], k), pole: mix(RACK.pole!, [.8, -.3, .3], k), lift: lerp(.1, .3, k) } };
    }, gear: (g) => { g.barbell(); }, path: "mid", views: { trois: [.8, .2, .75] },
  },
  "strength-squat-pistol": (() => {
    const base = squat({ up: [.02, .02, 1], fore: [-.14, .05, 1], palm: [-1, 0, 0], axis: [0, 1, 0], close: .3, lift: .2 }, [0, 1.25, .12], () => {}, { depth: .4, shin: 37, stance: .075, yaw: 4 });
    return { ...base, pose: (p: number): Pose => ({ ...base.pose(p), legR: { thigh: [.06, lerp(-.92, .06, smooth(clamp(p * 1.4))), lerp(.4, 1, p)], shin: [0, lerp(-.92, .05, smooth(clamp(p * 1.4))), lerp(.4, 1, p)], flex: 4 } }), views: { trois: [.9, .2, .55] } };
  })(),
  "strength-fentes-arriere": {
    pose: (p) => {
      const step = smooth(clamp(p / .75)), down = smooth(clamp((p - .2) / .8)), air = Math.sin(Math.PI * step);
      return { at: [0, .861 - .375 * down, -.02 - .39 * p], pelvis: 2 + 3 * p, chest: 2 + 6 * p, head: 2, arm: CARRY, leg: { ankle: [.1, .063, 0], yaw: 4, pole: [.1, 0, 1] }, legR: { ...toe(lerp(.075, -.715, step), 66 * step), ball: [.1, .02 + .06 * air, lerp(.075, -.715, step)] } };
    }, gear: (g) => { g.dumbbells(); }, path: ["pelvis", [0, .9, .1]], views: { trois: [.9, .22, .45] },
  },
  "strength-fentes-statiques": move(
    { at: [0, .765, -.03], pelvis: 3, chest: 3, head: 2, arm: CARRY, leg: { ankle: [.1, .063, .34], yaw: 4, pole: [.1, 0, 1] }, legR: toe(-.41, 46) }, { at: [0, .475, -.06], pelvis: 5, chest: 7, legR: { heel: 66 } }, (g) => { g.dumbbells(); }, { path: ["pelvis", [0, .9, .1]], views: SIDE }),
  "strength-fentes-laterales": move(
    { at: [0, .755, -.03], pelvis: 6, chest: 8, head: 4, arm: GOBLET, leg: { ankle: [.45, .063, 0], yaw: 14, pole: [.3, 0, 1] }, legR: { ankle: [.45, .063, 0], yaw: 14, pole: [.3, 0, 1] } }, { at: [.25, .5, -.17], pelvis: 30, chest: 36, head: 18, leg: { pole: [.35, .1, 1] } }, goblet, { path: ["pelvis", [0, .9, .1]], views: { trois: [.5, .22, 1], face: [0, .12, 1] } }),
  "strength-montees-sur-banc": {
    pose: (p) => {
      const up = smooth(clamp(p)), z = smooth(clamp((p - .35) / .65)), y = smooth(clamp(p / .8));
      return { at: [0, lerp(.815, 1.262, up), lerp(-.06, .29, smooth(clamp(p * 1.15)))], pelvis: lerp(16, 2, up), chest: lerp(24, 2, up), head: lerp(10, 2, up), arm: CARRY, leg: { ankle: [.1, .463, .31], yaw: 6, pole: [.14, .3, 1] }, legR: { ankle: [.1, .063 + .4 * y + .05 * Math.sin(Math.PI * z), lerp(-.14, .31, z)], heel: 30 * Math.sin(Math.PI * clamp(p * 1.1)), yaw: 6, pole: [.12, 0, 1] } };
    }, gear: (g) => { g.dumbbells(); g.box([0, .2, .38], [.7, .4, .42], "rubber", 0, .015); g.box([0, .385, .38], [.703, .012, .423], "seam", 0, .003); }, path: ["pelvis", [0, .9, .1]], views: SIDE,
  },
  "strength-sissy-squat": move(
    { at: [0, .885, .02], pelvis: 0, chest: 0, head: 0, leg: { ball: [.1, .02, .04], heel: 16, flat: true, yaw: 4, pole: [.05, 0, 1] }, ...CROSSED }, { at: [0, .665, -.01], pelvis: -36, chest: -38, head: -26, leg: { heel: 58 } }, () => {}, { path: ["pelvis", [0, .9, .1]], views: SIDE }),
  "strength-chaise-au-mur": move(
    { at: [0, .475, -.12], pelvis: 0, chest: -1, head: 0, leg: { ankle: [.12, .063, .28], yaw: 6, pole: [.12, 1, 1] }, arm: { grip: [.15, .575, .17], palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 80, pole: [.8, -.3, -.6], close: .1, lift: 0 } }, { at: [0, .468, -.12] },
    (g) => { g.box([0, 1.1, -.29], [1.2, 2.2, .06], "frame", 0, .01); }, { views: { trois: [.9, .25, .55] } }),
  "strength-presse-a-cuisses-une-jambe": move(
    { ...PRESS, leg: { ...pressLeg(.74) }, legR: { ankle: [.24, .123, .5], yaw: 12, pole: [.3, 1, .2] } }, { pelvis: -52, leg: pressLeg(.42) }, legPress, { path: ["footL", [.09, 0, .02]], views: { trois: [.95, .42, .25] } }),

  // ================= Hamstrings =================
  "strength-souleve-de-terre-sumo": hung(move(
    { at: [0, .5, -.2], pelvis: 42, chest: 49, head: 32, leg: { ankle: [.36, .063, -.02], yaw: 38, pole: [1, 0, .9] }, arm: { grip: [.165, .225, .06], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.4, 0, -1], lift: 0 } }, { at: [0, .79, -.02], pelvis: 0, chest: -2, head: 2, arm: { grip: [.165, .69, .1] } },
    (g) => { g.barbell([["red", .225, .034], ["red", .225, .034]]); }, { path: "mid", views: { trois: [.55, .25, .95] } }), .03),
  "strength-souleve-de-terre-roumain-barre": hung(move(
    { at: [0, .855, -.03], pelvis: 0, chest: -1, head: 2, leg: { ankle: [.11, .063, -.03], yaw: 6, pole: [.12, 0, 1] }, arm: { grip: [.235, .765, .1], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.4, 0, -1], lift: 0 } }, { at: [0, .795, -.23], pelvis: 60, chest: 65, head: 48, arm: { grip: [.235, .455, .1] } },
    (g) => { g.barbell(); }, { path: "mid", views: HINGE }), .05),
  "strength-souleve-de-terre-roumain-halteres": hung(move(
    { at: [0, .855, -.03], pelvis: 0, chest: -1, head: 2, leg: { ankle: [.11, .063, -.03], yaw: 6, pole: [.12, 0, 1] }, arm: { grip: [.2, .765, .1], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.4, 0, -1], lift: 0 } }, { at: [0, .795, -.23], pelvis: 60, chest: 65, head: 48, arm: { grip: [.2, .45, .1] } },
    (g) => { g.dumbbells(); }, { path: "gL", views: HINGE }), .05),
  "strength-souleve-de-terre-une-jambe": move(
    { ...standing({ up: [.1, -1, .04], fore: [.02, -1, .1], palm: [0, 0, -1], axis: [1, 0, 0], lift: 0 }), at: [0, .855, -.03], leg: { ankle: [.085, .063, -.03], yaw: 4, pole: [.08, 0, 1] }, legR: { thigh: [.02, -1, -.1], shin: [.02, -.8, -.62], flex: 14 } }, { at: [0, .82, -.13], pelvis: 70, chest: 74, head: 58, legR: { thigh: [.02, -.02, -1], shin: [.02, .08, -1], flex: 14 } },
    (g) => { g.dumbbells(); }, { path: "gL", views: { trois: [.9, .28, .4] } }),
  "strength-rack-pull": hung(move(
    { at: [0, .8, -.19], pelvis: 38, chest: 42, head: 28, leg: { ankle: [.115, .063, -.04], yaw: 8, pole: [.15, 0, 1] }, arm: { grip: [.235, .57, .1], palm: [0, 0, -1], axis: [1, 0, 0], pole: [.4, 0, -1], lift: 0 } }, { at: [0, .858, -.02], pelvis: 0, chest: -2, head: 2, arm: { grip: [.235, .765, .105] } },
    (g) => { g.uprights(.025, .5, .56); g.pair((s) => g.box([s * .5, .03, .02], [.07, .06, .6])); g.barbell([["red", .225, .034], ["red", .225, .034]]); }, { path: "mid", views: { trois: [.75, .28, .75] } }), .015),
  "strength-souleve-de-terre-trap-bar": hung(move(
    { at: [0, .52, -.2], pelvis: 38, chest: 44, head: 28, leg: { ankle: [.115, .063, -.02], yaw: 8, pole: [.2, 0, 1] }, arm: { grip: [.3, .315, .06], palm: [-1, 0, 0], axis: [0, 0, 1], pole: [.4, 0, -1], lift: 0 } }, { at: [0, .858, -.02], pelvis: 0, chest: -1, head: 2, arm: { grip: [.3, .775, .03] } },
    (g) => {
      const frame = g.assembly(), hex: V3[] = [[.3, -.09, .34], [.54, -.09, 0], [.3, -.09, -.34]];
      g.tube([-.3, -.09, .34], [.3, -.09, .34], .016, "steel", frame); g.tube([-.3, -.09, -.34], [.3, -.09, -.34], .016, "steel", frame);
      g.pair((s) => {
        const at = hex.map(([x, y, z]) => [x * s, y, z] as V3); g.tube(at[0], at[1], .016, "steel", frame); g.tube(at[1], at[2], .016, "steel", frame);
        for (const z of [-.08, .08]) g.tube([s * .3, 0, z], [s * .3, -.09, z * 4.25], .012, "steel", frame); g.tube([s * .3, 0, -.08], [s * .3, 0, .08], .0145, "knurl", frame);
        g.put(g.barrel(.025, .3), g.post(s, "steel"), [s * .69, -.09, 0], frame); for (const x of [.6, .636]) g.put(g.disc(.225, .034), g.post(s, "red"), [s * x, -.09, 0], frame);
      });
      g.keep((J) => [-.8, .8].map((x) => spot(J, "mid").add(new Vector3(x, -.1, 0)))); g.each((J) => { frame.position.copy(spot(J, "mid")); });
    }, { path: "gL", views: { trois: [.75, .3, .75] } }), .03),
  "strength-nordic-curl": {
    pose: (p) => { const lean = lerp(3, 62, p), knee: V3 = [0, .058, -.12]; return { at: [0, knee[1] + LENGTHS.thigh * cos(lean), knee[2] + LENGTHS.thigh * sin(lean)], pelvis: lean, chest: lean + 2, head: lean - 6, leg: { thigh: [.02, -cos(lean), -sin(lean)], shin: [0, -.02, -1], flex: 62 }, arm: { in: "chest", grip: [.2, 1.27, lerp(.24, .3, p)], pole: [.7, -1, 0], palm: [0, -.2, 1], axis: [1, 0, 0], close: .1, lift: 0 } }; },
    gear: (g) => { g.floorMat(.05, 1.7); g.put(g.barrel(.055, .44), "pad", [0, .165, -.47]); g.pair((s) => { g.box([s * .25, .1, -.47], [.05, .2, .08]); g.box([s * .25, .025, -.47], [.06, .05, .5]); }); }, path: ["chest", [0, 1.3, .1]], views: SIDE,
  },
  "strength-leg-curl-debout": move(
    { ...standing({ grip: [.2, 1.12, .42], palm: [-1, 0, 0], axis: [0, 1, 0], pole: [.6, -1, -.2], lift: 0 }), at: [0, .85, -.07], pelvis: 12, chest: 16, head: 8, leg: { thigh: [.03, -1, .1], shin: [0, -1, -.14], flex: 0 }, legR: { ankle: [.09, .063, -.08], yaw: 6, pole: [.1, 0, 1] } }, { leg: { thigh: [.03, -1, .02], shin: [0, .22, -1], flex: 0 } },
    (g) => {
      g.box([0, .03, .1], [.6, .06, 1.1]); g.box([0, .62, .5], [.1, 1.2, .1]); g.box([.09, .62, .075], [.2, .2, .07], "pad", 0, .022); g.box([.05, .62, .28], [.07, .07, .4]); g.pair((s) => { g.put(g.barrel(.016, .16).rotateZ(Math.PI / 2), "rubber", [s * .2, 1.12, .42]); g.beam([s * .2, 1.04, .42], [0, 1.04, .5], .035); });
      const roll = g.put(g.barrel(.048, .17), "pad"), arm = g.link(.02), pivot = new Vector3(.22, .47, -.04); g.put(g.barrel(.04, .05), "steel", [.22, .47, -.04]); g.beam([.22, .47, -.02], [.2, .47, .5], .045);
      g.each((J) => { roll.position.copy(J.move("shinL", [.086, .13, -.085])); g.span(arm, pivot, new Vector3(.22, roll.position.y, roll.position.z)); });
    }, { path: ["shinL", [.086, .13, -.085]], views: { trois: [.9, .22, -.5] } }),
  "strength-pull-through-poulie": move(
    { at: [0, .845, -.03], pelvis: 0, chest: -2, head: 2, leg: { ankle: [.19, .063, 0], yaw: 14, pole: [.3, 0, 1] }, arm: { grip: [.045, .8, .13], palm: [-1, 0, 0], axis: [0, 0, 1], pole: [1, .1, -.3], swing: 80, lift: 0 } }, { at: [0, .79, -.24], pelvis: 58, chest: 64, head: 46, arm: { grip: [.045, .54, -.12], pole: [1, .1, .1] } },
    (g) => { ropeTo(g, g.tower({ z: -1.3, pulley: .3, toward: [0, 0, 1], height: 1.7 }), .1); }, { path: "mid", views: { trois: [.85, .3, .5] } }),
  "strength-swing-kettlebell": move(
    { at: [0, .765, -.23], pelvis: 56, chest: 58, head: 34, leg: { ankle: [.2, .063, 0], yaw: 14, pole: [.3, 0, 1] }, arm: { up: [-.13, -.9, -.24], fore: [-.24, -.8, -.5], palm: [0, .5, -1], axis: [1, 0, 0], lift: 0 } }, { at: [0, .845, -.01], pelvis: -2, chest: -4, head: 0, arm: { up: [-.13, -.12, 1], fore: [-.24, -.02, 1], palm: [0, -1, 0], lift: .1 } },
    (g) => { kettlebell(g, (J) => J.gL.clone().add(J.gR).sub(J.eL).sub(J.eR)); }, { path: "mid", views: { trois: [.9, .22, .45] } }),

  // ================= Glutes =================
  "strength-pont-fessier": move(
    { ...ON_FLOOR, leg: { ...FLOOR_LEGS, ankle: [.13, .063, .4] }, arm: BESIDE }, { at: [0, .335, -.005], pelvis: -121, chest: -117, head: -86, arm: { grip: [.27, .035, .02] } }, mat, { path: ["pelvis", [0, .9, .1]], views: { trois: [.9, .35, .55], profil: [1, .12, 0] } }),
  "strength-hip-thrust-une-jambe": move(
    { at: [0, .235, 0], pelvis: -48, chest: -62, head: -40, leg: { ankle: [.12, .063, .47], yaw: 6, pole: [.1, 1, .4] }, legR: { thigh: [.03, .5, .86], shin: [0, -.35, .94], flex: 8 }, arm: { in: "pelvis", grip: [.24, .895, .115], pole: [.8, .2, -.6], palm: [0, -1, .1], axis: [1, 0, 0], close: .25, swing: 75, lift: 0 } }, { at: [0, .475, .06], pelvis: -92, chest: -88, head: -52, legR: { thigh: [.03, .85, .5], shin: [0, -.1, 1] } },
    (g) => { g.box([0, .375, -.55], [1.1, .09, .36], "pad", 0, .03); g.box([0, .34, -.55], [1.103, .006, .363], "seam", 0, .002); g.box([0, .17, -.55], [.95, .28, .24]); }, { path: ["pelvis", [0, .885, .125]], views: { trois: [.85, .4, .55] } }),
  "strength-abduction-hanche-poulie": move(
    { ...standing({ ...IDLE }), at: [-.02, .861, -.02], leg: { thigh: [-.06, -1, .06], shin: [0, -1, .02], flex: 0 }, legR: { ankle: [.075, .063, -.02], yaw: 6, pole: [.1, 0, 1] }, armR: { grip: [.5, 1.12, .1], palm: [-1, 0, 0], axis: [0, 1, 0], pole: [.4, -1, -.3], lift: 0 } }, { leg: { thigh: [.62, -1, .04], shin: [0, -1, 0] } },
    (g) => { g.cable(g.tower({ x: -.82, z: .02, pulley: .14, toward: [1, 0, 0], height: 1.7 }), ["shinL", [.03, .11, 0]]); g.on("shinL", [.086, .115, -.035], g.put(g.barrel(.052, .05).rotateZ(Math.PI / 2), "seam")); g.put(g.barrel(.016, .16).rotateZ(Math.PI / 2), "rubber", [-.5, 1.12, .1]); g.beam([-.52, 1.04, .1], [-.72, 1.04, .04], .035); }, { path: ["shinL", [.086, .1, 0]], views: { trois: [.35, .2, 1], face: [0, .1, 1] } }),
  "strength-adduction-machine": move(
    { ...SEAT, arm: SIDE_HANDLES, leg: { thigh: [.72, .02, .8], shin: [.02, -1, -.04], flex: 0 } }, { leg: { thigh: [.09, .02, 1], shin: [0, -1, -.05] } }, (g) => { hipMachine(g, true); }, { path: ["shinL", [.086, .44, .05]], views: { trois: [.45, .4, 1], face: [0, .25, 1] } }),
  "strength-kickback-au-sol": move(quadruped(), { leg: { thigh: [.05, .16, -1], shin: [0, 1, -.1], flex: 0 } }, (g) => { g.floorMat(0, 1.7); }, { path: ["shinL", [.086, .1, 0]], views: { trois: [.9, .35, -.35], profil: [1, .12, 0] } }),
  "strength-abduction-a-quatre-pattes": move(quadruped(), { leg: { thigh: [1, -.38, .08], shin: [.12, -.05, -1], flex: 40 } }, (g) => { g.floorMat(0, 1.7); }, { path: ["shinL", [.086, .44, .05]], views: { trois: [.75, .45, -.8] } }),
  "strength-reverse-hyper": move(
    { at: [0, .985, -.02], pelvis: 80, chest: 90, head: 78, leg: { thigh: [.04, -1, .1], shin: [0, -1, .12], flex: 20 }, arm: { grip: [.24, .8, .46], palm: [-1, 0, 0], axis: [0, 0, 1], pole: [1, -.4, 0], lift: 0 } }, { pelvis: 90, leg: { thigh: [.05, .05, -1], shin: [0, .02, -1] } },
    (g) => { flatPad(g, 0, .87, .4, .84, .36); for (const z of [.12, .7]) { g.box([0, .41, z], [.09, .74, .09]); g.box([0, .03, z], [.6, .06, .08]); } g.pair((s) => { g.put(g.barrel(.016, .16).rotateY(Math.PI / 2), "rubber", [s * .24, .8, .46]); g.beam([s * .24, .8, .4], [s * .1, .8, .4], .03); }); }, { path: ["footL", [.09, .05, .05]], views: { trois: [.9, .3, -.45] } }),

  // ================= Calves =================
  "strength-mollets-debout-halteres": move(
    { at: [0, .945, 0], pelvis: 1, chest: 1, head: 2, leg: HIGH_HEEL, arm: CARRY }, { at: [0, 1.045, .04], leg: { heel: 40 } }, (g) => { calfBlock(g); g.dumbbells(); }, { path: ["footL", [.086, .02, -.09]], views: { trois: [-.7, .1, -.8], profil: [-1, .05, 0] } }),
  "strength-mollets-debout-une-jambe": move(
    { at: [0, .945, 0], pelvis: 1, chest: 1, head: 2, leg: { ...HIGH_HEEL, ball: [.075, .14, .08] }, legR: { thigh: [.02, -1, .14], shin: [0, -.5, -.86], flex: 20 }, arm: CARRY, armR: { grip: [.36, 1.12, .3], palm: [-1, 0, 0], axis: [0, 1, 0], pole: [.4, -1, -.2], lift: 0 } }, { at: [0, 1.045, .04], leg: { heel: 40 }, armR: { grip: [.36, 1.17, .3] } },
    (g) => { calfBlock(g); g.dumbbells(["L"]); g.box([-.36, .03, .3], [.3, .06, .3]); g.put(g.barrel(.02, 1.7).rotateZ(Math.PI / 2), "steel", [-.36, .88, .3]); }, { path: ["footL", [.086, .02, -.09]], views: { trois: [.75, .1, -.8] } }),
  "strength-mollets-smith": move(
    { at: [0, .945, 0], pelvis: 1, chest: 1, head: 2, leg: HIGH_HEEL, arm: ON_BACK }, { at: [0, 1.045, .02], leg: { heel: 40 } }, (g) => { calfBlock(g); smith(g, -.12); g.barbell(SQUAT_DISCS); }, { path: ["footL", [.086, .02, -.09]], views: { trois: [-.7, .1, -.8], profil: [-1, .05, 0], dos: [0, .1, -1] } }),

  // ================= Core =================
  "strength-releve-de-jambes-allonge": move({ ...ON_FLOOR, chest: -92, leg: { ...STILL_LEG, thigh: [.03, .1, 1], shin: [.03, .05, 1] }, arm: BESIDE }, { pelvis: -94, leg: { thigh: [.03, 1, .12], shin: [.03, 1, .2] } }, mat, { path: ["footL", [.09, .05, .05]], views: FLOOR_VIEWS }),
  "strength-releve-de-genoux-suspendu": move(
    hanging(OVERHAND, { leg: { thigh: [.03, -1, .04], shin: [0, -1, -.1], flex: 22 } }), { at: [0, 1.15, -.06], pelvis: -36, chest: -6, head: 4, leg: { thigh: [.05, .3, 1], shin: [0, -1, .15] } }, pullupRig, { path: ["shinL", [.086, .44, .05]] }),
  "strength-releve-de-jambes-chaise-romaine": move(
    { at: [0, 1.12, 0], pelvis: -2, chest: -2, head: 2, leg: { thigh: [.03, -1, .06], shin: [0, -1, 0], flex: 20 }, arm: { up: [.12, -1, .06], fore: [-.02, .02, 1], turn: 84, lift: 0 } }, { pelvis: -26, leg: { thigh: [.05, .06, 1], shin: [0, .02, 1] } },
    (g) => {
      g.backPad([0, 1.12, 0], -2, { length: .7, width: .3, up: .3 }); g.box([0, .03, -.05], [.7, .06, .95]); g.box([0, .8, -.24], [.1, 1.6, .08]);
      g.pair((s) => { g.box([s * .21, 1.265, .12], [.12, .06, .38], "pad", 0, .022); g.box([s * .21, 1.22, .06], [.05, .04, .5]); g.beam([s * .21, 1.22, -.2], [0, 1.22, -.22], .05); g.put(g.barrel(.016, .14).rotateZ(Math.PI / 2), "rubber", [s * .205, 1.32, .33]); g.beam([s * .21, 1.24, .28], [s * .21, 1.27, .33], .03); });
    }, { path: ["footL", [.09, .05, .05]], views: { trois: [.85, .2, .65] } }),
  "strength-pieds-a-la-barre": {
    pose: (p) => { const k = p, a = lerp(4, 176, k); return { ...hanging(OVERHAND), at: [0, lerp(1.135, 1.47, k), lerp(-.03, .1, k) - .06 * Math.sin(Math.PI * k)], pelvis: lerp(-2, -88, k), chest: lerp(-2, -38, k), head: lerp(-6, -14, k), leg: { thigh: [.04, -cos(a), sin(a)], shin: [.04, -cos(a - 8), sin(a - 8)], flex: 20 } }; },
    gear: pullupRig, path: ["footL", [.09, .05, .05]],
  },
  "strength-crunch-inverse": move(
    { ...ON_FLOOR, chest: -92, leg: { thigh: [.04, 1, .16], shin: [0, .04, 1], flex: 6 }, arm: BESIDE }, { at: [0, .165, .02], pelvis: -122, chest: -98, leg: { thigh: [.04, .62, -.78], shin: [0, .82, .5] } }, mat, { path: ["shinL", [.086, .44, .05]], views: FLOOR_VIEWS }),
  "strength-crunch-jambes-levees": move(
    { ...ON_FLOOR, leg: { thigh: [.05, 1, .08], shin: [0, .02, 1], flex: 6 }, arm: AT_HEAD }, { pelvis: -86, chest: -62, head: -46 }, mat, { path: ["chest", [0, 1.4, .1]], views: FLOOR_VIEWS }),
  "strength-sit-up": move({ ...ON_FLOOR, leg: FLOOR_LEGS, ...CROSSED }, { pelvis: -24, chest: -4, head: 4 }, (g) => { mat(g); g.put(g.barrel(.045, .44), "pad", [0, .165, .52]); g.pair((s) => { g.box([s * .25, .1, .52], [.05, .2, .07]); g.box([s * .25, .025, .52], [.06, .05, .4]); }); }, { path: ["chest", [0, 1.4, .1]], views: FLOOR_VIEWS }),
  "strength-crunch-bicyclette": {
    pose: (p) => {
      const leg = (k: number): Leg => ({ thigh: [.05, lerp(.3, 1, k), lerp(1, .02, k)], shin: [0, lerp(.2, .06, k), 1], flex: 14 });
      return { ...ON_FLOOR, pelvis: -86, chest: -66, head: -50, twist: lerp(-26, 26, p), arm: AT_HEAD, leg: leg(p), legR: leg(1 - p) };
    }, gear: mat, path: ["shinL", [.086, .44, .05]], views: FLOOR_VIEWS,
  },
  "strength-mountain-climber": {
    pose: (p) => ({ at: [0, .43, -.05], pelvis: 70, chest: 69, head: 58, leg: climb(smooth(1 - p)), legR: climb(smooth(p)), arm: { grip: [.22, .035, .43], palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [.6, .15, -1], close: 0, lift: .1 } }),
    gear: (g) => { g.floorMat(-.15, 2.1); }, views: { trois: [.95, .42, .6], profil: [1, .12, 0], face: [.12, .3, 1] },
  },
  "strength-dead-bug": {
    pose: (p) => {
      const leg = (k: number): Leg => ({ thigh: [.05, lerp(1, .22, k), lerp(.08, 1, k)], shin: [0, lerp(.04, .14, k), 1], flex: 12 }), arm = (k: number): Arm => ({ up: [.05, lerp(1, .3, k), lerp(.04, -1, k)], fore: [0, lerp(1, .22, k), lerp(.04, -1, k)], palm: [-1, 0, 0], axis: [0, lerp(.1, 1, k), lerp(1, .1, k)], close: .1, lift: .15 });
      const [l, r] = [smooth(clamp(1 - 2 * p)), smooth(clamp(2 * p - 1))];
      return { ...ON_FLOOR, chest: -91, arm: arm(l), legR: leg(l), armR: arm(r), leg: leg(r) };
    }, gear: mat, views: FLOOR_VIEWS,
  },
  "strength-v-up": move(
    { ...ON_FLOOR, chest: -92, leg: { ...STILL_LEG, thigh: [.02, .03, 1] }, arm: { up: [.08, .06, -1], fore: [-.02, .06, -1], palm: [0, 1, 0], axis: [1, 0, 0], close: .1, lift: .25 } }, { at: [0, .125, .05], pelvis: -56, chest: -42, head: -26, leg: { thigh: [.02, .86, .6], shin: [0, .84, .6] }, arm: { up: [-.02, .5, .86], fore: [-.1, .56, .84], palm: [0, -.86, .5] } },
    (g) => { g.floorMat(0, 2.2); }, { path: ["footL", [.09, .05, .05]], views: FLOOR_VIEWS }),
  "strength-hollow-hold": move(
    { ...ON_FLOOR, pelvis: -88, chest: -74, head: -64, leg: { ...STILL_LEG, thigh: [.02, .24, 1], shin: [0, .22, 1], flex: 24 }, arm: { up: [.06, .42, -1], fore: [-.04, .4, -1], palm: [0, 1, .4], axis: [1, 0, 0], close: .1, lift: .25 } }, { chest: -72, leg: { thigh: [.02, .27, 1], shin: [0, .25, 1] } }, (g) => { g.floorMat(0, 2.2); }, { views: FLOOR_VIEWS }),
  "strength-ciseaux": {
    pose: (p) => { const leg = (k: number): Leg => ({ thigh: [.03, lerp(.14, .72, k), 1], shin: [0, lerp(.12, .72, k), 1], flex: 24 }); return { ...ON_FLOOR, chest: -90, head: -74, leg: leg(smooth(1 - p)), legR: leg(smooth(p)), arm: BESIDE }; },
    gear: mat, path: ["footL", [.09, .05, .05]], views: FLOOR_VIEWS,
  },
  "strength-planche-bras-tendus": move(
    { at: [0, .425, -.05], pelvis: 69, chest: 69, head: 58, leg: { ball: [.09, .02, -.805], heel: 72, flat: true, pole: [0, -1, .4] }, arm: { grip: [.21, .035, .43], palm: [0, -1, 0], thumb: [-1, 0, .1], swing: 88, pole: [.6, .15, -1], close: 0, lift: .1 } }, { chest: 70, head: 60 }, (g) => { g.floorMat(-.15, 2.1); }, { views: { trois: [.95, .42, .6], profil: [1, .12, 0], face: [.12, .3, 1] } }),
  "strength-planche-de-l-ours": move(
    quadruped({ at: [0, .5, -.06], pelvis: 80, chest: 78, head: 68, leg: { ball: [.09, .02, -.43], heel: 64, flat: true, pole: [.05, -.6, 1] }, legR: undefined }), { at: [0, .508, -.06] }, (g) => { g.floorMat(0, 1.7); }, { views: { trois: [.95, .4, .55], profil: [1, .12, 0] } }),
  "strength-bird-dog": move(quadruped({ arm: { swing: 88 } }), { chest: 76, head: 72, arm: { grip: [.17, .68, .98], pole: [.8, -.6, 0], lift: .3 }, legR: { thigh: [.05, .01, -1], shin: [.05, .09, -1], flex: 10 } }, (g) => { g.floorMat(0, 1.7); }, { path: "gL", views: { trois: [.95, .35, .45], profil: [1, .12, 0] } }),
  "strength-equerre": move(
    { at: [0, 1.22, -.04], pelvis: -14, chest: 2, head: 2, leg: { thigh: [.04, 0, 1], shin: [0, .02, 1], flex: 30 }, arm: { grip: [.28, RAIL, .02], palm: [0, -1, 0], thumb: [0, 0, 1], swing: 88, pole: [.16, .12, -1], lift: 0, shrug: -4 } }, { leg: { thigh: [.04, .03, 1], shin: [0, .05, 1] } }, dipRig, { views: { trois: [.85, .25, .7] } }),
  "strength-crunch-decline": move(
    { ...DECLINE, ...CROSSED }, { pelvis: -84, chest: -58, head: -44 }, (g) => { declineBench(g, false); }, { path: ["chest", [0, 1.4, .1]], views: { trois: [.9, .4, .55] } }),
  "strength-rotation-poulie": move(
    { at: [0, .82, -.03], pelvis: 3, chest: 5, head: 2, twist: 40, leg: { ankle: [.24, .063, -.01], yaw: 14, pole: [.4, 0, 1] }, arm: { in: "chest", grip: [.035, 1.24, .53], pole: [.8, -1, 0], palm: [-1, 0, 0], axis: [0, 1, 0], lift: .1, retract: 4 } }, { twist: -40 },
    (g) => { g.cable(g.tower({ x: 1.35, z: .1, pulley: 1.2, toward: [-1, 0, 0] }), "mid"); g.handles(["L", "R"], .1); }, { path: "mid", views: { trois: [-.45, .3, 1] } }),
  "strength-pallof-press": move(
    { at: [0, .835, -.03], pelvis: 2, chest: 2, head: 2, leg: { ankle: [.2, .063, -.01], yaw: 12, pole: [.35, 0, 1] }, arm: { grip: [.035, 1.22, .2], pole: [.8, -1, -.2], palm: [-1, 0, 0], axis: [0, 1, 0], lift: .1, retract: -6 } }, { arm: { grip: [.035, 1.24, .56], retract: 4 } },
    (g) => { g.cable(g.tower({ x: 1.3, z: .2, pulley: 1.23, toward: [-1, 0, 0] }), "mid"); g.handles(["L", "R"], .1); }, { path: "mid", views: { trois: [-.7, .3, .85] } }),
};

/** The suitcase walk is the farmer's walk with one hand empty. */
export const withFarmer = (farmer: Move): Record<string, Move> => ({
  "strength-marche-valise": { ...farmer, pose: (p) => ({ ...farmer.pose(p), armR: { ...IDLE, up: [.16, -1, -.02] } }), gear: (g) => { farmer.gear({ ...g, dumbbells: () => g.dumbbells(["L"]) }); } },
});
