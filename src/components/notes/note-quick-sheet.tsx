"use client";

import { useEffect, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { saveNote } from "@/lib/actions/notes";
import { localToday, queueable } from "@/lib/offline/outbox";
import { LIMITS, SUGGESTED_TAGS, validateNoteInput } from "@/lib/notes";
import { useTagLabel } from "@/components/notes/note-ui";
import { Icon } from "@/components/ui/icon";

/** Capture from the "+": a few words and a tag, saved in one tap (kept on the phone offline). */
export function NoteQuickSheet({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const q = (key: string) => t(`notes.quick.${key}`);
  const toast = useToast();
  const router = useRouter();
  const tagLabel = useTagLabel();
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  const save = () => startTransition(async () => {
    const id = crypto.randomUUID();
    const input = validateNoteInput({ id, note_date: localToday(), title: "", body: text, color: "none", tags, pinned: false, items: [] });
    if (!input) return;
    try {
      const result = await queueable({ kind: "note", input }, () => saveNote(input))();
      if (result.error) { toast.error(result.error === "schema" ? t("notes.schema") : t("notes.error")); return; }
      const queued = "queued" in result && result.queued;
      toast.success(queued ? q("queued") : q("saved"));
      onClose();
      if (!queued) router.refresh();
    } catch {
      toast.error(t("notes.error"));
    }
  });

  return <>
    <button type="button" aria-label={t("budgetMore.close")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby="note-quick-title" className="budget-sheet" data-note-quick>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id="note-quick-title" className="text-[22px] font-extrabold text-[var(--sh-ink)]">{q("title")}</h2>
        <button type="button" onClick={onClose} aria-label={t("budgetMore.close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--sh-soft)] text-[var(--sh-mut)]"><Icon name="x" inline /></button>
      </div>
      <textarea autoFocus value={text} maxLength={LIMITS.body} rows={4} onChange={(event) => setText(event.target.value)} placeholder={q("placeholder")} aria-label={q("title")}
        className="budget-input min-h-[110px] resize-none py-3 text-[16px] leading-relaxed" style={{ borderColor: "rgba(56,189,248,.5)" }} data-note-quick-text />
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_TAGS.map((tag) => <button key={tag} type="button" aria-pressed={tags.includes(tag)} onClick={() => setTags((list) => list.includes(tag) ? list.filter((item) => item !== tag) : [...list, tag])}
          className="budget-chip" style={{ ["--chip" as string]: "#38bdf8" } as CSSProperties} data-note-quick-tag={tag}>#{tagLabel(tag)}</button>)}
      </div>
      <button type="button" onClick={save} disabled={pending || !text.trim()} className="min-h-14 rounded-[18px] text-base font-extrabold text-[#04121c] transition active:scale-[.98] disabled:opacity-50" style={{ background: "linear-gradient(135deg, #7dd3fc, #38bdf8)" }} data-note-quick-save>{q("save")}</button>
    </section>
  </>;
}
