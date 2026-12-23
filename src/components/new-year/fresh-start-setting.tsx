"use client";

import { useTransition } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setFreshStart } from "@/lib/actions/new-year";
import { formatLocalizedDate } from "@/lib/format-date";
import { useOnline } from "@/lib/offline/outbox";

/** Profile > Settings: change one's mind about the New Year's fresh start, either way. */
export function FreshStartSetting({ since, year, available }: { since: string | null; year: number; available: boolean }) {
  const { t, language } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`newYear.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const on = since !== null;

  const toggle = () => startTransition(async () => {
    try {
      const result = await setFreshStart(!on);
      if (result.error) toast.error(n(result.error === "schema" ? "settings.schema" : "error"));
      else toast.success(n(on ? "settings.offSaved" : "settings.onSaved"));
    } catch {
      toast.error(n("error"));
    }
  });

  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{n("settings.title")}</p>
        <p className="text-xs text-foreground-muted" data-fresh-start-text>
          {!available ? n("settings.schema") : since ? n("since", { date: formatLocalizedDate(since, language, { day: "numeric", month: "long", year: "numeric" }) }) : n("settings.off", { year })}
        </p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={n("settings.title")} disabled={!available || pending || !online} onClick={toggle} className="bk-switch disabled:opacity-50" data-fresh-start-switch />
    </div>
  );
}
