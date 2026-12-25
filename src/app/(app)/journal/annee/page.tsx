import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { eveningAccess, JournalLocked, loadEntries, loadSleepOfYear, localDay } from "@/lib/evening-data";
import { eveningEffects, intentionsKept, topWords, yearStats } from "@/lib/evening";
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
  } catch (error) {
    return <EveningSchema title={t("evening.year.title")} text={t(error instanceof JournalLocked ? "evening.locked" : "evening.schema")} />;
  }
  const year = asked ?? today.slice(0, 4);
  const pages = entries.filter((entry) => entry.entry_date.startsWith(`${year}-`));
  const closed = pages.filter((entry) => entry.closed);
  const sleep = await loadSleepOfYear(access.supabase, access.userId, year);
  // Only what the page draws is sent to the phone, never the texts of the whole year.
  return <EveningYear key={year} year={year} today={today} days={pages.map((entry) => [entry.entry_date, entry.rating] as const)}
    stats={yearStats(closed, year)} effects={eveningEffects(closed, sleep)} intentions={intentionsKept(closed, today)} words={topWords(pages)} />;
}
