import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadNotes } from "@/lib/notes-data";
import { NotesSearch } from "@/components/notes/notes-search";
import { NotesSchema } from "../schema";

export default async function NotesSearchPage() {
  const [t, data] = await Promise.all([getT(), loadNotes()]);
  if (data.state === "schema" || data.state === "locked") return <NotesSchema title={t("notes.searchPage.title")} text={t(`notes.${data.state}`)} />;
  if (data.state === "off") redirect("/profil/modules");
  return <NotesSearch notes={data.notes} />;
}
