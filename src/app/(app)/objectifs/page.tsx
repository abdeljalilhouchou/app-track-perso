import { format } from "date-fns";
import { redirect } from "next/navigation";
import { GoalsView } from "@/components/goals/goals-view";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadGoals } from "@/lib/goals-data";
import { getCurrentUser, isModuleOff } from "@/lib/supabase/read-context";

export default async function ObjectifsPage() {
  if (!(await getCurrentUser())) return null;
  if (await isModuleOff("objectifs")) redirect("/profil/modules");
  const today = format(new Date(), "yyyy-MM-dd"), data = await loadGoals(today);
  // Before migration 0045 the table does not exist: say so instead of failing.
  if (data.state === "schema") {
    const t = await getT();
    return <div className="page-shell space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">{t("goals.title")}</h1>
      <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-goals-schema>{t("goals.schema")}</p>
    </div>;
  }
  return <GoalsView goals={data.goals} today={today} />;
}
