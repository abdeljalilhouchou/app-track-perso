/**
 * The 3D demonstrations of the built-in strength exercises (keys from builtinKey): which muscles
 * work and how hard, and the rhythm of a repetition. Light on purpose: lists and thumbnails read
 * it. The positions live in moves.ts, loaded with the 3D only.
 */
export type MuscleId = "pecs" | "lats" | "traps" | "delts" | "deltFront" | "deltRear" | "biceps" | "triceps" | "forearms" | "abs" | "obliques" | "lowerBack" | "glutes" | "quads" | "hamstrings" | "calves" | "adductors";
/** What the person does, shown in turn on the picture. */
export type Cue = "lower" | "raise" | "push" | "pull" | "return" | "open" | "close" | "squeeze" | "hold" | "stretch" | "extend" | "curl" | "roll" | "left" | "right" | "step" | "walk";
export type Breath = "in" | "out" | "brace" | "calm";
/** keys: [second, place in the movement 0–1, effort 0–1]; phases: [what to do, breathing, from second]. */
export type Rhythm = { keys: [number, number, number][]; phases: [Cue, Breath, number][] };
export type Demonstration = { work: Partial<Record<MuscleId, number>>; rhythm: Rhythm };

/** The load goes down first: presses, squats, dips. */
const lowerFirst = (down: Cue, bottom: Cue, up: Cue): Rhythm => ({ keys: [[0, 0, .35], [.4, 0, .4], [2.6, 1, .72], [2.95, 1, .85], [3.2, .97, 1], [4.3, 0, .9], [4.7, 0, .35]], phases: [[down, "in", 0], [bottom, "brace", 2.6], [up, "out", 2.95]] });
/** The effort comes first: curls, pulls, raises. */
const effortFirst = (go: Cue, top: Cue, back: Cue): Rhythm => ({ keys: [[0, 0, .25], [.35, 0, .5], [1.6, 1, 1], [2.1, 1, .95], [4.2, 0, .5], [4.6, 0, .25]], phases: [[go, "out", 0], [top, "brace", 1.6], [back, "in", 2.1]] });
const press = lowerFirst("lower", "hold", "push"), squat = lowerFirst("lower", "hold", "push"), fly = lowerFirst("open", "stretch", "close"), dip = press, hinge = lowerFirst("lower", "stretch", "raise");
const raise = effortFirst("raise", "squeeze", "lower"), pull = effortFirst("pull", "squeeze", "return"), overhead = effortFirst("push", "hold", "lower"), extend = effortFirst("extend", "squeeze", "return"), close = effortFirst("close", "squeeze", "open"), open = effortFirst("open", "squeeze", "close"), crunch = effortFirst("curl", "squeeze", "return"), pulldown = effortFirst("lower", "squeeze", "return"), curlIn = effortFirst("curl", "squeeze", "lower");
const still: Rhythm = { keys: [[0, 0, .85], [2.2, 1, 1], [4.4, 0, .85]], phases: [["hold", "calm", 0]] };
const sides: Rhythm = { keys: [[0, 0, .8], [.25, 0, 1], [1.35, 1, .8], [1.6, 1, 1], [2.7, 0, .8]], phases: [["left", "out", 0], ["right", "out", 1.35]] };
const walking: Rhythm = { keys: [[0, 0, .85], [2.6, 1, .85]], phases: [["walk", "calm", 0]] };
const rollOut: Rhythm = { keys: [[0, 0, .5], [.3, 0, .6], [2.4, 1, 1], [2.8, 1, 1], [4.4, 0, .7], [4.8, 0, .5]], phases: [["roll", "in", 0], ["hold", "brace", 2.4], ["pull", "out", 2.8]] };
const lunge: Rhythm = { keys: [[0, 0, .2], [.3, 0, .25], [2, 1, .8], [2.35, 1, 1], [3.7, 0, .7], [4.1, 0, .2]], phases: [["step", "in", 0], ["hold", "brace", 2], ["push", "out", 2.35]] };

const show = (work: Demonstration["work"], rhythm: Rhythm): Demonstration => ({ work, rhythm });
const curl = show({ biceps: 1, forearms: .6, deltFront: .25 }, raise);

const DEMONSTRATIONS: Record<string, Demonstration> = {
  // Chest
  "strength-developpe-couche-barre": show({ pecs: 1, triceps: .72, deltFront: .66 }, press),
  "strength-developpe-couche-halteres": show({ pecs: 1, triceps: .62, deltFront: .66 }, press),
  "strength-developpe-incline-barre": show({ pecs: 1, deltFront: .85, triceps: .7 }, press),
  "strength-developpe-incline-halteres": show({ pecs: 1, deltFront: .85, triceps: .62 }, press),
  "strength-developpe-decline": show({ pecs: 1, triceps: .75, deltFront: .45 }, press),
  "strength-ecarte-halteres": show({ pecs: 1, deltFront: .6, biceps: .3 }, fly),
  "strength-ecarte-poulie-vis-a-vis": show({ pecs: 1, deltFront: .6, biceps: .28 }, close),
  "strength-pec-deck-butterfly": show({ pecs: 1, deltFront: .55 }, close),
  "strength-pompes": show({ pecs: 1, triceps: .75, deltFront: .65, abs: .5 }, press),
  "strength-dips-pectoraux": show({ pecs: 1, triceps: .85, deltFront: .65 }, dip),
  "strength-pull-over-haltere": show({ lats: 1, pecs: .85, triceps: .45 }, lowerFirst("stretch", "hold", "raise")),
  // Back
  "strength-tractions": show({ lats: 1, biceps: .75, forearms: .55, traps: .5 }, effortFirst("raise", "squeeze", "lower")),
  "strength-tractions-prise-neutre": show({ lats: 1, biceps: .85, forearms: .6, traps: .45 }, effortFirst("raise", "squeeze", "lower")),
  "strength-rowing-barre": show({ lats: 1, traps: .85, deltRear: .6, biceps: .6, lowerBack: .55 }, pull),
  "strength-rowing-haltere-unilateral": show({ lats: 1, traps: .7, biceps: .6, deltRear: .55 }, pull),
  "strength-rowing-machine": show({ lats: 1, traps: .85, biceps: .6, deltRear: .6 }, pull),
  "strength-tirage-vertical-poulie": show({ lats: 1, biceps: .7, traps: .5, forearms: .4 }, pull),
  "strength-tirage-horizontal-poulie": show({ lats: 1, traps: .85, biceps: .6, deltRear: .45 }, pull),
  "strength-souleve-de-terre": show({ glutes: 1, hamstrings: .85, lowerBack: .85, quads: .7, traps: .6, forearms: .5 }, effortFirst("push", "squeeze", "lower")),
  "strength-pull-over-poulie": show({ lats: 1, triceps: .4, deltRear: .3 }, pulldown),
  "strength-hyperextensions": show({ lowerBack: 1, glutes: .85, hamstrings: .65 }, raise),
  // Shoulders
  "strength-developpe-militaire-barre": show({ deltFront: 1, delts: .85, triceps: .7, traps: .4 }, overhead),
  "strength-developpe-epaules-halteres": show({ deltFront: 1, delts: .85, triceps: .65 }, overhead),
  "strength-elevations-laterales": show({ delts: 1, traps: .4 }, raise),
  "strength-elevations-frontales": show({ deltFront: 1, delts: .35 }, raise),
  "strength-oiseau-halteres": show({ deltRear: 1, traps: .65 }, raise),
  "strength-face-pull": show({ deltRear: 1, traps: .75, biceps: .3 }, pull),
  "strength-shrugs-halteres": show({ traps: 1, forearms: .45 }, raise),
  "strength-arnold-press": show({ deltFront: 1, delts: .85, triceps: .65 }, overhead),
  // Arms
  "strength-curl-barre": curl,
  "strength-curl-barre-ez": curl,
  "strength-curl-halteres": curl,
  "strength-curl-marteau": show({ biceps: .85, forearms: 1, deltFront: .2 }, raise),
  "strength-curl-incline": show({ biceps: 1, forearms: .45 }, raise),
  "strength-curl-pupitre-larry-scott": show({ biceps: 1, forearms: .5 }, raise),
  "strength-curl-poulie-basse": show({ biceps: 1, forearms: .55 }, raise),
  "strength-barre-au-front": show({ triceps: 1, forearms: .25 }, lowerFirst("lower", "stretch", "extend")),
  "strength-extension-poulie-haute-corde": show({ triceps: 1, forearms: .3 }, extend),
  "strength-extension-poulie-haute-barre": show({ triceps: 1, forearms: .3 }, extend),
  "strength-extension-nuque-haltere": show({ triceps: 1 }, extend),
  "strength-dips-triceps": show({ triceps: 1, pecs: .6, deltFront: .6 }, dip),
  "strength-kickback-haltere": show({ triceps: 1, deltRear: .3 }, extend),
  "strength-developpe-couche-prise-serree": show({ triceps: 1, pecs: .75, deltFront: .6 }, press),
  // Legs
  "strength-squat": show({ quads: 1, glutes: .92, adductors: .55, hamstrings: .42, lowerBack: .4 }, squat),
  "strength-front-squat": show({ quads: 1, glutes: .8, adductors: .45, abs: .4 }, squat),
  "strength-presse-a-cuisses": show({ quads: 1, glutes: .75, adductors: .5, hamstrings: .35 }, squat),
  "strength-leg-extension": show({ quads: 1 }, extend),
  "strength-fentes-marchees": show({ quads: 1, glutes: .95, adductors: .5, hamstrings: .5 }, lunge),
  "strength-squat-bulgare": show({ quads: 1, glutes: .95, adductors: .5, hamstrings: .4 }, squat),
  "strength-hack-squat": show({ quads: 1, glutes: .7, adductors: .4 }, squat),
  "strength-leg-curl-allonge": show({ hamstrings: 1, calves: .45 }, curlIn),
  "strength-leg-curl-assis": show({ hamstrings: 1, calves: .45 }, effortFirst("curl", "squeeze", "return")),
  "strength-souleve-de-terre-jambes-tendues": show({ hamstrings: 1, glutes: .8, lowerBack: .7, forearms: .35 }, hinge),
  "strength-good-morning": show({ hamstrings: 1, glutes: .75, lowerBack: .85 }, hinge),
  "strength-hip-thrust": show({ glutes: 1, hamstrings: .6, quads: .35 }, raise),
  "strength-abduction-machine": show({ glutes: 1 }, open),
  "strength-kickback-poulie": show({ glutes: 1, hamstrings: .55 }, effortFirst("push", "squeeze", "return")),
  "strength-mollets-debout": show({ calves: 1 }, raise),
  "strength-mollets-assis": show({ calves: 1 }, raise),
  "strength-mollets-a-la-presse": show({ calves: 1 }, effortFirst("push", "squeeze", "return")),
  // Core
  "strength-crunch": show({ abs: 1, obliques: .4 }, crunch),
  "strength-crunch-poulie": show({ abs: 1, obliques: .5 }, crunch),
  "strength-releve-de-jambes-suspendu": show({ abs: 1, obliques: .5, forearms: .4 }, raise),
  "strength-gainage-planche": show({ abs: 1, obliques: .7, deltFront: .4, glutes: .4 }, still),
  "strength-roue-abdominale": show({ abs: 1, lats: .6, obliques: .6 }, rollOut),
  "strength-russian-twist": show({ obliques: 1, abs: .8 }, sides),
  // Forearms and carries
  "strength-curl-poignets": show({ forearms: 1 }, raise),
  "strength-curl-inverse": show({ forearms: 1, biceps: .65 }, raise),
  "strength-marche-du-fermier": show({ forearms: 1, traps: .75, abs: .4, obliques: .4 }, walking),
};

export const DEMONSTRATED = Object.keys(DEMONSTRATIONS);
export function demonstrationFor(key: string): Demonstration | null {
  return Object.hasOwn(DEMONSTRATIONS, key) ? DEMONSTRATIONS[key] : null;
}
/** The muscles named to the person, strongest first; the faint ones only light up. */
export const mainMuscles = (demo: Demonstration) => (Object.entries(demo.work) as [MuscleId, number][]).filter(([, w]) => w >= .4).sort((a, b) => b[1] - a[1]);
/** Place in the movement and effort at a time of the repetition. */
export function rhythmAt({ keys }: Rhythm, time: number): [number, number] {
  let i = 0; while (i < keys.length - 2 && time >= keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[i + 1]], u = Math.min(1, Math.max(0, (time - a[0]) / (b[0] - a[0]))), eased = keys.length === 2 ? u : u * u * (3 - 2 * u);
  return [a[1] + (b[1] - a[1]) * eased, a[2] + (b[2] - a[2]) * u];
}
export const duration = (rhythm: Rhythm) => rhythm.keys[rhythm.keys.length - 1][0];

/** The picture of the demonstration, drawn once by scripts/render-exercise-3d.mjs. */
const PICTURES = 1; // raise it when the pictures are drawn again, phones keep them
export const demonstrationPicture = (key: string, small = false) => `/images/exercises/3d/${key}${small ? "-s" : ""}.webp?v=${PICTURES}`;
