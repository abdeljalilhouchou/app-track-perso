import "server-only";
import { format } from "date-fns";
import { redirect } from "next/navigation";
import { getCurrentUser, isModuleOff } from "@/lib/supabase/read-context";
import { loadCircle, type Circle } from "@/lib/friends-data";

/** What the inner pages of the module start with, or the first page when it cannot be shown (migration 0048 not run yet). */
export async function circleForPage(): Promise<{ circle: Circle; today: string; fallbackName: string } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  if (await isModuleOff("amis")) redirect("/profil/modules");
  const circle = await loadCircle();
  if (!circle) redirect("/amis");
  return { circle, today: format(new Date(), "yyyy-MM-dd"), fallbackName: user.email?.split("@")[0] ?? "" };
}
