import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { eveningAccess, loadEntries, localDay } from "@/lib/evening-data";
import { EveningYear } from "@/components/evening/evening-year";
import { EveningSchema } from "../schema";

export default async function JournalYearPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, access, params] = await Promise.all([getT(), eveningAccess(), searchParams]);
  if (access.state === "schema") return <EveningSchema title={t("evening.year.title")} text={t("evening.schema")} />;
  if (access.state === "off") redirect("/profil/modules");
  const today = await localDay(access.supabase, access.userId);
  const asked = typeof params.an === "string" && /^20\d{2}$/.test(params.an) ? params.an : null;
  let entries;
  try {
    entries = await loadEntries(access.supabase, access.userId);
  } catch {
    return <EveningSchema title={t("evening.year.title")} text={t("evening.schema")} />;
  }
  return <EveningYear year={asked ?? today.slice(0, 4)} today={today} entries={entries} />;
}
