/**
 * The 3D figure's movements for the built-in strength exercises (keys from builtinKey).
 * Each one: start and end poses, the muscles that light up, the equipment around the figure.
 * Coordinates: metres, y up, the figure faces +z, its left side is +x (see solve.ts).
 */
import type { Gear, Limb, Motion, MuscleId, PoseSpec, V3 } from "./solve";

// ---------- shared pieces ----------
const STAND: V3 = [0, .98, 0];
const seatedLegs: Limb = { a: [.12, .09, .45], k: [.12, .55, .45], t: [.13, .03, .6] };
const benchLegs: Limb = { a: [.2, .09, .62], k: [.17, .45, .62], t: [.22, .03, .76] };
const hingeLegs: Limb = { a: [.13, .09, .02], k: [.14, .5, .22], t: [.15, .03, .17] };
const handles = (z = .05): Limb => ({ w: [.3, .55, z], e: [.32, .75, z - .1] });

const box = (c: V3, size: V3, material: "frame" | "pad" | "steel" = "frame", along?: V3): Gear => ({ type: "box", c, size, material, along });
const rod = (from: V3, to: V3, r = .02, material: "frame" | "steel" = "frame"): Gear => ({ type: "rod", from, to, r, material });
const bar = (length = 1.9, plates = .225): Gear => ({ type: "bar", between: ["wL", "wR"], length, plates });
const dumbbells = (axis: "x" | "y" | "z" | "grip" = "x"): Gear[] => [{ type: "dumbbell", at: "wL", axis }, { type: "dumbbell", at: "wR", axis }];
const cable = (from: V3, to: "mid" | "wL" | "wR" | "aL" = "mid"): Gear => ({ type: "cable", from, to });

const flatBench = (z = .05, y = .4): Gear[] => [box([0, y, z], [.3, .09, 1.2], "pad"), box([0, y / 2, z - .45], [.08, y, .08]), box([0, y / 2, z + .45], [.08, y, .08])];
/** A bench whose back rises at `deg` from the floor (90 = upright), seat at y .45 around z. */
function inclineBench(deg: number, z = .15): Gear[] {
  const r = (deg * Math.PI) / 180, along: V3 = [0, Math.sin(r), -Math.cos(r)];
  const start: V3 = [0, .48, z - .05], c: V3 = [start[0], start[1] + along[1] * .38, start[2] + along[2] * .38];
  return [box([0, .45, z + .08], [.32, .08, .4], "pad"), box(c, [.3, .07, .76], "pad", along), box([0, .22, z + .05], [.08, .44, .08]), box([0, .25, z - .3], [.08, .5, .08])];
}
const tower = (z: number, x = 0, h = 2.1): Gear[] => [box([x, h / 2, z], [.2, h, .14]), box([x, .03, z], [.6, .06, .5])];
const mat: Gear = box([0, .006, -.1], [.9, .012, 1.9], "pad");
const pullupRig: Gear[] = [rod([-.8, 2.25, .02], [.8, 2.25, .02], .017, "steel"), box([-.8, 1.2, .02], [.07, 2.4, .07]), box([.8, 1.2, .02], [.07, 2.4, .07]), box([-.8, .02, .02], [.12, .04, .7]), box([.8, .02, .02], [.12, .04, .7])];
const dipRig: Gear[] = [rod([.27, 1.2, -.5], [.27, 1.2, .5], .022, "steel"), rod([-.27, 1.2, -.5], [-.27, 1.2, .5], .022, "steel"), ...[[.27, -.45], [.27, .45], [-.27, -.45], [-.27, .45]].map(([x, z]) => box([x, .6, z], [.06, 1.2, .06]))];

// The figure lying on a flat bench (head toward −z, face up).
const supine = (L: Limb): PoseSpec => ({ P: [0, .55, .25], pitch: -90, L: { ...benchLegs, ...L } });
// Seated upright on a bench or machine seat.
const seated = (L: Limb, pitch = 0): PoseSpec => ({ P: [0, .62, 0], pitch, L: { ...seatedLegs, ...L } });
const standing = (L: Limb = {}, pitch = 0, P: V3 = STAND): PoseSpec => ({ P, pitch, L });

function m(A: PoseSpec, B: PoseSpec, muscles: MuscleId[], gear: Gear[], cycle?: number): Motion { return { A, B, muscles, gear, cycle }; }

// ---------- pressing on a bench ----------
const benchPress = (grip: number, gear: Gear[]) => m(
  supine({ w: [grip, .7, -.1], e: [grip - .02, .5, -.12] }),
  supine({ w: [grip, 1.05, -.16], e: [grip - .08, .8, -.15] }),
  ["pecs", "triceps", "delts"], [...flatBench(), ...gear]);
const inclinePress = (gear: Gear[]) => m(
  { P: [0, .55, .15], pitch: -55, L: { ...benchLegs, w: [.38, .88, -.05], e: [.38, .66, -.1] } },
  { P: [0, .55, .15], pitch: -55, L: { ...benchLegs, w: [.36, 1.22, .08], e: [.32, 1.0, -.05] } },
  ["pecs", "delts", "triceps"], [...inclineBench(35), ...gear]);

// ---------- curls standing ----------
const curl = (gear: Gear[]) => m(standing({ w: [.21, .88, .08], e: [.21, 1.15, -.06] }), standing({ w: [.21, 1.36, .2], e: [.21, 1.12, -.08] }), ["biceps", "forearms"], gear, 2.4);

// ---------- squats and hinges ----------
const squatLegs = (k: V3 = [.18, .5, .35]): Limb => ({ a: [.14, .09, 0], t: [.17, .03, .15], k });

export const MOTIONS: Record<string, Motion> = {
  // Chest
  "strength-developpe-couche-barre": benchPress(.42, [bar()]),
  "strength-developpe-couche-halteres": m(supine({ w: [.38, .7, -.12], e: [.4, .5, -.12] }), supine({ w: [.28, 1.06, -.16], e: [.32, .8, -.15] }), ["pecs", "triceps", "delts"], [...flatBench(), ...dumbbells("x")]),
  "strength-developpe-incline-barre": inclinePress([bar()]),
  "strength-developpe-incline-halteres": inclinePress(dumbbells("x")),
  "strength-developpe-decline": m(
    { P: [0, .62, .25], pitch: -110, L: { w: [.4, .62, -.08], e: [.38, .42, -.05], a: [.12, .35, .62], k: [.12, .7, .55], t: [.13, .3, .76] } },
    { P: [0, .62, .25], pitch: -110, L: { w: [.38, .96, -.32], e: [.33, .72, -.25], a: [.12, .35, .62], k: [.12, .7, .55], t: [.13, .3, .76] } },
    ["pecs", "triceps", "delts"], [box([0, .5, .05], [.3, .08, 1.1], "pad", [0, -.34, -.94]), rod([-.2, .36, .62], [.2, .36, .62], .05), box([0, .2, .05], [.08, .4, .08]), bar()]),
  "strength-ecarte-halteres": m(supine({ w: [.62, .62, -.18], e: [.45, .5, -.18] }), supine({ w: [.1, 1.04, -.17], e: [.3, .82, -.18] }), ["pecs", "delts"], [...flatBench(), ...dumbbells("z")]),
  "strength-ecarte-poulie-vis-a-vis": m(
    standing({ w: [.65, 1.35, -.05], e: [.45, 1.25, -.25], a: [.13, .09, .05] }, 12), standing({ w: [.08, 1.15, .45], e: [.3, 1.25, .2], a: [.13, .09, .05] }, 12),
    ["pecs", "delts"], [...tower(-.15, 1.05), ...tower(-.15, -1.05), cable([1.0, 1.85, -.15], "wL"), cable([-1.0, 1.85, -.15], "wR")]),
  "strength-pec-deck-butterfly": m(seated({ w: [.47, 1.31, .04], e: [.47, 1.05, .02] }), seated({ w: [.1, 1.31, .3], e: [.12, 1.05, .27] }), ["pecs", "delts"],
    [box([0, .52, .12], [.4, .08, .42], "pad"), box([0, .95, -.16], [.4, .7, .08], "pad"), box([0, 1.1, -.32], [.5, 2.2, .12]), { type: "pad", seg: ["eL", "wL"], t: .5, r: .05, length: .28 }, { type: "pad", seg: ["eR", "wR"], t: .5, r: .05, length: .28 }]),
  "strength-pompes": m(
    { P: [0, .425, .06], pitch: 73, L: { w: [.3, .04, .52], e: [.26, .3, .48], a: [.11, .14, -.78], k: [.11, .3, -.4], t: [.12, .01, -.86] } },
    { P: [0, .15, .06], pitch: 84, L: { w: [.3, .04, .52], e: [.42, .24, .36], a: [.11, .1, -.8], k: [.11, .14, -.4], t: [.12, .01, -.88] } },
    ["pecs", "triceps", "abs"], [mat]),
  "strength-dips-pectoraux": m(
    { P: [0, 1.3, -.02], pitch: 8, L: { w: [.27, 1.22, .02], e: [.24, 1.48, -.1], a: [.1, .6, -.3], k: [.11, .86, .14], t: [.1, .55, -.42] } },
    { P: [0, .99, -.06], pitch: 30, L: { w: [.27, 1.22, .02], e: [.3, 1.4, -.25], a: [.1, .3, -.32], k: [.11, .55, .12], t: [.1, .25, -.44] } },
    ["pecs", "triceps", "delts"], dipRig),
  "strength-pull-over-haltere": m(supine({ w: [.06, .5, -.73], e: [.15, .62, -.45] }), supine({ w: [.06, 1.06, -.22], e: [.16, .85, -.3] }), ["lats", "pecs", "triceps"], [...flatBench(), { type: "dumbbell", at: "mid", axis: "z", size: 1.3 }]),

  // Back
  "strength-tractions": m(
    { P: [0, 1.24, -.02], pitch: 0, L: { w: [.31, 2.24, .02], e: [.27, 1.97, .02], a: [.11, .38, -.06], k: [.11, .78, .08], t: [.12, .32, .08] } },
    { P: [0, 1.66, -.06], pitch: -4, L: { w: [.31, 2.24, .02], e: [.44, 1.96, -.1], a: [.11, .8, -.1], k: [.11, 1.2, .06], t: [.12, .74, .04] } },
    ["lats", "biceps", "forearms"], pullupRig, 2.8),
  "strength-tractions-prise-neutre": m(
    { P: [0, 1.24, -.02], pitch: 0, L: { w: [.17, 2.24, .04], e: [.2, 1.97, .12], a: [.11, .38, -.06], k: [.11, .78, .08], t: [.12, .32, .08] } },
    { P: [0, 1.66, -.06], pitch: -4, L: { w: [.17, 2.24, .04], e: [.24, 1.94, .14], a: [.11, .8, -.1], k: [.11, 1.2, .06], t: [.12, .74, .04] } },
    ["lats", "biceps", "forearms"], [...pullupRig, rod([.17, 2.2, -.12], [.17, 2.2, .18], .016, "steel"), rod([-.17, 2.2, -.12], [-.17, 2.2, .18], .016, "steel")], 2.8),
  "strength-rowing-barre": m(
    { P: [0, .95, -.12], pitch: 50, L: { ...hingeLegs, w: [.22, .7, .26], e: [.24, .97, .18] } },
    { P: [0, .95, -.12], pitch: 50, L: { ...hingeLegs, w: [.24, .93, .16], e: [.3, 1.15, -.05] } },
    ["lats", "traps", "biceps", "lowerBack"], [bar()]),
  "strength-rowing-haltere-unilateral": m(
    { P: [.02, .82, -.15], pitch: 75, L: { w: [.22, .55, .38], e: [.24, .75, .45], a: [.14, .56, -.55], k: [.14, .52, -.15], t: [.14, .55, -.7] }, R: { w: [-.2, .44, .3], e: [-.2, .7, .22], a: [-.22, .09, -.05], k: [-.2, .5, .1], t: [-.24, .03, .1] } },
    { P: [.02, .82, -.15], pitch: 75, L: { w: [.22, .55, .38], e: [.24, .75, .45], a: [.14, .56, -.55], k: [.14, .52, -.15], t: [.14, .55, -.7] }, R: { w: [-.2, .8, .05], e: [-.22, 1.12, -.05], a: [-.22, .09, -.05], k: [-.2, .5, .1], t: [-.24, .03, .1] } },
    ["lats", "biceps", "traps"], [box([.15, .47, 0], [.3, .09, 1.1], "pad"), box([.15, .23, -.4], [.08, .46, .08]), box([.15, .23, .4], [.08, .46, .08]), { type: "dumbbell", at: "wR", axis: "x" }]),
  "strength-rowing-machine": m(
    { P: [0, .6, 0], pitch: 10, L: { a: [.14, .25, .45], k: [.14, .6, .4], t: [.15, .2, .58], w: [.2, 1.05, .55], e: [.25, 1.0, .3] } },
    { P: [0, .6, 0], pitch: 0, L: { a: [.14, .25, .45], k: [.14, .6, .4], t: [.15, .2, .58], w: [.22, 1.02, .15], e: [.3, 1.05, -.15] } },
    ["lats", "traps", "biceps"], [box([0, .52, .02], [.4, .08, .42], "pad"), box([0, 1.0, .36], [.36, .4, .08], "pad"), box([0, 1.0, .75], [.5, 2.0, .12]), box([0, .2, .55], [.4, .04, .2]), bar(.6, 0)]),
  "strength-tirage-vertical-poulie": m(
    { P: [0, .58, 0], pitch: -10, L: { a: [.12, .09, .45], k: [.12, .58, .42], t: [.13, .03, .6], w: [.42, 1.52, .08], e: [.4, 1.3, 0] } },
    { P: [0, .58, 0], pitch: -14, L: { a: [.12, .09, .45], k: [.12, .58, .42], t: [.13, .03, .6], w: [.42, 1.12, .12], e: [.4, .85, -.05] } },
    ["lats", "biceps", "traps"], [box([0, .5, .1], [.4, .08, .42], "pad"), rod([-.25, .7, .42], [.25, .7, .42], .05), box([0, 1.2, -.3], [.3, 2.4, .14]), rod([0, 2.35, -.3], [0, 2.35, .1], .03), cable([0, 2.35, .1]), bar(1.2, 0)]),
  "strength-tirage-horizontal-poulie": m(
    { P: [0, .45, 0], pitch: 15, L: { a: [.14, .3, .75], k: [.14, .6, .45], t: [.15, .4, .78], w: [.08, .8, .58], e: [.18, .85, .3] } },
    { P: [0, .45, 0], pitch: -5, L: { a: [.14, .3, .75], k: [.14, .6, .45], t: [.15, .4, .78], w: [.08, .78, .18], e: [.2, .85, -.2] } },
    ["lats", "traps", "biceps"], [box([0, .38, -.1], [.36, .08, 1.0], "pad"), box([0, .3, .84], [.5, .5, .05]), ...tower(1.1, 0, 1.0), cable([0, .35, 1.02]), bar(.3, 0)]),
  "strength-souleve-de-terre": m(
    { P: [0, .58, -.2], pitch: 55, L: { a: [.14, .09, 0], k: [.16, .45, .3], t: [.17, .03, .15], w: [.22, .29, .16], e: [.24, .55, .12] } },
    standing({ a: [.14, .09, 0], t: [.17, .03, .15], w: [.22, .84, .08], e: [.22, 1.1, -.05] }),
    ["glutes", "hamstrings", "lowerBack", "quads", "traps"], [bar()], 3.0),
  "strength-pull-over-poulie": m(
    standing({ ...hingeLegs, w: [.17, 1.72, .55], e: [.2, 1.6, .3] }, 25, [0, .95, -.05]), standing({ ...hingeLegs, w: [.17, .92, .3], e: [.2, 1.1, .1] }, 25, [0, .95, -.05]),
    ["lats", "triceps"], [...tower(1.1), cable([0, 2.1, 1.05]), bar(.5, 0)]),
  "strength-hyperextensions": m(
    { P: [0, 1.0, -.05], pitch: 150, L: { arm: "chest", a: [.12, .4, -.62], k: [.12, .66, -.34], t: [.13, .32, -.75] } },
    { P: [0, 1.0, -.05], pitch: 43, L: { arm: "chest", a: [.12, .4, -.62], k: [.12, .66, -.34], t: [.13, .32, -.75] } },
    ["lowerBack", "glutes", "hamstrings"], [box([0, .78, -.3], [.36, .08, .5], "pad", [0, .73, .68]), rod([-.2, .36, -.58], [.2, .36, -.58], .05), box([0, .35, -.4], [.1, .7, .1]), box([0, .03, -.4], [.5, .06, .9])]),

  // Shoulders
  "strength-developpe-militaire-barre": m(standing({ w: [.27, 1.47, .12], e: [.32, 1.3, .18] }), standing({ w: [.26, 2.0, .02], e: [.35, 1.75, 0] }), ["delts", "triceps", "traps"], [bar()]),
  "strength-developpe-epaules-halteres": m(seated({ w: [.34, 1.18, .03], e: [.4, .95, 0] }), seated({ w: [.18, 1.58, 0], e: [.32, 1.35, 0] }), ["delts", "triceps"], [...inclineBench(88, .02), ...dumbbells("x")]),
  "strength-elevations-laterales": m(standing({ w: [.24, .88, .06], e: [.24, 1.15, -.05] }), standing({ w: [.72, 1.42, .05], e: [.47, 1.48, 0] }), ["delts", "traps"], dumbbells("z")),
  "strength-elevations-frontales": m(standing({ w: [.2, .88, .08], e: [.21, 1.15, -.05] }), standing({ w: [.2, 1.45, .54], e: [.2, 1.5, .3] }), ["delts"], dumbbells("x")),
  "strength-oiseau-halteres": m(
    standing({ ...hingeLegs, w: [.17, .55, .32], e: [.25, .8, .3] }, 70, [0, .92, -.12]), standing({ ...hingeLegs, w: [.66, 1.0, .3], e: [.45, 1.1, .28] }, 70, [0, .92, -.12]),
    ["delts", "traps"], dumbbells("z")),
  "strength-face-pull": m(standing({ w: [.1, 1.55, .58], e: [.2, 1.5, .3] }), standing({ w: [.18, 1.62, .18], e: [.42, 1.55, .02] }), ["delts", "traps"], [...tower(1.2), cable([0, 1.65, 1.13]), { type: "rope", at: "mid" }]),
  "strength-shrugs-halteres": m(standing({ w: [.24, .86, .03], e: [.25, 1.1, -.08] }), { ...standing({ w: [.24, .93, .03], e: [.25, 1.17, -.08] }), shrug: .06 }, ["traps"], dumbbells("z"), 2.0),
  "strength-arnold-press": m(seated({ w: [.15, 1.3, .18], e: [.18, 1.05, .22] }), seated({ w: [.18, 1.58, 0], e: [.33, 1.33, 0] }), ["delts", "triceps"], [...inclineBench(88, .02), ...dumbbells("x")]),

  // Arms
  "strength-curl-barre": curl([bar(1.2, .14)]),
  "strength-curl-barre-ez": curl([bar(1.2, .12)]),
  "strength-curl-halteres": curl(dumbbells("x")),
  "strength-curl-marteau": m(standing({ w: [.22, .9, .03], e: [.21, 1.15, -.04] }), standing({ w: [.22, 1.37, .12], e: [.21, 1.12, -.1] }), ["biceps", "forearms"], dumbbells("grip"), 2.4),
  "strength-curl-incline": m(
    { P: [0, .55, .15], pitch: -45, L: { ...benchLegs, w: [.22, .33, -.18], e: [.22, .6, -.25] } },
    { P: [0, .55, .15], pitch: -45, L: { ...benchLegs, w: [.22, .78, 0], e: [.22, .58, -.22] } },
    ["biceps"], [...inclineBench(45), ...dumbbells("x")]),
  "strength-curl-pupitre-larry-scott": m(
    seated({ w: [.19, .75, .57], e: [.19, .89, .35] }, 15), seated({ w: [.19, 1.11, .43], e: [.19, .89, .35] }, 15),
    ["biceps"], [box([0, .52, .02], [.4, .08, .42], "pad"), box([0, .84, .3], [.6, .05, .32], "pad", [0, -.6, .8]), box([0, .4, .45], [.08, .8, .08]), bar(1.0, .12)]),
  "strength-curl-poulie-basse": m(standing({ w: [.16, .88, .1], e: [.18, 1.15, -.06] }, 0), standing({ w: [.16, 1.36, .22], e: [.18, 1.12, -.08] }), ["biceps", "forearms"], [...tower(.75, 0, 1.4), cable([0, .15, .68]), bar(.5, 0)], 2.4),
  "strength-barre-au-front": m(supine({ w: [.14, .73, -.52], e: [.17, .83, -.29] }), supine({ w: [.14, 1.08, -.37], e: [.17, .83, -.29] }), ["triceps"], [...flatBench(), bar(1.0, .12)]),
  "strength-extension-poulie-haute-corde": m(standing({ w: [.12, 1.31, .26], e: [.2, 1.15, .05] }, 10), standing({ w: [.14, .93, .18], e: [.2, 1.15, .05] }, 10), ["triceps"], [...tower(.45, 0, 2.2), cable([0, 2.05, .4]), { type: "rope", at: "mid" }], 2.2),
  "strength-extension-poulie-haute-barre": m(standing({ w: [.16, 1.31, .26], e: [.2, 1.15, .05] }, 10), standing({ w: [.16, .93, .18], e: [.2, 1.15, .05] }, 10), ["triceps"], [...tower(.45, 0, 2.2), cable([0, 2.05, .4]), bar(.45, 0)], 2.2),
  "strength-extension-nuque-haltere": m(seated({ w: [.07, 1.12, -.18], e: [.15, 1.33, -.02] }), seated({ w: [.07, 1.59, -.02], e: [.15, 1.33, -.02] }), ["triceps"], [...inclineBench(88, .02), { type: "dumbbell", at: "mid", axis: "y", size: 1.3 }]),
  "strength-dips-triceps": m(
    { P: [0, 1.3, -.02], pitch: 0, L: { w: [.27, 1.22, .02], e: [.24, 1.48, -.1], a: [.1, .6, -.3], k: [.11, .86, .14], t: [.1, .55, -.42] } },
    { P: [0, .99, -.04], pitch: 12, L: { w: [.27, 1.22, .02], e: [.27, 1.4, -.25], a: [.1, .3, -.32], k: [.11, .55, .12], t: [.1, .25, -.44] } },
    ["triceps", "pecs", "delts"], dipRig),
  "strength-kickback-haltere": m(
    standing({ ...hingeLegs, k: [.14, .48, .22], w: [.22, .77, .03], e: [.21, 1.03, .01] }, 75, [0, .88, -.12]), standing({ ...hingeLegs, k: [.14, .48, .22], w: [.22, 1.06, -.25], e: [.21, 1.03, .01] }, 75, [0, .88, -.12]),
    ["triceps"], dumbbells("grip"), 2.2),
  "strength-developpe-couche-prise-serree": benchPress(.16, [bar()]),

  // Legs
  "strength-squat": m(
    standing({ ...squatLegs([.12, .51, .08]), arm: "barBack" }),
    { P: [0, .6, -.3], pitch: 40, L: { ...squatLegs([.18, .5, .35]), arm: "barBack" } },
    ["quads", "glutes", "abs"], [bar()], 3.0),
  "strength-front-squat": m(
    standing({ ...squatLegs([.12, .51, .08]), w: [.2, 1.45, .16], e: [.22, 1.38, .4] }),
    { P: [0, .6, -.22], pitch: 20, L: { ...squatLegs([.18, .52, .38]), w: [.2, 1.04, .08], e: [.22, .98, .32] } },
    ["quads", "glutes", "abs"], [bar()], 3.0),
  "strength-presse-a-cuisses": m(
    { P: [0, .5, 0], pitch: -45, L: { w: [.3, .48, .05], e: [.32, .62, -.1], a: [.16, .73, .47], k: [.18, .98, .25], t: [.16, .87, .39] } },
    { P: [0, .5, 0], pitch: -45, L: { w: [.3, .48, .05], e: [.32, .62, -.1], a: [.16, .89, .75], k: [.18, .9, .4], t: [.16, 1.03, .67] } },
    ["quads", "glutes"], [box([0, .42, .05], [.42, .08, .45], "pad"), box([0, .62, -.25], [.42, .07, .6], "pad", [0, .7, -.7]), { type: "plate", between: ["aL", "aR"], normal: [0, -.5, -.866], size: [.6, .45] }, rod([-.35, .3, .2], [-.35, 1.0, 1.1], .03, "steel"), rod([.35, .3, .2], [.35, 1.0, 1.1], .03, "steel"), box([0, .15, .3], [.5, .3, .9])], 3.0),
  "strength-leg-extension": m(
    { P: [0, .62, 0], pitch: -10, L: { ...handles(), a: [.12, .18, .48], k: [.12, .58, .42], t: [.13, .12, .62] } },
    { P: [0, .62, 0], pitch: -10, L: { ...handles(), a: [.12, .6, .86], k: [.12, .62, .42], t: [.13, .74, .9] } },
    ["quads"], [box([0, .52, .15], [.42, .08, .5], "pad"), box([0, .9, -.14], [.42, .65, .08], "pad", [0, .98, -.17]), { type: "pad", seg: ["kL", "aL"], t: .88, r: .05, length: .5, offset: .05 }, box([0, .25, .1], [.3, .5, .3])]),
  "strength-fentes-marchees": m(
    standing({ w: [.24, .86, .03], e: [.25, 1.1, -.08] }),
    { P: [0, .55, -.05], pitch: 0, L: { w: [.24, .45, .0], e: [.25, .7, -.08], a: [.12, .09, .4], k: [.12, .45, .5], t: [.13, .03, .55] }, R: { w: [-.24, .45, .0], e: [-.25, .7, -.08], a: [-.12, .14, -.55], k: [-.12, .1, -.15], t: [-.12, .02, -.42] } },
    ["quads", "glutes", "hamstrings"], dumbbells("z"), 2.8),
  "strength-squat-bulgare": m(
    { P: [0, .95, 0], pitch: 5, L: { w: [.24, .84, .05], e: [.25, 1.1, -.06], a: [.12, .09, .25], k: [.12, .5, .4], t: [.13, .03, .4] }, R: { w: [-.24, .84, .05], e: [-.25, 1.1, -.06], a: [-.12, .52, -.55], k: [-.12, .35, -.25], t: [-.12, .48, -.7] } },
    { P: [0, .58, -.02], pitch: 12, L: { w: [.24, .48, .05], e: [.25, .72, -.06], a: [.12, .09, .25], k: [.13, .45, .55], t: [.13, .03, .4] }, R: { w: [-.24, .48, .05], e: [-.25, .72, -.06], a: [-.12, .52, -.55], k: [-.12, .2, -.2], t: [-.12, .48, -.7] } },
    ["quads", "glutes"], [box([-.12, .43, -.65], [.5, .08, .35], "pad"), box([-.12, .2, -.65], [.08, .4, .08]), ...dumbbells("z")], 2.8),
  "strength-hack-squat": m(
    { P: [0, 1.0, 0], pitch: -20, L: { a: [.14, .12, .3], k: [.14, .55, .38], t: [.16, .06, .44], w: [.28, 1.45, -.02], e: [.35, 1.25, 0] } },
    { P: [0, .62, -.14], pitch: -20, L: { a: [.14, .12, .3], k: [.16, .55, .45], t: [.16, .06, .44], w: [.28, 1.07, -.16], e: [.35, .87, -.14] } },
    ["quads", "glutes"], [{ type: "torsoPad", size: [.42, .75, .06] }, rod([-.3, .1, -.4], [-.3, 2.0, -.1], .035, "steel"), rod([.3, .1, -.4], [.3, 2.0, -.1], .035, "steel"), box([0, .05, .3], [.6, .1, .5])], 3.0),
  "strength-leg-curl-allonge": m(
    { P: [0, .62, 0], pitch: 90, head: -20, L: { w: [.25, .5, .65], e: [.3, .58, .5], a: [.12, .6, -.86], k: [.12, .55, -.45], t: [.13, .46, -.9] } },
    { P: [0, .62, 0], pitch: 90, head: -20, L: { w: [.25, .5, .65], e: [.3, .58, .5], a: [.12, 1.02, -.4], k: [.12, .58, -.47], t: [.13, 1.1, -.28] } },
    ["hamstrings", "calves"], [box([0, .53, -.05], [.4, .08, 1.5], "pad"), { type: "pad", seg: ["kL", "aL"], t: .92, r: .05, length: .5, offset: -.05 }, box([0, .25, -.05], [.3, .5, .3])]),
  "strength-leg-curl-assis": m(
    seated({ ...handles(), a: [.12, .58, .86], k: [.12, .6, .42], t: [.13, .72, .9] }, -10),
    seated({ ...handles(), a: [.12, .18, .3], k: [.12, .6, .45], t: [.13, .1, .44] }, -10),
    ["hamstrings"], [box([0, .52, .15], [.42, .08, .5], "pad"), box([0, .9, -.14], [.42, .65, .08], "pad"), rod([-.25, .72, .35], [.25, .72, .35], .05), { type: "pad", seg: ["kL", "aL"], t: .9, r: .05, length: .5, offset: -.05 }]),
  "strength-souleve-de-terre-jambes-tendues": m(
    standing({ a: [.13, .09, 0], k: [.13, .5, .08], w: [.22, .84, .08], e: [.22, 1.1, -.05] }),
    { P: [0, .92, -.16], pitch: 80, L: { a: [.13, .09, 0], k: [.13, .5, .08], w: [.22, .47, .25], e: [.24, .74, .2] } },
    ["hamstrings", "glutes", "lowerBack"], [bar()], 3.0),
  "strength-good-morning": m(standing({ arm: "barBack", a: [.14, .09, 0], k: [.14, .5, .1] }), { P: [0, .96, -.18], pitch: 75, L: { arm: "barBack", a: [.14, .09, 0], k: [.15, .5, .14] } }, ["hamstrings", "lowerBack", "glutes"], [bar()], 3.0),
  "strength-hip-thrust": m(
    { P: [0, .3, .1], pitch: -70, head: 20, L: { w: [.32, .42, .12], e: [.35, .6, -.1], a: [.16, .09, .55], k: [.16, .5, .5], t: [.17, .03, .7] } },
    { P: [0, .55, .1], pitch: -90, head: 35, L: { w: [.32, .68, .1], e: [.35, .85, -.1], a: [.16, .09, .55], k: [.16, .5, .5], t: [.17, .03, .7] } },
    ["glutes", "hamstrings"], [box([0, .38, -.45], [1.0, .08, .35], "pad"), box([0, .18, -.45], [.9, .36, .3]), bar()], 2.6),
  "strength-abduction-machine": m(
    seated({ ...handles(), a: [.1, .16, .48], k: [.1, .55, .45], t: [.11, .1, .62] }, -10),
    seated({ ...handles(), a: [.28, .16, .44], k: [.32, .55, .38], t: [.3, .1, .58] }, -10),
    ["glutes"], [box([0, .52, .15], [.42, .08, .5], "pad"), box([0, .9, -.14], [.42, .65, .08], "pad"), { type: "pad", seg: ["hL", "kL"], t: .85, r: .05, length: .25, out: .09 }, { type: "pad", seg: ["hR", "kR"], t: .85, r: .05, length: .25, out: .09 }]),
  "strength-kickback-poulie": m(
    { P: [0, .95, -.05], pitch: 25, L: { w: [.2, 1.2, .55], e: [.3, 1.2, .35], a: [.12, .2, .1], k: [.12, .55, .25], t: [.13, .12, .22] }, R: { w: [-.2, 1.2, .55], e: [-.3, 1.2, .35], a: [-.12, .09, 0], k: [-.12, .5, .15], t: [-.13, .03, .15] } },
    { P: [0, .95, -.05], pitch: 25, L: { w: [.2, 1.2, .55], e: [.3, 1.2, .35], a: [.12, .45, -.75], k: [.12, .7, -.4], t: [.13, .35, -.85] }, R: { w: [-.2, 1.2, .55], e: [-.3, 1.2, .35], a: [-.12, .09, 0], k: [-.12, .5, .15], t: [-.13, .03, .15] } },
    ["glutes", "hamstrings"], [...tower(.62, 0, 1.6), rod([-.3, 1.2, .55], [.3, 1.2, .55], .02, "steel"), cable([0, .12, .55], "aL")], 2.4),
  "strength-mollets-debout": m(
    standing({ a: [.11, .13, 0], k: [.11, .55, .1], t: [.12, .09, .15] }, 0, [0, 1.02, 0]), standing({ a: [.11, .22, 0], k: [.11, .62, .1], t: [.12, .11, .15] }, 0, [0, 1.11, 0]),
    ["calves"], [box([0, .045, .17], [.6, .09, .22], "pad")], 1.8),
  "strength-mollets-assis": m(
    { P: [0, .55, 0], pitch: 5, L: { w: [.18, .62, .42], e: [.25, .8, .2], a: [.12, .12, .45], k: [.12, .55, .45], t: [.13, .1, .6] } },
    { P: [0, .55, 0], pitch: 5, L: { w: [.18, .67, .42], e: [.25, .85, .2], a: [.12, .2, .45], k: [.12, .6, .45], t: [.13, .12, .6] } },
    ["calves"], [box([0, .46, .05], [.42, .08, .45], "pad"), { type: "pad", seg: ["hL", "kL"], t: .92, r: .05, length: .5, offset: .06 }, box([0, .05, .58], [.5, .1, .2])], 1.8),
  "strength-mollets-a-la-presse": m(
    { P: [0, .5, 0], pitch: -45, L: { w: [.3, .48, .05], e: [.32, .62, -.1], a: [.16, .86, .7], k: [.18, .9, .4], t: [.16, 1.0, .62] } },
    { P: [0, .5, 0], pitch: -45, L: { w: [.3, .48, .05], e: [.32, .62, -.1], a: [.16, .9, .76], k: [.18, .9, .42], t: [.16, 1.07, .73] } },
    ["calves"], [box([0, .42, .05], [.42, .08, .45], "pad"), box([0, .62, -.25], [.42, .07, .6], "pad", [0, .7, -.7]), { type: "plate", between: ["tL", "tR"], normal: [0, -.5, -.866], size: [.6, .45] }, rod([-.35, .3, .2], [-.35, 1.0, 1.1], .03, "steel"), rod([.35, .3, .2], [.35, 1.0, 1.1], .03, "steel")], 1.8),

  // Core
  "strength-crunch": m(
    { P: [0, .12, .05], pitch: -90, L: { arm: "head", a: [.16, .09, .55], k: [.16, .45, .4], t: [.17, .03, .7] } },
    { P: [0, .12, .05], pitch: -58, head: 15, L: { arm: "head", a: [.16, .09, .55], k: [.16, .45, .4], t: [.17, .03, .7] } },
    ["abs"], [mat], 2.2),
  "strength-crunch-poulie": m(
    { P: [0, .55, 0], pitch: 10, L: { arm: "face", a: [.12, .08, -.32], k: [.12, .06, .1], t: [.12, .03, -.45] } },
    { P: [0, .55, 0], pitch: 65, head: 10, L: { arm: "face", a: [.12, .08, -.32], k: [.12, .06, .1], t: [.12, .03, -.45] } },
    ["abs", "obliques"], [...tower(.95, 0, 2.1), cable([0, 2.0, .9]), { type: "rope", at: "mid" }, mat], 2.4),
  "strength-releve-de-jambes-suspendu": m(
    { P: [0, 1.24, -.02], pitch: 0, L: { w: [.31, 2.24, .02], e: [.27, 1.97, .02], a: [.11, .37, 0], k: [.11, .8, .08], t: [.12, .31, .12] } },
    { P: [0, 1.27, -.06], pitch: -10, L: { w: [.31, 2.24, .02], e: [.27, 1.97, .02], a: [.11, 1.24, .78], k: [.11, 1.3, .4], t: [.12, 1.29, .93] } },
    ["abs", "obliques", "forearms"], pullupRig, 2.8),
  "strength-gainage-planche": m(
    { P: [0, .27, 0], pitch: 82, L: { w: [.15, .04, .71], e: [.19, 0, .45], a: [.11, .16, -.86], k: [.11, .22, -.45], t: [.12, .01, -.9] } },
    { P: [0, .29, 0], pitch: 82, L: { w: [.15, .04, .71], e: [.19, 0, .45], a: [.11, .16, -.86], k: [.11, .22, -.45], t: [.12, .01, -.9] } },
    ["abs", "obliques", "delts"], [mat], 3.2),
  "strength-roue-abdominale": m(
    { P: [0, .55, -.03], pitch: 70, L: { w: [.12, .12, .4], e: [.16, .35, .35], a: [.12, .08, -.52], k: [.12, 0, -.1], t: [.12, .02, -.62] } },
    { P: [0, .3, .2], pitch: 95, L: { w: [.12, .12, 1.05], e: [.16, .3, .85], a: [.12, .08, -.52], k: [.12, 0, -.1], t: [.12, .02, -.62] } },
    ["abs", "lats", "obliques"], [mat, { type: "wheel", at: "mid" }], 3.0),
  "strength-russian-twist": m(
    { P: [0, .12, 0], pitch: -45, twist: 35, L: { arm: "front", a: [.12, .25, .5], k: [.13, .45, .35], t: [.13, .27, .64] } },
    { P: [0, .12, 0], pitch: -45, twist: -35, L: { arm: "front", a: [.12, .25, .5], k: [.13, .45, .35], t: [.13, .27, .64] } },
    ["obliques", "abs"], [mat, { type: "dumbbell", at: "mid", axis: "x" }], 2.4),

  // Forearms and carries
  "strength-curl-poignets": m(
    { P: [0, .5, 0], pitch: 25, L: { a: [.14, .09, .48], k: [.12, .5, .45], t: [.15, .03, .62], w: [.14, .56, .58], e: [.14, .62, .3] } },
    { P: [0, .5, 0], pitch: 25, L: { a: [.14, .09, .48], k: [.12, .5, .45], t: [.15, .03, .62], w: [.14, .63, .58], e: [.14, .62, .3] } },
    ["forearms"], [box([0, .42, -.05], [.4, .08, .45], "pad"), box([0, .2, -.05], [.08, .4, .08]), bar(.5, .1)], 1.6),
  "strength-curl-inverse": curl([bar(1.2, .14)]),
  "strength-marche-du-fermier": m(
    { P: [0, .95, 0], pitch: 3, L: { w: [.24, .84, .03], e: [.25, 1.1, -.08], a: [.11, .09, .25], k: [.12, .5, .35], t: [.12, .07, .4] }, R: { w: [-.24, .84, .03], e: [-.25, 1.1, -.08], a: [-.11, .14, -.22], k: [-.12, .5, 0], t: [-.12, .02, -.1] } },
    { P: [0, .95, 0], pitch: 3, L: { w: [.24, .84, .03], e: [.25, 1.1, -.08], a: [.11, .14, -.22], k: [.12, .5, 0], t: [.12, .02, -.1] }, R: { w: [-.24, .84, .03], e: [-.25, 1.1, -.08], a: [-.11, .09, .25], k: [-.12, .5, .35], t: [-.12, .07, .4] } },
    ["forearms", "traps", "abs"], dumbbells("z"), 1.6),
};

export function motionFor(key: string): Motion | null {
  return Object.hasOwn(MOTIONS, key) ? MOTIONS[key] : null;
}
