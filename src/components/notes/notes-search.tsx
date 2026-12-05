"use client";

import { useDeferredValue, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { highlightParts } from "@/lib/budget-more";
import { useLocalToday } from "@/lib/offline/outbox";
import { matchingLine, NOTE_SCOPES, searchNotes, type Note, type NoteScope } from "@/lib/notes";
import { BackLink, NoteCard, SearchGlyph, useDayLabel } from "@/components/notes/note-ui";

function Highlight({ text, query }: { text: string; query: string }) {
  return <>{highlightParts(text, query).map((part, index) => part.hit ? <mark key={index} className="rounded bg-[color-mix(in_srgb,var(--nt-accent)_30%,transparent)] px-px text-inherit" data-note-mark>{part.text}</mark> : <span key={index}>{part.text}</span>)}</>;
}

/** Search in every note: title, text, checklist and tags, accents ignored, the words lit up. */
export function NotesSearch({ notes }: { notes: Note[] }) {
  const { t } = useLanguage();
  const s = (key: string, vars?: Record<string, string | number>) => t(`notes.searchPage.${key}`, vars);
  const today = useLocalToday();
  const dayLabel = useDayLabel(today);
  const [text, setText] = useState("");
  const [scope, setScope] = useState<NoteScope>("all");
  const query = useDeferredValue(text);
  const results = searchNotes(notes, query, scope, today);
  const active = !!query.trim() || scope !== "all";

  return <div className="mx-auto max-w-3xl space-y-4" data-notes-search>
    <div className="flex items-center gap-3">
      <BackLink href="/notes" label={t("notes.title")} />
      <div className="min-w-0 flex-1"><h1 className="text-[22px] font-extrabold leading-tight">{s("title")}</h1><p className="text-[13px] text-foreground-muted">{s("subtitle")}</p></div>
    </div>
    <label className="relative block">
      <span className="sr-only">{s("title")}</span>
      <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-foreground-muted"><SearchGlyph /></span>
      <input type="search" enterKeyHint="search" autoFocus value={text} maxLength={60} onChange={(event) => setText(event.target.value)} placeholder={s("placeholder")}
        className="min-h-[54px] w-full rounded-[20px] border bg-surface ps-11 pe-4 text-[16px] font-medium outline-none transition" style={{ borderColor: "color-mix(in srgb, var(--nt-accent) 45%, var(--border))", boxShadow: "0 0 0 4px color-mix(in srgb, var(--nt-accent) 12%, transparent)" }} data-notes-search-input />
    </label>
    <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={s("title")}>
      {NOTE_SCOPES.map((item) => <button key={item} type="button" aria-pressed={scope === item} onClick={() => setScope(item)} className="nt-chip" data-notes-scope={item}>{s(`scopes.${item}`)}</button>)}
    </div>
    {active && <p className="px-1 text-sm font-extrabold nt-accent-text" data-notes-search-count>{results.length === 1 ? s("one") : s("results", { count: results.length })}</p>}
    {active && results.length === 0 && <div className="rounded-[22px] border border-dashed border-border p-6 text-center" data-notes-search-none><p className="font-semibold">{s("none")}</p><p className="mt-1 text-sm text-foreground-muted">{s("noneHint")}</p></div>}
    <div className="space-y-2.5">
      {results.slice(0, 100).map((note, index) => {
        const line = matchingLine(note, query);
        return <NoteCard key={note.id} note={{ ...note, title: note.title || line, body: note.title ? line : "", items: query.trim() ? [] : note.items }} index={index} meta={dayLabel(note.note_date)}
          renderText={query.trim() ? (value) => <Highlight text={value} query={query} /> : undefined} />;
      })}
    </div>
  </div>;
}
