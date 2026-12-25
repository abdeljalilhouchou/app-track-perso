import { demonstrationPicture } from "@/lib/exercises/motion/catalog";

/** The picture of the 3D demonstration, at the effort of the movement (a file: no 3D is loaded). */
export function Exercise3DStill({ exerciseKey, alt }: { exerciseKey: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- already made at the size of the thumbnails
  return <img src={demonstrationPicture(exerciseKey, true)} alt={alt} width={192} height={192} loading="lazy" decoding="async" className="exercise-3d-thumb" data-exercise-3d-still />;
}
