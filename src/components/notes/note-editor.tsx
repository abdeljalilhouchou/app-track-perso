"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { deleteNote, saveNote } from "@/lib/actions/notes";
import { queueable, useLocalToday } from "@/lib/offline/outbox";
import { checklistProgress, LIMITS, looksLikeSecret, normalizeTag, NOTE_COLORS, sortItems, SUGGESTED_TAGS, validateNoteInput, type Note, type NoteColor, type NoteItem } from "@/lib/notes";
import { PinGlyph, useDayLabel, useTagLabel } from "@/components/notes/note-ui";
import { currentSubscription } from "@/lib/push-client";

type Draft = Pick<Note, "title" | "body" | "color" | "tags" | "pinned" | "items" | "remind_at">;
type Status = "idle" | "saving" | "saved" | "queued" | "failed";

const SWATCH: Record<NoteColor, string> = { none: "var(--surface-muted)", yellow: "var(--nt-yellow)", green: "var(--nt-green)", pink: "var(--nt-pink)", sky: "var(--nt-sky)", violet: "var(--nt-violet)" };
/** Confetti when the last item is ticked: pieces thrown upwards, then falling. */
function makeBurst() {
  const colors = ["#34d399", "#facc15", "#38bdf8", "#f472b6", "#a78bfa"];
  return { key: Date.now(), pieces: Array.from({ length: 26 }, (_, i) => { const angle = Math.PI * (0.1 + Math.random() * 0.8); const r = 70 + Math.random() * 110; return { x: Math.cos(angle) * r, y: -Math.sin(angle) * r * 0.7, color: colors[i % colors.length] }; }) };
}
/** "2026-12-17T18:30" (the phone's time) from a stored ISO time, and back. */
const toLocalInput = (iso: string) => format(new Date(iso), "yyyy-MM-dd'T'HH:mm");
const fromLocalInput = (value: string) => { const time = new Date(value).getTime(); return Number.isFinite(time) ? new Date(time).toISOString() : null; };
const isPast = (iso: string | null) => !!iso && Date.parse(iso) <= Date.now();
const newItemId = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const newNoteId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));

/** Writing a note: saved by itself a moment after each change, or kept on the phone without network. */
export function NoteEditor({ note, knownTags }: { note: Note | null; knownTags: string[] }) {
  const { t } = useLanguage();
  const e = (key: string, vars?: Record<string, string | number>) => t(`notes.editor.${key}`, vars);
  const router = useRouter();
  const toast = useToast();
  const tagLabel = useTagLabel();
  const [id] = useState(() => note?.id ?? newNoteId());
  // A new note belongs to the phone's day (empty on the server, set once hydrated).
  const today = useLocalToday();
  const date = note?.note_date ?? today;
  const dayLabel = useDayLabel(today);
  const [draft, setDraft] = useState<Draft>(() => ({ title: note?.title ?? "", body: note?.body ?? "", color: note?.color ?? "none", tags: note?.tags ?? [], pinned: note?.pinned ?? false, items: note?.items ?? [], remind_at: note?.remind_at ?? null }));
  const [reminderOpen, setReminderOpen] = useState(() => !!note?.remind_at);
  const [noDevice, setNoDevice] = useState(false);
  const [reminderPast, setReminderPast] = useState(() => isPast(note?.remind_at ?? null));
  // The reminder is sent with the note only once changed: notes keep saving before migration 0035,
  // and editing the text does not send a reminder already delivered a second time.
  const reminderChanged = useRef(false);
  const [listOpen, setListOpen] = useState(() => (note?.items.length ?? 0) > 0);
  const [status, setStatus] = useState<Status>("idle");
  const [tagText, setTagText] = useState("");
  const [itemText, setItemText] = useState("");
  const [burst, setBurst] = useState<{ key: number; pieces: { x: number; y: number; color: string }[] } | null>(null);
  const saved = useRef(!!note);
  const timer = useRef<number | null>(null);
  const pending = useRef<Draft | null>(null);
  const body = useRef<HTMLTextAreaElement>(null);

  const send = useCallback(async (next: Draft) => {
    const withReminder = reminderChanged.current;
    const { remind_at: remindAt, ...rest } = next;
    const input = validateNoteInput({ id, note_date: date, ...rest, ...(withReminder ? { remind_at: remindAt } : {}) });
    if (!input) { setStatus("idle"); return; }
    setStatus("saving");
    try {
      const result = await queueable({ kind: "note", input }, () => saveNote(input))();
      if (result.error) { setStatus("failed"); toast.error(result.error === "schema" ? t("notes.schema") : t("notes.error")); return; }
      if (withReminder) reminderChanged.current = false;
      setStatus("queued" in result && result.queued ? "queued" : "saved");
      // The address stays: changing it would restart the page (and the note) while typing.
      saved.current = true;
    } catch {
      setStatus("failed");
    }
  }, [id, date, toast, t]);

  /** Sends what waits now (leaving the page, the app going to the background). */
  const flush = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    pending.current = null;
    return next ? send(next) : Promise.resolve();
  }, [send]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") void flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); void flush(); };
  }, [flush]);

  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    pending.current = next;
    setStatus("saving");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 700);
  };

  const leave = async () => { await flush(); router.push("/notes"); router.refresh(); };
  const remove = async () => {
    if (!window.confirm(e("deleteConfirm"))) return;
    if (timer.current) window.clearTimeout(timer.current);
    pending.current = null;
    if (saved.current) {
      const result = await deleteNote(id).catch(() => ({ error: "generic" }));
      if (result.error) { toast.error(t("notes.error")); return; }
    }
    toast.success(e("deleted"));
    router.push("/notes");
    router.refresh();
  };

  const toggleTag = (tag: string) => change({ tags: draft.tags.includes(tag) ? draft.tags.filter((item) => item !== tag) : [...draft.tags, tag].slice(0, LIMITS.tags) });
  const addTag = () => {
    const tag = normalizeTag(tagText);
    setTagText("");
    if (tag && !draft.tags.includes(tag) && draft.tags.length < LIMITS.tags) change({ tags: [...draft.tags, tag] });
  };
  const setItems = (items: NoteItem[]) => change({ items });
  const toggleItem = (itemId: string) => {
    const items = draft.items.map((item) => item.id === itemId ? { ...item, done: !item.done } : item);
    setItems(items);
    const progress = checklistProgress(items);
    if (progress && progress.done === progress.total && items.find((item) => item.id === itemId)?.done) {
      setBurst(makeBurst());
    }
  };
  const addItem = () => {
    const text = itemText.trim().slice(0, LIMITS.item);
    if (!text || draft.items.length >= LIMITS.items) return;
    setItemText("");
    setItems([...draft.items, { id: newItemId(), text, done: false }]);
  };
  const setReminder = (remindAt: string | null) => {
    reminderChanged.current = true;
    change({ remind_at: remindAt });
    setReminderPast(isPast(remindAt));
    if (remindAt) void currentSubscription().then((subscription) => setNoDevice(!subscription)).catch(() => setNoDevice(true));
  };

  const grow = () => { const el = body.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } };

  const progress = checklistProgress(draft.items);
  const tags = [...new Set([...SUGGESTED_TAGS, ...knownTags, ...draft.tags])];
  const statusText = status === "saving" ? e("saving") : status === "saved" ? `✓ ${e("saved")}` : status === "queued" ? e("queued") : status === "failed" ? e("failed") : "";

  return <div className="mx-auto max-w-2xl space-y-4" data-note-editor={note ? "edit" : "new"}>
    <div className="flex items-center gap-2.5">
      <button type="button" onClick={leave} aria-label={e("back")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface transition hover:bg-surface-muted" data-notes-back>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground-muted">{dayLabel(date)}</p>
      <span key={status} role="status" className={`nt-saved shrink-0 rounded-full px-3 py-1 text-xs font-bold ${status === "saved" ? "bk-in-text bg-[color-mix(in_srgb,var(--bk-in)_14%,transparent)]" : status === "failed" ? "bk-out-text" : "text-foreground-muted"}`} data-note-status={status}>{statusText}</span>
      <button type="button" aria-pressed={draft.pinned} aria-label={e(draft.pinned ? "unpin" : "pin")} onClick={() => change({ pinned: !draft.pinned })} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border transition ${draft.pinned ? "nt-accent-text border-[color-mix(in_srgb,var(--nt-accent)_50%,var(--border))] bg-[color-mix(in_srgb,var(--nt-accent)_14%,var(--surface))]" : "border-border bg-surface text-foreground-muted"}`} data-note-pin>
        <PinGlyph className={draft.pinned ? "nt-pin" : ""} />
      </button>
    </div>

    <section className={`nt-card nt-${draft.color} !p-4 space-y-3 hover:!translate-y-0 active:!scale-100`} data-note-sheet>
      <input value={draft.title} maxLength={LIMITS.title} onChange={(event) => change({ title: event.target.value })} placeholder={e("titlePlaceholder")} aria-label={e("titlePlaceholder")}
        className="w-full bg-transparent text-[24px] font-black tracking-tight outline-none placeholder:text-foreground-muted/60" data-note-title />
      <textarea ref={body} value={draft.body} maxLength={LIMITS.body} rows={4} onChange={(event) => { change({ body: event.target.value }); grow(); }} onFocus={grow} placeholder={e("bodyPlaceholder")} aria-label={e("bodyPlaceholder")}
        className="block min-h-[110px] w-full resize-none bg-transparent text-[16px] leading-relaxed outline-none placeholder:text-foreground-muted/60" data-note-body />
      {looksLikeSecret([draft.title, draft.body, ...draft.items.map((item) => item.text)].join("\n")) && (
        <p role="status" className="flex gap-2 rounded-xl border px-3 py-2 text-xs leading-snug" style={{ borderColor: "color-mix(in srgb, var(--danger) 40%, var(--border))", background: "color-mix(in srgb, var(--danger) 8%, var(--surface))" }} data-note-secret>
          <span aria-hidden>🔐</span>
          <span>{e("secretWarning")}</span>
        </p>
      )}

      {listOpen && <div className="relative space-y-1" data-note-list>
        {progress && <div className="mb-2 flex items-center gap-3 text-xs font-bold">
          <span className={progress.done === progress.total ? "bk-in-text" : "text-foreground-muted"} data-note-progress>{progress.done === progress.total ? `${e("done")} ✓` : e("progress", { done: progress.done, total: progress.total })}</span>
          <span className="nt-progress flex-1"><span style={{ width: `${progress.share * 100}%` }} /></span>
        </div>}
        <ul className="divide-y divide-[color-mix(in_srgb,var(--foreground)_8%,transparent)]">
          {sortItems(draft.items).map((item) => <li key={item.id} className={`flex items-center gap-3 py-1.5 ${item.done ? "is-done" : ""}`} data-note-item={item.id}>
            <button type="button" role="checkbox" aria-checked={item.done} aria-label={item.text} onClick={() => toggleItem(item.id)} className="grid h-10 w-10 shrink-0 place-items-center" data-note-item-toggle={item.id}>
              <span className={`nt-box text-[13px] font-black ${item.done ? "is-done" : ""}`} aria-hidden>{item.done ? "✓" : ""}</span>
            </button>
            <span className="min-w-0 flex-1 break-words text-[15px]"><span className="nt-strike">{item.text}</span></span>
            <button type="button" aria-label={e("removeItem", { text: item.text })} onClick={() => setItems(draft.items.filter((other) => other.id !== item.id))} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-foreground-muted hover:bg-surface-muted">×</button>
          </li>)}
        </ul>
        <form className="flex items-center gap-2 pt-1" onSubmit={(event) => { event.preventDefault(); addItem(); }}>
          <input value={itemText} maxLength={LIMITS.item} onChange={(event) => setItemText(event.target.value)} placeholder={e("itemPlaceholder")} aria-label={e("addItem")}
            className="min-h-11 min-w-0 flex-1 rounded-2xl border border-border bg-surface px-3 text-[16px] outline-none focus:border-[var(--nt-accent)]" data-note-item-input />
          <button type="submit" disabled={!itemText.trim()} aria-label={e("addItem")} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white disabled:opacity-40" style={{ background: "var(--nt-accent)" }} data-note-add-item>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </form>
        {burst && <span key={burst.key} aria-hidden className="pointer-events-none absolute start-1/2 top-0">{burst.pieces.map((piece, i) => <span key={i} className="nt-confetti" style={{ background: piece.color, ["--x" as string]: `${piece.x}px`, ["--y" as string]: `${piece.y}px` } as CSSProperties} />)}</span>}
      </div>}
    </section>

    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={listOpen} onClick={() => setListOpen((open) => !open || draft.items.length > 0)} className="nt-chip flex items-center gap-1.5" data-note-list-toggle>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="6" height="6" rx="1.5" /><path d="M4.5 7l1 1 2-2M13 7h8M3 15h6v6H3zM13 18h8" /></svg>
        {e("list")}
      </button>
      <button type="button" aria-pressed={reminderOpen} onClick={() => setReminderOpen((open) => !open || !!draft.remind_at)} className="nt-chip flex items-center gap-1.5" data-note-reminder-toggle>
        <span aria-hidden>🔔</span>
        {draft.remind_at ? e("reminderSet", { when: new Date(draft.remind_at).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) : e("reminder")}
      </button>
    </div>

    {reminderOpen && <div className="space-y-2 rounded-2xl border border-border bg-surface p-3" data-note-reminder>
      <label htmlFor="note-remind-at" className="block text-[11px] font-extrabold uppercase tracking-[.1em] text-foreground-muted">{e("reminderLabel")}</label>
      <div className="flex items-center gap-2">
        <input id="note-remind-at" type="datetime-local" value={draft.remind_at ? toLocalInput(draft.remind_at) : ""} onChange={(event) => setReminder(event.target.value ? fromLocalInput(event.target.value) : null)}
          className="min-h-11 min-w-0 flex-1 rounded-2xl border border-border bg-surface px-3 text-[16px] outline-none focus:border-[var(--nt-accent)]" data-note-remind-at />
        {draft.remind_at && <button type="button" onClick={() => setReminder(null)} className="min-h-11 shrink-0 px-3 text-sm font-semibold text-foreground-muted" data-note-reminder-clear>{e("reminderClear")}</button>}
      </div>
      <p className="text-xs text-foreground-muted">{reminderPast ? e("reminderPast") : e("reminderHint")}</p>
      {noDevice && <p className="text-xs font-semibold"><Link href="/profil/notifications" className="text-accent underline">{e("reminderNoDevice")}</Link></p>}
    </div>}

    <fieldset className="min-w-0">
      <legend className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-[.1em] text-foreground-muted">{e("color")}</legend>
      <div className="flex flex-wrap gap-2.5">
        {NOTE_COLORS.map((color) => <button key={color} type="button" aria-pressed={draft.color === color} aria-label={t(`notes.colors.${color}`)} onClick={() => change({ color })}
          className={`h-9 w-9 rounded-full border-2 transition active:scale-90 ${draft.color === color ? "scale-110 border-foreground" : "border-border"}`} style={{ background: SWATCH[color] }} data-note-color={color} />)}
      </div>
    </fieldset>

    <fieldset className="min-w-0">
      <legend className="mb-2 px-1 text-[11px] font-extrabold uppercase tracking-[.1em] text-foreground-muted">{e("tags")}</legend>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => <button key={tag} type="button" aria-pressed={draft.tags.includes(tag)} onClick={() => toggleTag(tag)} className="nt-chip" data-note-tag={tag}>#{tagLabel(tag)}</button>)}
        <form className="flex" onSubmit={(event) => { event.preventDefault(); addTag(); }}>
          <input value={tagText} maxLength={LIMITS.tag + 1} onChange={(event) => setTagText(event.target.value)} onBlur={addTag} placeholder={`+ ${e("tagPlaceholder")}`} aria-label={e("addTag")}
            className="min-h-9 w-36 rounded-full border border-dashed border-border bg-transparent px-3 text-[16px] outline-none focus:border-[var(--nt-accent)]" data-note-tag-input />
        </form>
      </div>
    </fieldset>

    <button type="button" onClick={remove} className="mx-auto block min-h-11 px-4 text-sm font-semibold bk-out-text" data-note-delete>{e("delete")}</button>
  </div>;
}
