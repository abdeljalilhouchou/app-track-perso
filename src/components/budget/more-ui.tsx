"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import type { Account } from "@/lib/budget";

export const chevron = (d: string, size = 16) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d={d} /></svg>;

/** A screen's top: a round back button, the title and a line under it, something on the right. */
export function MoreHeader({ title, subtitle, back = "/budget", backLabel, right }: { title: string; subtitle?: string; back?: string; backLabel?: string; right?: ReactNode }) {
  const { t } = useLanguage();
  return <div className="bk-in flex items-center gap-3" style={{ ["--i" as string]: 0 } as CSSProperties}>
    <Link href={back} aria-label={backLabel ?? t("budgetMore.back")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-foreground transition hover:bg-surface-muted" data-budget-more-back>{chevron("M15 5l-7 7 7 7")}</Link>
    <div className="min-w-0 flex-1">
      <h1 className="line-clamp-2 text-[22px] font-extrabold leading-tight tracking-tight">{title}</h1>
      {subtitle && <p className="truncate text-[13px] text-foreground-muted">{subtitle}</p>}
    </div>
    {right}
  </div>;
}

/** A bottom sheet (a centred card on wide screens): Escape and the backdrop close it; the page behind stays still. */
export function Sheet({ title, onClose, children, label, data }: { title: string; onClose: () => void; children: ReactNode; label: string; data?: string }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  return <>
    <button type="button" aria-label={t("budgetMore.close")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby={label} className="budget-sheet" {...(data ? { [`data-${data}`]: "" } : {})}>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id={label} className="min-w-0 truncate text-[22px] font-extrabold text-[var(--sh-ink)]">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t("budgetMore.close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--sh-soft)] text-[var(--sh-mut)]">✕</button>
      </div>
      {children}
    </section>
  </>;
}

/** The accounts as chips with their card colour; `none` adds a first chip for "no account". */
export function AccountChips({ accounts, value, onChange, color = "#818cf8", none, data = "budget-more-account" }: {
  accounts: Account[]; value: string | null; onChange: (id: string | null) => void; color?: string; none?: string; data?: string;
}) {
  return <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
    {none && <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className="budget-chip shrink-0" style={{ ["--chip" as string]: color } as CSSProperties} {...{ [`data-${data}`]: "none" }}>{none}</button>}
    {accounts.map((item) => <button key={item.id} type="button" aria-pressed={value === item.id} onClick={() => onChange(item.id)} className="budget-chip flex shrink-0 items-center gap-2" style={{ ["--chip" as string]: color } as CSSProperties} {...{ [`data-${data}`]: item.id }}>
      <span className={`bk-${item.style} h-3.5 w-5 rounded-[4px]`} aria-hidden />{item.name}</button>)}
  </div>;
}

export const legend = "mb-2 text-xs font-bold tracking-[.04em] text-[var(--sh-mut)]";
export const sectionTitle = "text-xs font-bold uppercase tracking-[.1em] text-foreground-muted";

/** The result of a server action turned into the message to show. */
export function errorKey(error: string) {
  return error === "schema" ? "budgetMore.schema" : error === "validation" ? "budgetMore.invalid" : "budgetMore.error";
}
