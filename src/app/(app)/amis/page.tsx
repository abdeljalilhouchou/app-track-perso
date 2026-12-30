import { format } from "date-fns";
import { redirect } from "next/navigation";
import { FriendsView } from "@/components/friends/friends-view";
import { loadCircle, loadFriendsPage } from "@/lib/friends-data";
import { getT } from "@/lib/i18n/get-dictionary";
import { getCurrentUser, isModuleOff } from "@/lib/supabase/read-context";

export default async function AmisPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  if (await isModuleOff("amis")) redirect("/profil/modules");
  const today = format(new Date(), "yyyy-MM-dd"), circle = await loadCircle();
  // Before migration 0048 the tables do not exist: say so instead of failing.
  if (!circle) {
    const t = await getT();
    return <div className="page-shell space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight">{t("friends.title")}</h1>
      <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-friends-schema>{t("friends.schema")}</p>
    </div>;
  }
  const page = await loadFriendsPage(circle, user.email?.split("@")[0] ?? "", today);
  return page && <FriendsView page={page} today={today} />;
}
