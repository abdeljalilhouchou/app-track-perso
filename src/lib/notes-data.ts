import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getNotesSettings } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { toNote, type Note } from "@/lib/notes";
import { notesKey, openNote } from "@/lib/notes-crypto";

export type NotesData = { state: "schema" } | { state: "locked" } | { state: "off" } | { state: "ok"; notes: Note[] };

/** Every note of the person; "off" when the module is not turned on, "schema" before the migration,
 *  "locked" when the encryption key is missing or wrong (never shown as empty notes, which could be saved over). */
export async function loadNotes(): Promise<NotesData> {
  const settings = await getNotesSettings();
  if (settings === null) return { state: "schema" };
  if (!settings.enabled) return { state: "off" };
  const user = await getCurrentUser();
  if (!user) return { state: "off" };
  const supabase = await createClient();
  let rows: Record<string, unknown>[];
  try {
    rows = await fetchAllRows<Record<string, unknown>>((from, to) => supabase.from("notes").select("*").eq("user_id", user.id)
      .order("note_date", { ascending: false }).order("updated_at", { ascending: false }).order("id").range(from, to));
  } catch {
    return { state: "schema" };
  }
  try {
    const key = notesKey();
    return { state: "ok", notes: rows.map((row) => toNote(openNote(row, key))) };
  } catch {
    console.error("[notes] encrypted notes cannot be read: check NOTES_ENCRYPTION_KEY");
    return { state: "locked" };
  }
}

export type NotesSummary = { today: Note[]; pinned: number; total: number };

/** The home tile: today's notes (newest first), how many are pinned, how many in all. */
export async function loadNotesSummary(today: string): Promise<NotesSummary | null> {
  const data = await loadNotes();
  if (data.state !== "ok") return null;
  return { today: data.notes.filter((note) => note.note_date === today), pinned: data.notes.filter((note) => note.pinned).length, total: data.notes.length };
}
