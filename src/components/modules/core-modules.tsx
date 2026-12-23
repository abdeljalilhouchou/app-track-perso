"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setModuleEnabled } from "@/lib/actions/modules";
import { CORE_MODULES, type CoreModule } from "@/lib/modules";
import { useOnline } from "@/lib/offline/outbox";

const LOOK: Record<CoreModule, { color: string; icon: ReactNode }> = {
  nutrition: { color: "var(--nutrition)", icon: <path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 8v10" /> },
  humeur: { color: "var(--mood)", icon: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" /></> },
  sommeil: { color: "#818cf8", icon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /> },
  bilan: { color: "var(--accent)", icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> },
};

/** Profile > My modules: Meals, Mood, Sleep and Weekly review on or off. Off hides; the data is kept. */
export function CoreModules({ off, available }: { off: readonly CoreModule[]; available: boolean }) {
  const { t } = useLanguage();
  const m = (key: string, vars?: Record<string, string>) => t(`modules.${key}`, vars);
  const toast = useToast();
  const router = useRouter();
  const online = useOnline();
  // One change at a time: each one rewrites the whole list.
  const [pending, startTransition] = useTransition();

  const toggle = (module: CoreModule, enabled: boolean) => {
    const name = m(`${module}.name`);
    if (enabled && !window.confirm(m("disableConfirm", { name }))) return;
    startTransition(async () => {
      try {
        const result = await setModuleEnabled(module, !enabled);
        if (result.error) { toast.error(m(result.error === "schema" ? "schema" : "error")); return; }
        toast.success(m(enabled ? "disabled" : "enabled", { name }));
        router.refresh();
      } catch {
        toast.error(m("error"));
      }
    });
  };

  return <section className="overflow-hidden rounded-[24px] border border-border bg-surface" data-core-modules>
    <ul className="divide-y divide-border">
      {CORE_MODULES.map((module) => {
        const enabled = !off.includes(module);
        const { color, icon } = LOOK[module];
        return <li key={module} className="flex items-center gap-3 p-4" data-core-module={module}>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }} aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{m(`${module}.name`)}</p>
            <p className="text-xs text-foreground-muted">{m(`${module}.desc`)}</p>
          </div>
          <button type="button" role="switch" aria-checked={enabled} aria-label={m(`${module}.name`)} disabled={!available || pending || !online} onClick={() => toggle(module, enabled)} className="bk-switch disabled:opacity-50" data-core-switch={module} />
        </li>;
      })}
    </ul>
    <p className="border-t border-border px-4 py-3 text-xs text-foreground-muted" data-core-schema={available ? undefined : ""}>{m(available ? "kept" : "schema")}</p>
  </section>;
}
