import { saveGoalPhoto } from "@/lib/actions/goal-pages";
import type { ActionResult } from "@/lib/actions/result";
import { createClient } from "@/lib/supabase/client";

const LONG_SIDE = 1600;

/** A smaller copy of a photo. Drawing it again also leaves out where and when it was taken. */
async function reduce(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file), ratio = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(bitmap.width * ratio)), height: Math.max(1, Math.round(bitmap.height * ratio)) });
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("photo"))), "image/jpeg", .82));
}

/** Sends a photo to the person's private folder, then puts it on a page of the logbook. */
export async function sendGoalPhoto(file: File, userId: string, goalId: string, camp: string): Promise<ActionResult> {
  let blob: Blob;
  try { blob = await reduce(file); } catch { return { error: "photo" }; }
  const bucket = createClient().storage.from("goal-photos"), path = `${userId}/${goalId}/${crypto.randomUUID()}.jpg`;
  const { error } = await bucket.upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600" });
  if (error) return { error: "photo" };
  const result = await saveGoalPhoto(goalId, camp, path);
  // Nothing points to it: it must not stay behind.
  if (result.error) await bucket.remove([path]);
  return result;
}
