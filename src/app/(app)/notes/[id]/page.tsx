import { notFound, redirect } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadNotes } from "@/lib/notes-data";
import { noteHeading, tagCounts } from "@/lib/notes";
import { NoteEditor } from "@/components/notes/note-editor";
import { NotesSchema } from "../schema";

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const [t, data, { id }] = await Promise.all([getT(), loadNotes(), params]);
  if (data.state === "schema" || data.state === "locked") return <NotesSchema title={t("notes.title")} text={t(`notes.${data.state}`)} />;
  if (data.state === "off") redirect("/profil/modules");
  const note = data.notes.find((item) => item.id === id);
  if (!note) notFound();
  return <><h1 className="sr-only">{noteHeading(note) || t("notes.untitled")}</h1><NoteEditor key={note.id} note={note} knownTags={tagCounts(data.notes).map((item) => item.tag)} /></>;
}
