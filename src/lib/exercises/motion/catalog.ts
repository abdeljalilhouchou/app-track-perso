/**
 * The 3D demonstrations of the built-in exercises (keys from builtinKey, or "calisthenics-" + the key): which muscles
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

const climbUp = effortFirst("raise", "squeeze", "lower"), deadlift = effortFirst("push", "squeeze", "lower"), curlTop = effortFirst("curl", "squeeze", "return"), skull = lowerFirst("lower", "stretch", "extend"), stepUp = effortFirst("step", "hold", "lower");
const nordic = lowerFirst("lower", "hold", "pull"), reach = effortFirst("extend", "hold", "return"), twist = effortFirst("pull", "squeeze", "return"), pallof = effortFirst("push", "hold", "return");
/** One hard push of the hips, then the weight falls back. */
const swing: Rhythm = { keys: [[0, 0, .6], [.15, 0, 1], [.95, 1, .7], [1.1, 1, .45], [2, 0, .6]], phases: [["push", "out", 0], ["return", "in", 1.05]] };
/** One leg after the other, without a pause. */
const quick: Rhythm = { keys: [[0, 0, .85], [.6, 1, 1], [1.2, 0, .85], [1.8, 1, 1], [2.4, 0, .85]], phases: [["left", "calm", 0], ["right", "calm", .6], ["left", "calm", 1.2], ["right", "calm", 1.8]] };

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
  // Variants: chest
  "strength-developpe-decline-halteres": show({ pecs: 1, triceps: .62, deltFront: .45 }, press),
  "strength-developpe-halteres-serres": show({ pecs: 1, triceps: .75, deltFront: .55 }, press),
  "strength-developpe-assis-machine": show({ pecs: 1, triceps: .68, deltFront: .6 }, press),
  "strength-developpe-couche-smith": show({ pecs: 1, triceps: .7, deltFront: .62 }, press),
  "strength-developpe-incline-smith": show({ pecs: 1, deltFront: .85, triceps: .68 }, press),
  "strength-developpe-debout-poulie": show({ pecs: 1, triceps: .6, deltFront: .6, abs: .4 }, press),
  "strength-developpe-au-sol-barre": show({ pecs: 1, triceps: .85, deltFront: .5 }, press),
  "strength-developpe-au-sol-halteres": show({ pecs: 1, triceps: .8, deltFront: .5 }, press),
  "strength-ecarte-incline-halteres": show({ pecs: 1, deltFront: .7, biceps: .3 }, fly),
  "strength-ecarte-poulie-haute": show({ pecs: 1, deltFront: .45, biceps: .28 }, close),
  "strength-ecarte-poulie-basse": show({ pecs: 1, deltFront: .75, biceps: .35 }, close),
  "strength-pompes-inclinees": show({ pecs: 1, triceps: .65, deltFront: .5, abs: .4 }, press),
  "strength-pompes-declinees": show({ pecs: 1, deltFront: .85, triceps: .75, abs: .5 }, press),
  "strength-pompes-prise-large": show({ pecs: 1, deltFront: .6, triceps: .5, abs: .45 }, press),
  // Back
  "strength-tractions-supination": show({ lats: 1, biceps: .95, forearms: .55, traps: .4 }, climbUp),
  "strength-tractions-prise-large": show({ lats: 1, traps: .6, biceps: .6, forearms: .55 }, climbUp),
  "strength-rowing-inverse": show({ lats: 1, traps: .85, deltRear: .65, biceps: .6, abs: .4 }, pull),
  "strength-rowing-t-bar": show({ lats: 1, traps: .85, deltRear: .55, biceps: .6, lowerBack: .5 }, pull),
  "strength-rowing-pendlay": show({ lats: 1, traps: .9, deltRear: .65, biceps: .55, lowerBack: .6 }, pull),
  "strength-rowing-barre-supination": show({ lats: 1, biceps: .8, traps: .7, lowerBack: .5 }, pull),
  "strength-rowing-halteres-buste-penche": show({ lats: 1, traps: .8, deltRear: .6, biceps: .6, lowerBack: .5 }, pull),
  "strength-rowing-poitrine-appuyee": show({ lats: 1, traps: .9, deltRear: .65, biceps: .55 }, pull),
  "strength-renegade-row": show({ lats: 1, abs: .85, obliques: .7, biceps: .5, deltFront: .4 }, pull),
  "strength-rowing-unilateral-poulie": show({ lats: 1, traps: .75, deltRear: .5, biceps: .6 }, pull),
  "strength-tirage-vertical-prise-serree": show({ lats: 1, biceps: .75, traps: .5, forearms: .4 }, pull),
  "strength-tirage-vertical-supination": show({ lats: 1, biceps: .9, traps: .4, forearms: .4 }, pull),
  "strength-tirage-horizontal-prise-large": show({ traps: 1, lats: .85, deltRear: .8, biceps: .5 }, pull),
  "strength-rack-pull": show({ lowerBack: 1, glutes: .85, traps: .85, hamstrings: .6, forearms: .6 }, deadlift),
  "strength-superman": show({ lowerBack: 1, glutes: .75, deltRear: .4, hamstrings: .4 }, raise),
  // Shoulders
  "strength-developpe-militaire-assis": show({ deltFront: 1, delts: .85, triceps: .7 }, overhead),
  "strength-developpe-epaules-machine": show({ deltFront: 1, delts: .8, triceps: .65 }, overhead),
  "strength-developpe-epaules-smith": show({ deltFront: 1, delts: .8, triceps: .68 }, overhead),
  "strength-developpe-halteres-debout": show({ deltFront: 1, delts: .85, triceps: .65, abs: .4 }, overhead),
  "strength-push-press": show({ deltFront: 1, delts: .85, triceps: .7, quads: .6, glutes: .45 }, overhead),
  "strength-landmine-press": show({ deltFront: 1, pecs: .6, triceps: .65, abs: .4 }, overhead),
  "strength-pompes-piquees": show({ deltFront: 1, delts: .8, triceps: .75, traps: .4 }, press),
  "strength-pompes-en-equilibre": show({ deltFront: 1, delts: .9, triceps: .85, traps: .55 }, press),
  "strength-elevations-laterales-poulie": show({ delts: 1, traps: .35 }, raise),
  "strength-elevations-laterales-assis": show({ delts: 1, traps: .4 }, raise),
  "strength-elevations-frontales-poulie": show({ deltFront: 1, delts: .35 }, raise),
  "strength-elevations-frontales-barre": show({ deltFront: 1, delts: .35, pecs: .25 }, raise),
  "strength-elevations-frontales-disque": show({ deltFront: 1, delts: .35, pecs: .25 }, raise),
  "strength-rowing-menton-barre": show({ delts: 1, traps: .85, biceps: .45, forearms: .35 }, raise),
  "strength-rowing-menton-halteres": show({ delts: 1, traps: .85, biceps: .45 }, raise),
  "strength-oiseau-poulie": show({ deltRear: 1, traps: .65 }, open),
  "strength-oiseau-machine": show({ deltRear: 1, traps: .6 }, open),
  "strength-oiseau-banc-incline": show({ deltRear: 1, traps: .7 }, raise),
  "strength-elevations-en-y": show({ traps: 1, deltRear: .7, delts: .6 }, raise),
  "strength-rotation-externe-poulie": show({ deltRear: 1, forearms: .25 }, open),
  "strength-shrugs-barre": show({ traps: 1, forearms: .5 }, raise),
  // Biceps
  "strength-curl-halteres-alterne": show({ biceps: 1, forearms: .55, deltFront: .25 }, sides),
  "strength-curl-halteres-assis": show({ biceps: 1, forearms: .5 }, raise),
  "strength-curl-concentre": show({ biceps: 1, forearms: .4 }, raise),
  "strength-curl-araignee": show({ biceps: 1, forearms: .5 }, raise),
  "strength-curl-pupitre-haltere": show({ biceps: 1, forearms: .45 }, raise),
  "strength-curl-poulie-haute": show({ biceps: 1, forearms: .45, delts: .3 }, curlTop),
  "strength-curl-marteau-corde": show({ biceps: .85, forearms: 1 }, raise),
  "strength-curl-marteau-croise": show({ biceps: .85, forearms: 1 }, sides),
  "strength-drag-curl": show({ biceps: 1, forearms: .5, deltRear: .3 }, raise),
  // Triceps
  "strength-extension-nuque-corde": show({ triceps: 1, abs: .3 }, extend),
  "strength-extension-nuque-barre-ez": show({ triceps: 1 }, extend),
  "strength-extension-nuque-un-bras": show({ triceps: 1 }, extend),
  "strength-barre-au-front-halteres": show({ triceps: 1, forearms: .25 }, skull),
  "strength-extension-poulie-unilaterale": show({ triceps: 1, forearms: .3 }, extend),
  "strength-extension-poulie-prise-inversee": show({ triceps: 1, forearms: .4 }, extend),
  "strength-kickback-poulie-triceps": show({ triceps: 1, deltRear: .3 }, extend),
  "strength-dips-sur-banc": show({ triceps: 1, deltFront: .6, pecs: .45 }, press),
  "strength-pompes-diamant": show({ triceps: 1, pecs: .8, deltFront: .6, abs: .45 }, press),
  // Quadriceps
  "strength-goblet-squat": show({ quads: 1, glutes: .8, adductors: .5, abs: .4 }, squat),
  "strength-squat-halteres": show({ quads: 1, glutes: .85, adductors: .45, forearms: .4 }, squat),
  "strength-squat-sumo-haltere": show({ quads: 1, adductors: .95, glutes: .9 }, squat),
  "strength-squat-smith": show({ quads: 1, glutes: .8, adductors: .45 }, squat),
  "strength-box-squat": show({ quads: .9, glutes: 1, hamstrings: .55, lowerBack: .45 }, squat),
  "strength-squat-zercher": show({ quads: 1, glutes: .85, abs: .55, biceps: .4 }, squat),
  "strength-overhead-squat": show({ quads: 1, glutes: .8, delts: .6, traps: .5, abs: .5 }, squat),
  "strength-thruster": show({ quads: 1, glutes: .8, deltFront: .85, triceps: .6 }, squat),
  "strength-squat-pistol": show({ quads: 1, glutes: .95, adductors: .5, abs: .4 }, squat),
  "strength-fentes-arriere": show({ quads: 1, glutes: .95, adductors: .45, hamstrings: .5 }, lunge),
  "strength-fentes-statiques": show({ quads: 1, glutes: .9, adductors: .5, hamstrings: .4 }, squat),
  "strength-fentes-laterales": show({ quads: 1, adductors: .9, glutes: .9 }, squat),
  "strength-montees-sur-banc": show({ quads: 1, glutes: .95, hamstrings: .45, calves: .4 }, stepUp),
  "strength-sissy-squat": show({ quads: 1, abs: .4 }, squat),
  "strength-chaise-au-mur": show({ quads: 1, glutes: .5, adductors: .4 }, still),
  "strength-presse-a-cuisses-une-jambe": show({ quads: 1, glutes: .8, adductors: .5 }, squat),
  // Hamstrings
  "strength-souleve-de-terre-roumain-barre": show({ hamstrings: 1, glutes: .9, lowerBack: .7, forearms: .45 }, hinge),
  "strength-souleve-de-terre-roumain-halteres": show({ hamstrings: 1, glutes: .9, lowerBack: .6, forearms: .4 }, hinge),
  "strength-souleve-de-terre-une-jambe": show({ hamstrings: 1, glutes: .95, lowerBack: .55, abs: .4 }, hinge),
  "strength-nordic-curl": show({ hamstrings: 1, glutes: .5, calves: .45, abs: .4 }, nordic),
  "strength-leg-curl-debout": show({ hamstrings: 1, calves: .45 }, curlIn),
  "strength-swing-kettlebell": show({ glutes: 1, hamstrings: .9, lowerBack: .6, abs: .5, deltFront: .35 }, swing),
  // Glutes
  "strength-souleve-de-terre-sumo": show({ glutes: 1, adductors: .9, quads: .75, hamstrings: .7, lowerBack: .6, traps: .45 }, deadlift),
  "strength-souleve-de-terre-trap-bar": show({ glutes: 1, quads: .9, hamstrings: .7, traps: .6, lowerBack: .6, forearms: .5 }, deadlift),
  "strength-pont-fessier": show({ glutes: 1, hamstrings: .6 }, raise),
  "strength-hip-thrust-une-jambe": show({ glutes: 1, hamstrings: .65, abs: .35 }, raise),
  "strength-pull-through-poulie": show({ glutes: 1, hamstrings: .8, lowerBack: .45 }, hinge),
  "strength-kickback-au-sol": show({ glutes: 1, hamstrings: .5, abs: .35 }, raise),
  "strength-reverse-hyper": show({ glutes: 1, lowerBack: .8, hamstrings: .75 }, raise),
  "strength-abduction-hanche-poulie": show({ glutes: 1 }, open),
  "strength-abduction-a-quatre-pattes": show({ glutes: 1, obliques: .4 }, raise),
  "strength-adduction-machine": show({ adductors: 1 }, close),
  // Calves
  "strength-mollets-debout-halteres": show({ calves: 1, forearms: .35 }, raise),
  "strength-mollets-debout-une-jambe": show({ calves: 1 }, raise),
  "strength-mollets-smith": show({ calves: 1 }, raise),
  // Core
  "strength-releve-de-jambes-allonge": show({ abs: 1, obliques: .45 }, raise),
  "strength-releve-de-genoux-suspendu": show({ abs: 1, obliques: .45, forearms: .4 }, raise),
  "strength-releve-de-jambes-chaise-romaine": show({ abs: 1, obliques: .45 }, raise),
  "strength-pieds-a-la-barre": show({ abs: 1, obliques: .55, lats: .5, forearms: .5 }, raise),
  "strength-crunch-inverse": show({ abs: 1, obliques: .4 }, crunch),
  "strength-crunch-jambes-levees": show({ abs: 1, obliques: .4 }, crunch),
  "strength-crunch-decline": show({ abs: 1, obliques: .45 }, crunch),
  "strength-crunch-bicyclette": show({ obliques: 1, abs: .9 }, sides),
  "strength-sit-up": show({ abs: 1, obliques: .4 }, crunch),
  "strength-v-up": show({ abs: 1, obliques: .5, quads: .35 }, crunch),
  "strength-ciseaux": show({ abs: 1, obliques: .45, quads: .35 }, quick),
  "strength-mountain-climber": show({ abs: 1, obliques: .7, deltFront: .5, quads: .45 }, quick),
  "strength-dead-bug": show({ abs: 1, obliques: .6 }, sides),
  "strength-bird-dog": show({ lowerBack: 1, abs: .7, glutes: .7, deltFront: .35 }, reach),
  "strength-hollow-hold": show({ abs: 1, obliques: .6, quads: .35 }, still),
  "strength-planche-bras-tendus": show({ abs: 1, obliques: .65, deltFront: .5, triceps: .4 }, still),
  "strength-planche-de-l-ours": show({ abs: 1, quads: .7, deltFront: .5, obliques: .6 }, still),
  "strength-equerre": show({ abs: 1, quads: .6, triceps: .6, obliques: .5 }, still),
  "strength-rotation-poulie": show({ obliques: 1, abs: .75, deltFront: .3 }, twist),
  "strength-pallof-press": show({ obliques: 1, abs: .85, deltFront: .35 }, pallof),
  // Forearms and carries
  "strength-curl-poignets-inverse": show({ forearms: 1 }, raise),
  "strength-curl-inverse-halteres": show({ forearms: 1, biceps: .65 }, raise),
  "strength-suspension-a-la-barre": show({ forearms: 1, lats: .5, traps: .35 }, still),
  "strength-marche-valise": show({ forearms: 1, obliques: .9, traps: .6, abs: .45 }, walking),
};

/** From the easy version of a skill to the full one, held, and back. */
const progress = effortFirst("extend", "hold", "return");
const slowDown: Rhythm = { keys: [[0, 0, .8], [.4, 0, .9], [4.2, 1, 1], [4.5, 1, .35], [5.5, 0, .5], [5.8, 0, .8]], phases: [["lower", "out", 0], ["step", "in", 4.5]] };
const CALISTHENICS: Record<string, Demonstration> = {
  "wall-push-up": show({ pecs: 1, triceps: .6, deltFront: .5 }, press),
  "pseudo-planche-push-up": show({ deltFront: 1, pecs: .85, triceps: .75, abs: .5 }, press),
  "archer-push-up": show({ pecs: 1, triceps: .85, deltFront: .7, abs: .5 }, press),
  "scapular-pull-up": show({ traps: 1, lats: .7, forearms: .5 }, climbUp),
  "assisted-pull-up": show({ lats: 1, biceps: .7, forearms: .5, traps: .45 }, climbUp),
  "negative-pull-up": show({ lats: 1, biceps: .8, forearms: .6, traps: .5 }, slowDown),
  "archer-pull-up": show({ lats: 1, biceps: .9, forearms: .7, traps: .55 }, climbUp),
  "l-sit-pull-up": show({ lats: 1, biceps: .75, abs: .7, quads: .45, forearms: .55 }, climbUp),
  "muscle-up-progression": show({ lats: 1, triceps: .75, biceps: .7, pecs: .6, forearms: .6 }, { keys: [[0, 0, .4], [.4, 0, .6], [1.3, .42, 1], [1.8, .6, 1], [2.7, 1, .8], [3.2, 1, .5], [4.9, 0, .5], [5.3, 0, .4]], phases: [["pull", "out", 0], ["push", "out", 1.8], ["lower", "in", 3.2]] }),
  "calf-raise": show({ calves: 1 }, raise),
  "assisted-pistol-squat": show({ quads: 1, glutes: .85, adductors: .4, hamstrings: .4 }, squat),
  "side-plank": show({ obliques: 1, abs: .65, glutes: .5, delts: .45 }, still),
  "dragon-flag": show({ abs: 1, obliques: .7, lats: .55, glutes: .4 }, lowerFirst("lower", "hold", "raise")),
  "wall-handstand-hold": show({ deltFront: 1, delts: .85, traps: .75, triceps: .6 }, still),
  "freestanding-handstand": show({ deltFront: 1, delts: .85, traps: .75, forearms: .6, triceps: .55 }, still),
  "tuck-l-sit": show({ abs: 1, triceps: .6, quads: .4, obliques: .4 }, still),
  "tuck-front-lever": show({ lats: 1, abs: .75, deltRear: .6, traps: .5 }, still),
  "front-lever-progression": show({ lats: 1, abs: .85, deltRear: .65, traps: .5, glutes: .4 }, progress),
  "back-lever-progression": show({ lats: 1, deltFront: .7, lowerBack: .7, biceps: .6, glutes: .5 }, progress),
  "tuck-planche": show({ deltFront: 1, pecs: .65, triceps: .6, abs: .7 }, still),
  "planche-progression": show({ deltFront: 1, pecs: .7, triceps: .6, abs: .7, glutes: .5 }, progress),
  "wrist-mobility": show({ forearms: 1 }, effortFirst("stretch", "hold", "return")),
  "shoulder-mobility": show({ delts: 1, deltFront: .6, pecs: .5, traps: .5 }, effortFirst("raise", "stretch", "return")),
  "hip-mobility": show({ quads: 1, glutes: .6, adductors: .4 }, effortFirst("stretch", "hold", "return")),
};
Object.assign(DEMONSTRATIONS, { "bodyweight-squat": show({ quads: 1, glutes: .85, adductors: .5, hamstrings: .35 }, squat) }, Object.fromEntries(Object.entries(CALISTHENICS).map(([key, value]) => ["calisthenics-" + key, value])));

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
/** The demonstration of a library entry: its own, or the one of the calisthenics exercise. */
export const libraryDemonstration = (item: { key: string; origin: string; demo?: string }) => { const key = item.demo ?? (item.origin === "builtin" ? item.key : null); return key && demonstrationFor(key) ? key : null; };
export const demonstrationPicture = (key: string, small = false) => `/images/exercises/3d/${key}${small ? "-s" : ""}.webp?v=${PICTURES}`;
