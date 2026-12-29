export const MUSCLE_GROUPS = [
  "Pectoraux",
  "Dos",
  "Épaules",
  "Biceps",
  "Triceps",
  "Quadriceps",
  "Ischio-jambiers",
  "Fessiers",
  "Mollets",
  "Abdominaux",
  "Avant-bras",
] as const;

const MUSCLE_COLORS: Record<string, string> = {
  Pectoraux: "var(--nutrition)",
  Dos: "var(--water)",
  Épaules: "var(--habit)",
  Biceps: "var(--accent)",
  Triceps: "var(--weight)",
  Quadriceps: "var(--sport)",
  "Ischio-jambiers": "var(--mood)",
  Fessiers: "#ec4899",
  Mollets: "#14b8a6",
  Abdominaux: "var(--danger)",
  "Avant-bras": "var(--foreground-muted)",
};

export function muscleColor(group: string) {
  return MUSCLE_COLORS[group] ?? "var(--foreground-muted)";
}

// Canonical (French) muscle group names are the values stored in the database and used for
// matching/coloring; this maps them to the dictionary key under `sport.muscleGroups.*` so the UI
// can display a translated label while the underlying data stays language-independent.
const MUSCLE_GROUP_I18N_KEYS: Record<string, string> = {
  Pectoraux: "pectoraux",
  Dos: "dos",
  Épaules: "epaules",
  Biceps: "biceps",
  Triceps: "triceps",
  Quadriceps: "quadriceps",
  "Ischio-jambiers": "ischioJambiers",
  Fessiers: "fessiers",
  Mollets: "mollets",
  Abdominaux: "abdominaux",
  "Avant-bras": "avantBras",
};

/** Dot path for a muscle group's translated display label (falls back to the raw name). */
export function muscleGroupI18nPath(group: string) {
  const key = MUSCLE_GROUP_I18N_KEYS[group];
  return key ? `sport.muscleGroups.${key}` : null;
}

/** Stable identity of an exercise across sessions (case/space-insensitive). */
export function exerciseKey(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export type SeedExercise = { name: string; muscle: string };

export const DEFAULT_EXERCISES: SeedExercise[] = [
  // Pectoraux
  { name: "Développé couché barre", muscle: "Pectoraux" },
  { name: "Développé couché haltères", muscle: "Pectoraux" },
  { name: "Développé incliné barre", muscle: "Pectoraux" },
  { name: "Développé incliné haltères", muscle: "Pectoraux" },
  { name: "Développé décliné", muscle: "Pectoraux" },
  { name: "Écarté haltères", muscle: "Pectoraux" },
  { name: "Écarté poulie vis-à-vis", muscle: "Pectoraux" },
  { name: "Pec deck (butterfly)", muscle: "Pectoraux" },
  { name: "Pompes", muscle: "Pectoraux" },
  { name: "Dips (pectoraux)", muscle: "Pectoraux" },
  { name: "Pull-over haltère", muscle: "Pectoraux" },
  { name: "Développé décliné haltères", muscle: "Pectoraux" },
  { name: "Développé haltères serrés", muscle: "Pectoraux" },
  { name: "Développé assis machine", muscle: "Pectoraux" },
  { name: "Développé couché Smith", muscle: "Pectoraux" },
  { name: "Développé incliné Smith", muscle: "Pectoraux" },
  { name: "Développé debout poulie", muscle: "Pectoraux" },
  { name: "Développé au sol barre", muscle: "Pectoraux" },
  { name: "Développé au sol haltères", muscle: "Pectoraux" },
  { name: "Écarté incliné haltères", muscle: "Pectoraux" },
  { name: "Écarté poulie haute", muscle: "Pectoraux" },
  { name: "Écarté poulie basse", muscle: "Pectoraux" },
  { name: "Pompes inclinées", muscle: "Pectoraux" },
  { name: "Pompes déclinées", muscle: "Pectoraux" },
  { name: "Pompes prise large", muscle: "Pectoraux" },
  // Dos
  { name: "Tractions", muscle: "Dos" },
  { name: "Tractions prise neutre", muscle: "Dos" },
  { name: "Rowing barre", muscle: "Dos" },
  { name: "Rowing haltère unilatéral", muscle: "Dos" },
  { name: "Rowing machine", muscle: "Dos" },
  { name: "Tirage vertical poulie", muscle: "Dos" },
  { name: "Tirage horizontal poulie", muscle: "Dos" },
  { name: "Soulevé de terre", muscle: "Dos" },
  { name: "Pull-over poulie", muscle: "Dos" },
  { name: "Hyperextensions", muscle: "Dos" },
  { name: "Tractions supination", muscle: "Dos" },
  { name: "Tractions prise large", muscle: "Dos" },
  { name: "Rowing inversé", muscle: "Dos" },
  { name: "Rowing T-bar", muscle: "Dos" },
  { name: "Rowing Pendlay", muscle: "Dos" },
  { name: "Rowing barre supination", muscle: "Dos" },
  { name: "Rowing haltères buste penché", muscle: "Dos" },
  { name: "Rowing poitrine appuyée", muscle: "Dos" },
  { name: "Renegade row", muscle: "Dos" },
  { name: "Rowing unilatéral poulie", muscle: "Dos" },
  { name: "Tirage vertical prise serrée", muscle: "Dos" },
  { name: "Tirage vertical supination", muscle: "Dos" },
  { name: "Tirage horizontal prise large", muscle: "Dos" },
  { name: "Rack pull", muscle: "Dos" },
  { name: "Superman", muscle: "Dos" },
  // Épaules
  { name: "Développé militaire barre", muscle: "Épaules" },
  { name: "Développé épaules haltères", muscle: "Épaules" },
  { name: "Élévations latérales", muscle: "Épaules" },
  { name: "Élévations frontales", muscle: "Épaules" },
  { name: "Oiseau haltères", muscle: "Épaules" },
  { name: "Face pull", muscle: "Épaules" },
  { name: "Shrugs haltères", muscle: "Épaules" },
  { name: "Arnold press", muscle: "Épaules" },
  { name: "Développé militaire assis", muscle: "Épaules" },
  { name: "Développé épaules machine", muscle: "Épaules" },
  { name: "Développé épaules Smith", muscle: "Épaules" },
  { name: "Développé haltères debout", muscle: "Épaules" },
  { name: "Push press", muscle: "Épaules" },
  { name: "Landmine press", muscle: "Épaules" },
  { name: "Pompes piquées", muscle: "Épaules" },
  { name: "Pompes en équilibre", muscle: "Épaules" },
  { name: "Élévations latérales poulie", muscle: "Épaules" },
  { name: "Élévations latérales assis", muscle: "Épaules" },
  { name: "Élévations frontales poulie", muscle: "Épaules" },
  { name: "Élévations frontales barre", muscle: "Épaules" },
  { name: "Élévations frontales disque", muscle: "Épaules" },
  { name: "Rowing menton barre", muscle: "Épaules" },
  { name: "Rowing menton haltères", muscle: "Épaules" },
  { name: "Oiseau poulie", muscle: "Épaules" },
  { name: "Oiseau machine", muscle: "Épaules" },
  { name: "Oiseau banc incliné", muscle: "Épaules" },
  { name: "Élévations en Y", muscle: "Épaules" },
  { name: "Rotation externe poulie", muscle: "Épaules" },
  { name: "Shrugs barre", muscle: "Épaules" },
  // Biceps
  { name: "Curl barre", muscle: "Biceps" },
  { name: "Curl barre EZ", muscle: "Biceps" },
  { name: "Curl haltères", muscle: "Biceps" },
  { name: "Curl marteau", muscle: "Biceps" },
  { name: "Curl incliné", muscle: "Biceps" },
  { name: "Curl pupitre (Larry Scott)", muscle: "Biceps" },
  { name: "Curl poulie basse", muscle: "Biceps" },
  { name: "Curl haltères alterné", muscle: "Biceps" },
  { name: "Curl haltères assis", muscle: "Biceps" },
  { name: "Curl concentré", muscle: "Biceps" },
  { name: "Curl araignée", muscle: "Biceps" },
  { name: "Curl pupitre haltère", muscle: "Biceps" },
  { name: "Curl poulie haute", muscle: "Biceps" },
  { name: "Curl marteau corde", muscle: "Biceps" },
  { name: "Curl marteau croisé", muscle: "Biceps" },
  { name: "Drag curl", muscle: "Biceps" },
  // Triceps
  { name: "Barre au front", muscle: "Triceps" },
  { name: "Extension poulie haute (corde)", muscle: "Triceps" },
  { name: "Extension poulie haute (barre)", muscle: "Triceps" },
  { name: "Extension nuque haltère", muscle: "Triceps" },
  { name: "Dips (triceps)", muscle: "Triceps" },
  { name: "Kickback haltère", muscle: "Triceps" },
  { name: "Développé couché prise serrée", muscle: "Triceps" },
  { name: "Extension nuque corde", muscle: "Triceps" },
  { name: "Extension nuque barre EZ", muscle: "Triceps" },
  { name: "Extension nuque un bras", muscle: "Triceps" },
  { name: "Barre au front haltères", muscle: "Triceps" },
  { name: "Extension poulie unilatérale", muscle: "Triceps" },
  { name: "Extension poulie prise inversée", muscle: "Triceps" },
  { name: "Kickback poulie triceps", muscle: "Triceps" },
  { name: "Dips sur banc", muscle: "Triceps" },
  { name: "Pompes diamant", muscle: "Triceps" },
  // Quadriceps
  { name: "Squat", muscle: "Quadriceps" },
  { name: "Front squat", muscle: "Quadriceps" },
  { name: "Presse à cuisses", muscle: "Quadriceps" },
  { name: "Leg extension", muscle: "Quadriceps" },
  { name: "Fentes marchées", muscle: "Quadriceps" },
  { name: "Squat bulgare", muscle: "Quadriceps" },
  { name: "Hack squat", muscle: "Quadriceps" },
  { name: "Goblet squat", muscle: "Quadriceps" },
  { name: "Squat haltères", muscle: "Quadriceps" },
  { name: "Squat sumo haltère", muscle: "Quadriceps" },
  { name: "Squat Smith", muscle: "Quadriceps" },
  { name: "Box squat", muscle: "Quadriceps" },
  { name: "Squat Zercher", muscle: "Quadriceps" },
  { name: "Overhead squat", muscle: "Quadriceps" },
  { name: "Thruster", muscle: "Quadriceps" },
  { name: "Squat pistol", muscle: "Quadriceps" },
  { name: "Fentes arrière", muscle: "Quadriceps" },
  { name: "Fentes statiques", muscle: "Quadriceps" },
  { name: "Fentes latérales", muscle: "Quadriceps" },
  { name: "Montées sur banc", muscle: "Quadriceps" },
  { name: "Sissy squat", muscle: "Quadriceps" },
  { name: "Chaise au mur", muscle: "Quadriceps" },
  { name: "Presse à cuisses une jambe", muscle: "Quadriceps" },
  // Ischio-jambiers
  { name: "Leg curl allongé", muscle: "Ischio-jambiers" },
  { name: "Leg curl assis", muscle: "Ischio-jambiers" },
  { name: "Soulevé de terre jambes tendues", muscle: "Ischio-jambiers" },
  { name: "Good morning", muscle: "Ischio-jambiers" },
  { name: "Soulevé de terre roumain barre", muscle: "Ischio-jambiers" },
  { name: "Soulevé de terre roumain haltères", muscle: "Ischio-jambiers" },
  { name: "Soulevé de terre une jambe", muscle: "Ischio-jambiers" },
  { name: "Nordic curl", muscle: "Ischio-jambiers" },
  { name: "Leg curl debout", muscle: "Ischio-jambiers" },
  { name: "Swing kettlebell", muscle: "Ischio-jambiers" },
  // Fessiers
  { name: "Hip thrust", muscle: "Fessiers" },
  { name: "Abduction machine", muscle: "Fessiers" },
  { name: "Kickback poulie", muscle: "Fessiers" },
  { name: "Soulevé de terre sumo", muscle: "Fessiers" },
  { name: "Soulevé de terre trap bar", muscle: "Fessiers" },
  { name: "Pont fessier", muscle: "Fessiers" },
  { name: "Hip thrust une jambe", muscle: "Fessiers" },
  { name: "Pull-through poulie", muscle: "Fessiers" },
  { name: "Kickback au sol", muscle: "Fessiers" },
  { name: "Reverse hyper", muscle: "Fessiers" },
  { name: "Abduction hanche poulie", muscle: "Fessiers" },
  { name: "Abduction à quatre pattes", muscle: "Fessiers" },
  { name: "Adduction machine", muscle: "Fessiers" },
  // Mollets
  { name: "Mollets debout", muscle: "Mollets" },
  { name: "Mollets assis", muscle: "Mollets" },
  { name: "Mollets à la presse", muscle: "Mollets" },
  { name: "Mollets debout haltères", muscle: "Mollets" },
  { name: "Mollets debout une jambe", muscle: "Mollets" },
  { name: "Mollets Smith", muscle: "Mollets" },
  // Abdominaux
  { name: "Crunch", muscle: "Abdominaux" },
  { name: "Crunch poulie", muscle: "Abdominaux" },
  { name: "Relevé de jambes suspendu", muscle: "Abdominaux" },
  { name: "Gainage (planche)", muscle: "Abdominaux" },
  { name: "Roue abdominale", muscle: "Abdominaux" },
  { name: "Russian twist", muscle: "Abdominaux" },
  { name: "Relevé de jambes allongé", muscle: "Abdominaux" },
  { name: "Relevé de genoux suspendu", muscle: "Abdominaux" },
  { name: "Relevé de jambes chaise romaine", muscle: "Abdominaux" },
  { name: "Pieds à la barre", muscle: "Abdominaux" },
  { name: "Crunch inversé", muscle: "Abdominaux" },
  { name: "Crunch jambes levées", muscle: "Abdominaux" },
  { name: "Crunch décliné", muscle: "Abdominaux" },
  { name: "Crunch bicyclette", muscle: "Abdominaux" },
  { name: "Sit-up", muscle: "Abdominaux" },
  { name: "V-up", muscle: "Abdominaux" },
  { name: "Ciseaux", muscle: "Abdominaux" },
  { name: "Mountain climber", muscle: "Abdominaux" },
  { name: "Dead bug", muscle: "Abdominaux" },
  { name: "Bird dog", muscle: "Abdominaux" },
  { name: "Hollow hold", muscle: "Abdominaux" },
  { name: "Planche bras tendus", muscle: "Abdominaux" },
  { name: "Planche de l’ours", muscle: "Abdominaux" },
  { name: "Équerre", muscle: "Abdominaux" },
  { name: "Rotation poulie", muscle: "Abdominaux" },
  { name: "Pallof press", muscle: "Abdominaux" },
  // Avant-bras
  { name: "Curl poignets", muscle: "Avant-bras" },
  { name: "Curl inversé", muscle: "Avant-bras" },
  { name: "Marche du fermier", muscle: "Avant-bras" },
  { name: "Curl poignets inversé", muscle: "Avant-bras" },
  { name: "Curl inversé haltères", muscle: "Avant-bras" },
  { name: "Suspension à la barre", muscle: "Avant-bras" },
  { name: "Marche valise", muscle: "Avant-bras" },
];

export type ProgramExercise = { name: string; muscle: string; sets: number; reps: number };
export type ProgramSession = { name: string; muscleGroups: string[]; exercises: ProgramExercise[] };

/** A classic 4-day split, offered as a one-click starting point (fully editable afterwards). */
export const DEFAULT_PROGRAM: ProgramSession[] = [
  {
    name: "Pectoraux & Triceps",
    muscleGroups: ["Pectoraux", "Triceps"],
    exercises: [
      { name: "Développé couché barre", muscle: "Pectoraux", sets: 4, reps: 8 },
      { name: "Développé incliné haltères", muscle: "Pectoraux", sets: 3, reps: 10 },
      { name: "Écarté poulie vis-à-vis", muscle: "Pectoraux", sets: 3, reps: 12 },
      { name: "Dips (triceps)", muscle: "Triceps", sets: 3, reps: 10 },
      { name: "Barre au front", muscle: "Triceps", sets: 3, reps: 10 },
      { name: "Extension poulie haute (corde)", muscle: "Triceps", sets: 3, reps: 12 },
    ],
  },
  {
    name: "Dos & Biceps",
    muscleGroups: ["Dos", "Biceps"],
    exercises: [
      { name: "Tractions", muscle: "Dos", sets: 4, reps: 8 },
      { name: "Rowing barre", muscle: "Dos", sets: 4, reps: 8 },
      { name: "Tirage vertical poulie", muscle: "Dos", sets: 3, reps: 10 },
      { name: "Rowing haltère unilatéral", muscle: "Dos", sets: 3, reps: 10 },
      { name: "Curl barre EZ", muscle: "Biceps", sets: 3, reps: 10 },
      { name: "Curl marteau", muscle: "Biceps", sets: 3, reps: 12 },
    ],
  },
  {
    name: "Jambes",
    muscleGroups: ["Quadriceps", "Ischio-jambiers", "Mollets"],
    exercises: [
      { name: "Squat", muscle: "Quadriceps", sets: 4, reps: 8 },
      { name: "Presse à cuisses", muscle: "Quadriceps", sets: 3, reps: 12 },
      { name: "Leg curl allongé", muscle: "Ischio-jambiers", sets: 3, reps: 12 },
      { name: "Fentes marchées", muscle: "Quadriceps", sets: 3, reps: 12 },
      { name: "Leg extension", muscle: "Quadriceps", sets: 3, reps: 12 },
      { name: "Mollets debout", muscle: "Mollets", sets: 4, reps: 15 },
    ],
  },
  {
    name: "Épaules & Abdos",
    muscleGroups: ["Épaules", "Abdominaux"],
    exercises: [
      { name: "Développé militaire barre", muscle: "Épaules", sets: 4, reps: 8 },
      { name: "Élévations latérales", muscle: "Épaules", sets: 4, reps: 12 },
      { name: "Oiseau haltères", muscle: "Épaules", sets: 3, reps: 12 },
      { name: "Face pull", muscle: "Épaules", sets: 3, reps: 15 },
      { name: "Crunch poulie", muscle: "Abdominaux", sets: 3, reps: 15 },
      { name: "Relevé de jambes suspendu", muscle: "Abdominaux", sets: 3, reps: 12 },
    ],
  },
];

/** Estimated one-rep max (Epley). A single rep is the max itself. */
export function estimate1RM(weightKg: number, reps: number) {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export type SetInput = { reps: number; weight: number };

export function setsVolume(sets: SetInput[]) {
  return Math.round(sets.reduce((s, x) => s + x.reps * x.weight, 0));
}

export function formatWeight(kg: number) {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(1).replace(/\.0$/, "");
}
