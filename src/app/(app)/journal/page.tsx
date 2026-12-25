import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { eveningAccess, JournalLocked, loadDayFacts, loadEntries, localDay } from "@/lib/evening-data";
import { addDays, isEditable } from "@/lib/evening";
import { notesKey } from "@/lib/notes-crypto";
import { EveningView } from "@/components/evening/evening-view";
import { EveningSchema } from "./schema";

export default async function JournalPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, access, params] = await Promise.all([getT(), eveningAccess(), searchParams]);
  if (access.state === "schema") return <EveningSchema title={t("evening.title")} text={t("evening.schema")} />;
  if (access.state === "off") redirect("/profil/modules");
  const today = await localDay(access.supabase, access.userId);
  const asked = typeof params.jour === "string" ? params.jour : null;
  // The phone may already be on tomorrow: one day ahead of the guessed date is allowed.
  const day = asked && isEditable(asked, addDays(today, 1)) ? asked : today;
  let entries;
  try {
    entries = await loadEntries(access.supabase, access.userId, addDays(day, -400));
  } catch (error) {
    return <EveningSchema title={t("evening.title")} text={t(error instanceof JournalLocked ? "evening.locked" : "evening.schema")} />;
  }
  const facts = await loadDayFacts(access.supabase, access.userId, day);
  const entry = entries.find((item) => item.entry_date === day) ?? null;
  return <EveningView key={day} day={day} explicit={!!asked} entry={entry} facts={facts} days={entries.filter((item) => item.closed).map((item) => item.entry_date)} encrypted={notesKey() !== null} />;
}
