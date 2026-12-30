"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setModuleEnabled } from "@/lib/actions/modules";
import { CORE_MODULES, type CoreModule } from "@/lib/modules";
import { useOnline } from "@/lib/offline/outbox";
import { Icon, type IconName } from "@/components/ui/icon";

const LOOK: Record<CoreModule, { color: string; icon: IconName }> = {
  nutrition: { color: "var(--nutrition)", icon: "fork-knife" },
  humeur: { color: "var(--mood)", icon: "smiley" },
  sommeil: { color: "#818cf8", icon: "moon-stars" },
  bilan: { color: "var(--accent)", icon: "chart-bar" },
  objectifs: { color: "var(--go-rose)", icon: "mountains" },
  amis: { color: "var(--fr-1)", icon: "users" },
};

/** Profile > My modules: Meals, Mood, Sleep, Weekly review, Goals and Friends on or off. Off hides; the data is kept. */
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
            <Icon name={icon} size={24} />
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
