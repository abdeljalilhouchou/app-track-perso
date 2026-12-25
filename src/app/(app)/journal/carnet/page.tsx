import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { eveningAccess, JournalLocked, loadEntries, localDay } from "@/lib/evening-data";
import { isDay } from "@/lib/evening";
import { EveningNotebook } from "@/components/evening/evening-notebook";
import { EveningSchema } from "../schema";

export default async function JournalNotebookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, access, params] = await Promise.all([getT(), eveningAccess(), searchParams]);
  if (access.state === "schema") return <EveningSchema title={t("evening.notebook.title")} text={t("evening.schema")} />;
  if (access.state === "off") redirect("/profil/modules");
  const today = await localDay(access.supabase, access.userId);
  // From the year: a word to look for, or the page of a day.
  const query = typeof params.q === "string" ? params.q.slice(0, 60) : "";
  const day = isDay(params.jour) ? params.jour : null;
  let entries;
  try {
    entries = await loadEntries(access.supabase, access.userId);
  } catch (error) {
    return <EveningSchema title={t("evening.notebook.title")} text={t(error instanceof JournalLocked ? "evening.locked" : "evening.schema")} />;
  }
  return <EveningNotebook key={`${query}|${day}`} today={today} entries={entries} query={query} day={day} />;
}
