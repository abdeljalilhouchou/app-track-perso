"use client";

import { useState, useTransition } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { FreshStartChoices, useItemName } from "@/components/new-year/fresh-start-choices";
import { chooseFreshStart, setFreshStart } from "@/lib/actions/new-year";
import type { ActionResult } from "@/lib/actions/result";
import { formatLocalizedDate } from "@/lib/format-date";
import type { FreshStartItem } from "@/lib/new-year";
import { useOnline } from "@/lib/offline/outbox";

/** Profile > Settings: change one's mind about the New Year's fresh start, for everything or habit by habit. */
export function FreshStartSetting({ since, items, year, available }: { since: string | null; items: FreshStartItem[]; year: number; available: boolean }) {
  const { t, language } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`newYear.${key}`, vars);
  const nameOf = useItemName();
  const toast = useToast();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  // null while the list is closed.
  const [carryOn, setCarryOn] = useState<Record<string, boolean> | null>(null);
  const on = since !== null;
  const afresh = items.filter((item) => item.since !== null);
  const partial = on && afresh.length > 0 && !items.every((item) => item.since === since);

  const save = (action: () => Promise<ActionResult>, saved: string) => startTransition(async () => {
    try {
      const result = await action();
      if (result.error) { toast.error(n(result.error === "schema" ? "settings.schema" : "error")); return; }
      toast.success(n(saved));
      setCarryOn(null);
    } catch {
      toast.error(n("error"));
    }
  });

  const text = !available ? n("settings.schema")
    : !on ? n("settings.off", { year })
    : partial ? n("sinceFor", { names: afresh.map(nameOf).join(", ") })
    : n("since", { date: formatLocalizedDate(since, language, { day: "numeric", month: "long", year: "numeric" }) });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{n("settings.title")}</p>
          <p className="text-xs text-foreground-muted" data-fresh-start-text>{text}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={n("settings.title")} disabled={!available || pending || !online} onClick={() => save(() => setFreshStart(!on), on ? "settings.offSaved" : "settings.onSaved")} className="bk-switch disabled:opacity-50" data-fresh-start-switch />
      </div>
      {items.length > 1 && (
        <button type="button" aria-expanded={carryOn !== null} disabled={pending} onClick={() => setCarryOn(carryOn ? null : Object.fromEntries(items.map((item) => [item.key, item.since === null])))} className="min-h-11 text-sm font-semibold text-accent disabled:opacity-50" data-fresh-start-choose>
          {n(carryOn ? "choose.cancel" : "chooseTitle")}
        </button>
      )}
      {carryOn && (
        <div className="space-y-3">
          <p className="text-xs text-foreground-muted">{n("choose.hint")}</p>
          <FreshStartChoices items={items} carryOn={carryOn} disabled={pending} onChange={(key, value) => setCarryOn({ ...carryOn, [key]: value })} />
          <button type="button" disabled={pending || !online} onClick={() => save(() => chooseFreshStart(carryOn), "choose.saved")} className="min-h-12 w-full rounded-2xl bg-accent font-bold text-on-accent disabled:opacity-60" data-fresh-start-save>{n("choose.save")}</button>
        </div>
      )}
    </div>
  );
}
