import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadNotes } from "@/lib/notes-data";
import { tagCounts } from "@/lib/notes";
import { NoteEditor } from "@/components/notes/note-editor";
import { NotesSchema } from "../schema";

export default async function NewNotePage() {
  const [t, data] = await Promise.all([getT(), loadNotes()]);
  if (data.state === "schema" || data.state === "locked") return <NotesSchema title={t("notes.new")} text={t(`notes.${data.state}`)} />;
  if (data.state === "off") redirect("/profil/modules");
  return <><h1 className="sr-only">{t("notes.new")}</h1><NoteEditor note={null} knownTags={tagCounts(data.notes).map((item) => item.tag)} /></>;
}
