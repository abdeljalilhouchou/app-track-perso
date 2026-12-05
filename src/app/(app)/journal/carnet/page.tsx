import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { eveningAccess, loadEntries, localDay } from "@/lib/evening-data";
import { EveningNotebook } from "@/components/evening/evening-notebook";
import { EveningSchema } from "../schema";

export default async function JournalNotebookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, access, params] = await Promise.all([getT(), eveningAccess(), searchParams]);
  if (access.state === "schema") return <EveningSchema title={t("evening.notebook.title")} text={t("evening.schema")} />;
  if (access.state === "off") redirect("/profil/modules");
  const today = await localDay(access.supabase, access.userId);
  const asked = typeof params.mois === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mois) ? params.mois : null;
  let entries;
  try {
    entries = await loadEntries(access.supabase, access.userId);
  } catch {
    return <EveningSchema title={t("evening.notebook.title")} text={t("evening.schema")} />;
  }
  return <EveningNotebook month={asked ?? today.slice(0, 7)} today={today} entries={entries} />;
}
