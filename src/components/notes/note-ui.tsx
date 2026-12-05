"use client";

import Link from "next/link";
import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";
import { checklistProgress, noteHeading, SUGGESTED_TAGS, type Note } from "@/lib/notes";

/** A tag as shown: the suggested ones translated ("idee" → "idée"), the person's own as typed. */
export function useTagLabel() {
  const { t } = useLanguage();
  return (tag: string) => (SUGGESTED_TAGS as readonly string[]).includes(tag) ? t(`notes.tags.${tag}`) : tag;
}

/** "Today", "Yesterday", or the date in the person's language. */
export function useDayLabel(today: string) {
  const { t, language } = useLanguage();
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-GB" : "fr-FR";
  return (day: string) => {
    if (!day) return "";
    if (day === today) return t("notes.today");
    const yesterday = new Date(`${today}T12:00:00`);
    yesterday.setDate(yesterday.getDate() - 1);
    if (today && day === yesterday.toLocaleDateString("sv-SE")) return t("notes.yesterday");
    const date = new Date(`${day}T12:00:00`);
    return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}), numberingSystem: "latn" }).format(date);
  };
}

export function PinGlyph({ className = "" }: { className?: string }) {
  return <svg className={className} width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z" /></svg>;
}

export function SearchGlyph() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} aria-label={label} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface transition hover:bg-surface-muted" data-notes-back>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
  </Link>;
}

const noop = () => () => {};
/** The hour of a change, in the phone's time zone (empty on the server, filled after hydration). */
export function ClientTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(noop, () => iso ? new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "", () => "");
  return <>{text}</>;
}

/** One note as a card: title, a few lines or the checklist, its tag and time. */
export function NoteCard({ note, index = 0, pending = false, renderText, meta }: { note: Note; index?: number; pending?: boolean; renderText?: (text: string) => ReactNode; meta?: string }) {
  const { t } = useLanguage();
  const tagLabel = useTagLabel();
  const progress = checklistProgress(note.items);
  const heading = noteHeading(note) || t("notes.untitled");
  const show = (text: string) => renderText ? renderText(text) : text;
  // A note still on the phone opens once it is sent (its page is read from the server).
  const Box = pending ? "div" : Link;
  return <Box href={`/notes/${note.id}`} className={`nt-card nt-${note.color} nt-in`} style={{ ["--i" as string]: Math.min(index, 10) } as CSSProperties} data-note-card={note.id} data-note-pending={pending || undefined}>
    {note.pinned && <PinGlyph className="nt-pin nt-tag absolute end-2.5 top-2.5" />}
    <b className="block pe-4 text-[14.5px] font-bold leading-snug">{show(heading)}</b>
    {note.title.trim() && note.body.trim() && <p className="mt-1 line-clamp-4 whitespace-pre-line text-[13px] leading-snug text-foreground-muted">{show(note.body.trim())}</p>}
    {progress && <div className="mt-1.5 space-y-1">
      {note.items.slice(0, 4).map((item) => <span key={item.id} className={`flex items-center gap-1.5 text-[12.5px] ${item.done ? "is-done" : ""}`}>
        <span className={`nt-box !h-[14px] !w-[14px] !rounded-[4px] !border-[1.5px] text-[9px] ${item.done ? "is-done" : ""}`} aria-hidden>{item.done ? "✓" : ""}</span>
        <span className="min-w-0 truncate"><span className="nt-strike">{show(item.text)}</span></span>
      </span>)}
      {note.items.length > 4 && <span className="block text-[11.5px] text-foreground-muted">+{note.items.length - 4}</span>}
      <span className="nt-progress mt-1 block" aria-label={t("notes.items", { done: progress.done, total: progress.total })}><span style={{ width: `${progress.share * 100}%` }} /></span>
    </div>}
    <span className="mt-2 flex items-center justify-between gap-2 text-[11px] text-foreground-muted">
      <span className="nt-tag truncate">{note.tags.slice(0, 2).map((tag) => `#${tagLabel(tag)}`).join(" ")}</span>
      <span className="shrink-0">{pending ? t("notes.waiting") : meta ?? <ClientTime iso={note.updated_at} />}</span>
    </span>
  </Box>;
}
