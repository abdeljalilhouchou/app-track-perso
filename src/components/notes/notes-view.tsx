"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { pendingNotes } from "@/lib/offline/outbox-core";
import { useLocalToday, useOutbox } from "@/lib/offline/outbox";
import { groupNotes, tagCounts, toNote, type Note } from "@/lib/notes";
import { NoteCard, PinGlyph, SearchGlyph, useDayLabel, useTagLabel } from "@/components/notes/note-ui";

/** Notes: pinned on top, then day by day; tags as filters; notes written offline shown as waiting. */
export function NotesView({ notes }: { notes: Note[] }) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`notes.${key}`, vars);
  const today = useLocalToday();
  const dayLabel = useDayLabel(today);
  const tagLabel = useTagLabel();
  const outbox = useOutbox();
  const [tag, setTag] = useState<string | null>(null);

  // Notes still on the phone replace their older copy, or come first when new.
  const { all, waiting } = useMemo(() => {
    const queued = pendingNotes(outbox).map((input) => toNote({ ...input, updated_at: "", created_at: "" }));
    const ids = new Set(queued.map((note) => note.id));
    return { all: [...queued, ...notes.filter((note) => !ids.has(note.id))], waiting: ids };
  }, [outbox, notes]);
  const tags = useMemo(() => tagCounts(all), [all]);
  const shown = tag ? all.filter((note) => note.tags.includes(tag)) : all;
  const groups = groupNotes(shown);
  let index = 0;

  return <div className="mx-auto max-w-3xl space-y-4" data-notes>
    <div className="flex items-center gap-2.5">
      <div className="min-w-0 flex-1">
        <h1 className="text-[28px] font-black leading-tight tracking-tight">{n("title")}</h1>
        <p className="text-[13px] text-foreground-muted">{n("subtitle")}</p>
      </div>
      <Link href="/notes/recherche" aria-label={n("search")} className="grid h-11 w-11 place-items-center rounded-full border border-border bg-surface transition hover:bg-surface-muted" data-notes-search-entry><SearchGlyph /></Link>
      <Link href="/notes/nouvelle" aria-label={n("new")} className="grid h-11 w-11 place-items-center rounded-full text-white shadow-[0_10px_24px_-10px_var(--nt-accent)] transition active:scale-95" style={{ background: "var(--nt-accent)" }} data-notes-new>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      </Link>
    </div>

    {tags.length > 0 && <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t("notes.editor.tags")}>
      <button type="button" aria-pressed={tag === null} onClick={() => setTag(null)} className="nt-chip" data-notes-tag="">{n("all")}</button>
      {tags.map((item) => <button key={item.tag} type="button" aria-pressed={tag === item.tag} onClick={() => setTag(tag === item.tag ? null : item.tag)} className="nt-chip" data-notes-tag={item.tag}>#{tagLabel(item.tag)}</button>)}
    </div>}

    {all.length === 0 && <section className="nt-in flex flex-col items-center gap-3 rounded-[26px] border border-dashed border-border px-6 py-10 text-center" data-notes-empty>
      <span className="nt-stack" aria-hidden><span /><span /></span>
      <p className="text-lg font-extrabold">{n("empty")}</p>
      <p className="max-w-xs text-sm text-foreground-muted">{n("emptyHint")}</p>
      <Link href="/notes/nouvelle" className="mt-1 rounded-full px-5 py-2.5 text-sm font-extrabold text-white" style={{ background: "var(--nt-accent)" }}>{n("write")}</Link>
    </section>}
    {all.length > 0 && shown.length === 0 && <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-foreground-muted">{n("emptyTag")}</p>}

    {groups.pinned.length > 0 && <section aria-label={n("pinned")} data-notes-pinned>
      <h2 className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-extrabold uppercase tracking-[.1em] text-foreground-muted"><PinGlyph className="nt-accent-text" />{n("pinned")}</h2>
      <div className="nt-columns">{groups.pinned.map((note) => <NoteCard key={note.id} note={note} index={index++} pending={waiting.has(note.id)} />)}</div>
    </section>}

    {groups.days.map((group) => <section key={group.day} aria-label={dayLabel(group.day)} data-notes-day={group.day}>
      <h2 className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-[.1em] text-foreground-muted" style={{ ["--i" as string]: 0 } as CSSProperties}>{dayLabel(group.day)}</h2>
      <div className="nt-columns">{group.notes.map((note) => <NoteCard key={note.id} note={note} index={index++} pending={waiting.has(note.id)} />)}</div>
    </section>)}
  </div>;
}
