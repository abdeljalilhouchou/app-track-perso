"use client";

import { createPortal } from "react-dom";
import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useT } from "@/components/language-provider";
import { Icon } from "@/components/ui/icon";
import { useActionToast } from "@/components/toast/use-action-toast";
import { addWater } from "@/lib/actions/nutrition";
import { localToday, queueable, useOnline } from "@/lib/offline/outbox";
import { useModulesOff } from "@/components/modules/modules-provider";
import { SleepSheet } from "@/components/sleep/sleep-sheet";
import { NoteQuickSheet } from "@/components/notes/note-quick-sheet";

/** The centre "+" of the floating menu: log last night, note the mood, add a food, or +250 ml of water. */
const MONEY = [
  { kind: "expense", icon: "arrow-down", gradient: "linear-gradient(160deg, #fb7185 0%, #e11d48 100%)", glow: "#e11d48" },
  { kind: "income", icon: "arrow-up", gradient: "linear-gradient(160deg, #4ade80 0%, #059669 100%)", glow: "#059669" },
  { kind: "transfer", icon: "arrows-left-right", gradient: "linear-gradient(160deg, #818cf8 0%, #4338ca 100%)", glow: "#4338ca" },
] as const;

export function QuickAddMenu({ budgetEnabled = false, notesEnabled = false }: { budgetEnabled?: boolean; notesEnabled?: boolean }) {
  const t = useT();
  const run = useActionToast();
  const online = useOnline();
  const off = useModulesOff();
  const [open, setOpen] = useState(false);
  const [sleep, setSleep] = useState(false);
  const [note, setNote] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const tile = "flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-surface px-2 text-center text-sm font-bold transition active:scale-[.98] disabled:opacity-60";
  const hint = "text-[11px] font-medium text-foreground-muted";
  const close = () => setOpen(false);

  return <>
    <button type="button" aria-label={t("home.quick.label")} aria-expanded={open} aria-controls="quick-add-panel" onClick={() => setOpen((value) => !value)} className="quick-add-button" data-quick-add>
      <Icon name="plus" size={24} className={`transition-transform duration-200 ${open ? "rotate-45" : ""}`} />
    </button>
    {/* Rendered on the page, not inside the bar: the bar's backdrop blur would otherwise
        trap the dimmed backdrop inside the bar itself and blur the tabs. */}
    {open && createPortal(<>
      <button type="button" aria-label={t("home.quick.close")} onClick={close} className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] md:hidden" />
      <div id="quick-add-panel" role="dialog" aria-label={t("home.quick.label")} className="quick-add-panel md:hidden" data-quick-add-panel>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-foreground-muted">{t("home.quick.label")}</p>
        {/* Money first when the Budget module is on: three coloured tiles that open the add sheet. */}
        {budgetEnabled && <p className="mb-2 text-[11px] font-bold uppercase tracking-[.1em] text-foreground-muted">{t("budget.quick.money")}</p>}
        {budgetEnabled && <div className="mb-4 grid grid-cols-3 gap-2.5" data-quick-money>
          {MONEY.map(({ kind, icon, gradient, glow }, index) => online
            ? <Link key={kind} href={`/budget?add=${kind}`} onClick={close} className="quick-money-tile" style={{ background: gradient, boxShadow: `inset 0 1px 0 rgba(255,255,255,.35), 0 18px 30px -18px ${glow}`, ["--i" as string]: index } as CSSProperties} data-quick-budget={kind}>
                <Icon name={icon} size={22} color="#fff" />
                <span><span className="block text-[15px] font-bold">{t(`budget.quick.${kind}`)}</span><span className="block text-[11px] font-medium opacity-85">{t(`budget.quick.${kind}Hint`)}</span></span>
              </Link>
            : <span key={kind} aria-disabled="true" className="quick-money-tile cursor-not-allowed opacity-50" style={{ background: gradient } as CSSProperties}>
                <Icon name={icon} size={22} color="#fff" />
                <span><span className="block text-[15px] font-bold">{t(`budget.quick.${kind}`)}</span><span className="block text-[11px] font-medium opacity-85">{t("offline.needsNetwork")}</span></span>
              </span>)}
        </div>}
        {budgetEnabled && <p className="mb-2 text-[11px] font-bold uppercase tracking-[.1em] text-foreground-muted">{t("budget.quick.wellbeing")}</p>}
        <div className="grid grid-cols-2 gap-2.5">
          {!off.includes("sommeil") && <button type="button" onClick={() => { close(); setSleep(true); }} className={tile} style={{ borderColor: "color-mix(in srgb, #818cf8 40%, var(--border))", background: "color-mix(in srgb, #818cf8 10%, var(--surface))" }} data-quick-sleep><Icon name="moon-stars" size={26} color="#818cf8" />{t("sleep.quick.night")}<span className={hint}>{t("sleep.quick.nightHint")}</span></button>}
          {!off.includes("humeur") && <Link href="/humeur#checkin" onClick={close} className={tile}><Icon name="smiley" size={26} color="var(--mood)" />{t("home.quick.mood")}<span className={hint}>{t("sleep.quick.moodHint")}</span></Link>}
          {off.includes("nutrition") ? null : online
            ? <Link href="/nutrition?add=1" onClick={close} className={tile}><Icon name="fork-knife" size={26} color="var(--nutrition)" />{t("sleep.quick.food")}<span className={hint}>{t("sleep.quick.foodHint")}</span></Link>
            : <span aria-disabled="true" className={`${tile} cursor-not-allowed border-dashed opacity-60`} data-quick-food-offline><Icon name="fork-knife" size={26} color="var(--foreground-muted)" />{t("sleep.quick.food")}<span className={hint}>{t("offline.needsNetwork")}</span></span>}
          {!off.includes("nutrition") && <button type="button" disabled={pending} onClick={() => startTransition(async () => { await run(queueable({ kind: "water", date: localToday(), ml: 250 }, () => addWater(250)), { success: t("home.now.waterAdded", { ml: 250 }) }); close(); })} className={tile}><Icon name="drop" size={26} color="var(--water)" />{t("home.quick.water")}<span className={hint}>{t("sleep.quick.waterHint")}</span></button>}
          <Link href="/sport" onClick={close} className={tile} data-quick-sport><Icon name="barbell" size={26} color="var(--sport)" />{t("home.quick.sport")}<span className={hint}>{t("home.quick.sportHint")}</span></Link>
          <Link href="/habits" onClick={close} className={tile} data-quick-habits><Icon name="check-circle" size={26} color="var(--habit)" />{t("home.quick.habits")}<span className={hint}>{t("home.quick.habitsHint")}</span></Link>
        </div>
        {/* Notes: a full-width tile under the others, it works offline too. */}
        {notesEnabled && <button type="button" onClick={() => { close(); setNote(true); }} className="mt-2.5 flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-4 text-start transition active:scale-[.98]" style={{ borderColor: "color-mix(in srgb, var(--nt-accent) 45%, var(--border))", background: "color-mix(in srgb, var(--nt-accent) 10%, var(--surface))" }} data-quick-note>
          <Icon name="note-pencil" size={26} color="var(--nt-accent)" />
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{t("notes.quick.tile")}</span><span className="block text-[11px] font-medium text-foreground-muted">{t("notes.quick.hint")}</span></span>
        </button>}
      </div>
    </>, document.body)}
    {sleep && <SleepSheet onClose={() => setSleep(false)} />}
    {note && <NoteQuickSheet onClose={() => setNote(false)} />}
  </>;
}
