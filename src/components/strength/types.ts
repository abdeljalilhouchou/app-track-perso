export type TemplateView = {
  id: string;
  name: string;
  muscleGroups: string[];
  exercises: { name: string; muscle: string; sets: number; reps: number }[];
};

export type { PickableExercise as CatalogItem } from "@/lib/exercises/picking";

export type SessionItem = {
  id: string;
  date: string;
  activity: string;
  duration: number;
  intensity: number;
  notes: string | null;
  muscleGroups: string[];
};
