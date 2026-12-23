"use client";

import { createPortal } from "react-dom";
import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useT } from "@/components/language-provider";
import { useActionToast } from "@/components/toast/use-action-toast";
import { addWater } from "@/lib/actions/nutrition";
import { localToday, queueable, useOnline } from "@/lib/offline/outbox";
import { useModulesOff } from "@/components/modules/modules-provider";
import { SleepSheet } from "@/components/sleep/sleep-sheet";
import { NoteQuickSheet } from "@/components/notes/note-quick-sheet";

const PATHS = {
  night: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  mood: <><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></>,
  food: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>,
  water: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />,
  sport: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  habit: <><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8 12.5l2.7 2.7L16 9.5" /></>,
};
const Icon = ({ name, color }: { name: keyof typeof PATHS; color: string }) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{PATHS[name]}</svg>;

/** The centre "+" of the floating menu: log last night, note the mood, add a food, or +250 ml of water. */
const MONEY = [
  { kind: "expense", path: "M12 5v14M6 13l6 6 6-6", gradient: "linear-gradient(160deg, #fb7185 0%, #e11d48 100%)", glow: "#e11d48" },
  { kind: "income", path: "M12 19V5M6 11l6-6 6 6", gradient: "linear-gradient(160deg, #4ade80 0%, #059669 100%)", glow: "#059669" },
  { kind: "transfer", path: "M4 8h14l-3-3M20 16H6l3 3", gradient: "linear-gradient(160deg, #818cf8 0%, #4338ca 100%)", glow: "#4338ca" },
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
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden className={`transition-transform duration-200 ${open ? "rotate-45" : ""}`}><path d="M12 5v14M5 12h14" /></svg>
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
          {MONEY.map(({ kind, path, gradient, glow }, index) => online
            ? <Link key={kind} href={`/budget?add=${kind}`} onClick={close} className="quick-money-tile" style={{ background: gradient, boxShadow: `inset 0 1px 0 rgba(255,255,255,.35), 0 18px 30px -18px ${glow}`, ["--i" as string]: index } as CSSProperties} data-quick-budget={kind}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
                <span><span className="block text-[15px] font-bold">{t(`budget.quick.${kind}`)}</span><span className="block text-[11px] font-medium opacity-85">{t(`budget.quick.${kind}Hint`)}</span></span>
              </Link>
            : <span key={kind} aria-disabled="true" className="quick-money-tile cursor-not-allowed opacity-50" style={{ background: gradient } as CSSProperties}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
                <span><span className="block text-[15px] font-bold">{t(`budget.quick.${kind}`)}</span><span className="block text-[11px] font-medium opacity-85">{t("offline.needsNetwork")}</span></span>
              </span>)}
        </div>}
        {budgetEnabled && <p className="mb-2 text-[11px] font-bold uppercase tracking-[.1em] text-foreground-muted">{t("budget.quick.wellbeing")}</p>}
        <div className="grid grid-cols-2 gap-2.5">
          {!off.includes("sommeil") && <button type="button" onClick={() => { close(); setSleep(true); }} className={tile} style={{ borderColor: "color-mix(in srgb, #818cf8 40%, var(--border))", background: "color-mix(in srgb, #818cf8 10%, var(--surface))" }} data-quick-sleep><Icon name="night" color="#818cf8" />{t("sleep.quick.night")}<span className={hint}>{t("sleep.quick.nightHint")}</span></button>}
          {!off.includes("humeur") && <Link href="/humeur#checkin" onClick={close} className={tile}><Icon name="mood" color="var(--mood)" />{t("home.quick.mood")}<span className={hint}>{t("sleep.quick.moodHint")}</span></Link>}
          {off.includes("nutrition") ? null : online
            ? <Link href="/nutrition?add=1" onClick={close} className={tile}><Icon name="food" color="var(--nutrition)" />{t("sleep.quick.food")}<span className={hint}>{t("sleep.quick.foodHint")}</span></Link>
            : <span aria-disabled="true" className={`${tile} cursor-not-allowed border-dashed opacity-60`} data-quick-food-offline><Icon name="food" color="var(--foreground-muted)" />{t("sleep.quick.food")}<span className={hint}>{t("offline.needsNetwork")}</span></span>}
          {!off.includes("nutrition") && <button type="button" disabled={pending} onClick={() => startTransition(async () => { await run(queueable({ kind: "water", date: localToday(), ml: 250 }, () => addWater(250)), { success: t("home.todo.waterAdded") }); close(); })} className={tile}><Icon name="water" color="var(--water)" />{t("home.quick.water")}<span className={hint}>{t("sleep.quick.waterHint")}</span></button>}
          <Link href="/sport" onClick={close} className={tile} data-quick-sport><Icon name="sport" color="var(--sport)" />{t("home.quick.sport")}<span className={hint}>{t("home.quick.sportHint")}</span></Link>
          <Link href="/habits" onClick={close} className={tile} data-quick-habits><Icon name="habit" color="var(--habit)" />{t("home.quick.habits")}<span className={hint}>{t("home.quick.habitsHint")}</span></Link>
        </div>
        {/* Notes: a full-width tile under the others, it works offline too. */}
        {notesEnabled && <button type="button" onClick={() => { close(); setNote(true); }} className="mt-2.5 flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-4 text-start transition active:scale-[.98]" style={{ borderColor: "color-mix(in srgb, var(--nt-accent) 45%, var(--border))", background: "color-mix(in srgb, var(--nt-accent) 10%, var(--surface))" }} data-quick-note>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--nt-accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
          <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{t("notes.quick.tile")}</span><span className="block text-[11px] font-medium text-foreground-muted">{t("notes.quick.hint")}</span></span>
        </button>}
      </div>
    </>, document.body)}
    {sleep && <SleepSheet onClose={() => setSleep(false)} />}
    {note && <NoteQuickSheet onClose={() => setNote(false)} />}
  </>;
}
