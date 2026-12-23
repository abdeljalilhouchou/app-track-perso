import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadNotes } from "@/lib/notes-data";
import { NotesView } from "@/components/notes/notes-view";
import { NotesSchema } from "./schema";

export default async function NotesPage() {
  const [t, data] = await Promise.all([getT(), loadNotes()]);
  if (data.state === "schema" || data.state === "locked") return <NotesSchema title={t("notes.title")} text={t(`notes.${data.state}`)} />;
  if (data.state === "off") redirect("/profil/modules");
  return <NotesView notes={data.notes} />;
}
