"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setEveningEnabled } from "@/lib/actions/evening";
import { useOnline } from "@/lib/offline/outbox";

/** Profile > My modules: Journal on or off. Off hides it; the evenings are kept. */
export function EveningModule({ enabled, available }: { enabled: boolean; available: boolean }) {
  const { t } = useLanguage();
  const m = (key: string) => t(`evening.modules.${key}`);
  const toast = useToast();
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    if (enabled && !window.confirm(m("disableConfirm"))) return;
    startTransition(async () => {
      try {
        const result = await setEveningEnabled(!enabled);
        if (result.error) { toast.error(result.error === "schema" ? t("evening.schema") : t("evening.error")); return; }
        toast.success(m(enabled ? "disabled" : "enabled"));
        if (!enabled) router.push("/journal"); else router.refresh();
      } catch {
        toast.error(t("evening.error"));
      }
    });
  };

  return <section className="overflow-hidden rounded-[24px] border border-border bg-surface" data-evening-module>
    <div className="flex items-center gap-3 p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg, #312e81, #6d28d9)" }} aria-hidden>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M16 5a8 8 0 1 0 3 12 6.5 6.5 0 0 1-3-12z" fill="#fde68a" /></svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{m("name")}</p>
        <p className="text-xs text-foreground-muted">{m("desc")}</p>
      </div>
      <button type="button" role="switch" aria-checked={enabled} aria-label={m("name")} disabled={!available || pending || !online} onClick={toggle} className="bk-switch disabled:opacity-50" data-evening-switch />
    </div>
    <p className="border-t border-border px-4 py-2.5 text-xs font-semibold" style={{ color: enabled ? "var(--ev-accent)" : "var(--foreground-muted)" }}>{m(enabled ? "on" : "off")}</p>
    {!available && <p className="border-t border-border px-4 py-3 text-xs text-foreground-muted" data-evening-schema>{t("evening.schema")}</p>}
    {enabled && <div className="border-t border-border p-4">
      <Link href="/journal" className="flex min-h-12 items-center justify-center rounded-2xl text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, #4f46e5, #7c3aed)" }} data-evening-open>{m("open")}</Link>
    </div>}
    <p className="border-t border-border px-4 py-3 text-xs text-foreground-muted">{m("privacy")}</p>
  </section>;
}
