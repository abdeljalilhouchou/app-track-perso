"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setNotesEnabled } from "@/lib/actions/notes";
import { useOnline } from "@/lib/offline/outbox";

/** Profile > My modules: Notes on or off. Off hides it; the notes are kept. */
export function NotesModule({ enabled, available }: { enabled: boolean; available: boolean }) {
  const { t } = useLanguage();
  const m = (key: string) => t(`notes.modules.${key}`);
  const toast = useToast();
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    if (enabled && !window.confirm(m("disableConfirm"))) return;
    startTransition(async () => {
      try {
        const result = await setNotesEnabled(!enabled);
        if (result.error) { toast.error(result.error === "schema" ? t("notes.schema") : t("notes.error")); return; }
        toast.success(m(enabled ? "disabled" : "enabled"));
        if (!enabled) router.push("/notes"); else router.refresh();
      } catch {
        toast.error(t("notes.error"));
      }
    });
  };

  return <section className="overflow-hidden rounded-[24px] border border-border bg-surface" data-notes-module>
    <div className="flex items-center gap-3 p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg, #38bdf8, #0284c7)" }} aria-hidden>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{m("name")}</p>
        <p className="text-xs text-foreground-muted">{m("desc")}</p>
      </div>
      <button type="button" role="switch" aria-checked={enabled} aria-label={m("name")} disabled={!available || pending || !online} onClick={toggle} className="bk-switch disabled:opacity-50" data-notes-switch />
    </div>
    <p className="border-t border-border px-4 py-2.5 text-xs font-semibold" style={{ color: enabled ? "var(--nt-accent)" : "var(--foreground-muted)" }}>{m(enabled ? "on" : "off")}</p>
    {!available && <p className="border-t border-border px-4 py-3 text-xs text-foreground-muted" data-notes-schema>{t("notes.schema")}</p>}
    {enabled && <div className="border-t border-border p-4">
      <Link href="/notes" className="flex min-h-12 items-center justify-center rounded-2xl text-sm font-bold text-white" style={{ background: "var(--nt-accent)" }} data-notes-open>{m("open")}</Link>
    </div>}
    <p className="border-t border-border px-4 py-3 text-xs text-foreground-muted">{m("privacy")}</p>
  </section>;
}
