"use client";

import { useLanguage } from "@/components/language-provider";
import { exerciseThumbnail } from "@/lib/exercises/media-thumbnails";
import { SportMedia } from "../ui/sport-media";
import { ExerciseGuideButton } from "./exercise-guide-button";
import { resolveExerciseAnatomy } from "@/lib/anatomy/identity";
import { hasExerciseMediaExperience } from "@/lib/exercises/media-experience";
import { demonstrationFor } from "@/lib/exercises/motion/catalog";
import { Exercise3DStill } from "./exercise-3d-still";

/** Purely presentational; no draft, timer, program or database action. */
export function ExerciseThumbnail({ name, muscle, large = false }: { name: string; muscle: string; large?: boolean }) {
  const { language } = useLanguage();
  const key = resolveExerciseAnatomy({ name, muscle });
  // The 3D figure first; the photographs remain for movements it does not cover.
  if (key && demonstrationFor(key)) {
    const still = <span className="sport-media sport-media-square"><Exercise3DStill exerciseKey={key} alt={name} /></span>;
    return hasExerciseMediaExperience(key) ? <ExerciseGuideButton name={name} exerciseKey={key}>{still}</ExerciseGuideButton> : <div className="exercise-inline-thumbnail" data-exercise-thumbnail>{still}</div>;
  }
  const image = exerciseThumbnail({ name, muscle }, language);
  if (!image) return null;
  if (key && hasExerciseMediaExperience(key)) return <ExerciseGuideButton name={name} exerciseKey={key}><SportMedia image={image} decorative ratio="square" sizes={large ? "120px" : "64px"} /></ExerciseGuideButton>;
  return <div className="exercise-inline-thumbnail" data-exercise-thumbnail><SportMedia image={image} ratio="square" sizes="80px" /></div>;
}
