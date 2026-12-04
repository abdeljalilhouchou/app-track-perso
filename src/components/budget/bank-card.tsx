"use client";

import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";
import { formatMoney, SYMBOL, type Account } from "@/lib/budget";

const HIDE_KEY = "budget-hide-amounts";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === HIDE_KEY) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
};
const readHidden = () => { try { return localStorage.getItem(HIDE_KEY) === "1"; } catch { return false; } };

/** "Hide amounts", remembered on this phone only. */
export function useHiddenAmounts(): [boolean, () => void] {
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);
  const toggle = () => {
    try { localStorage.setItem(HIDE_KEY, hidden ? "0" : "1"); } catch { /* private mode: stays as is */ }
    listeners.forEach((listener) => listener());
  };
  return [hidden, toggle];
}

/** An amount that blurs when amounts are hidden. */
export function Amount({ hidden, children, className = "", style }: { hidden: boolean; children: ReactNode; className?: string; style?: CSSProperties }) {
  return <span className={`budget-amount ${hidden ? "is-hidden" : ""} ${className}`} style={style} aria-hidden={hidden || undefined}>{children}</span>;
}

function Chip() {
  return <svg width="40" height="31" viewBox="0 0 44 34" aria-hidden className="bk-chip">
    <defs><linearGradient id="bk-chip-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fbe7b0" /><stop offset=".45" stopColor="#d9b35e" /><stop offset=".7" stopColor="#b8903f" /><stop offset="1" stopColor="#f1d58c" /></linearGradient></defs>
    <rect x=".5" y=".5" width="43" height="33" rx="7" fill="url(#bk-chip-gold)" stroke="#8a6a2a" strokeOpacity=".7" />
    <path d="M0 11.5h13M0 22.5h13M31 11.5h13M31 22.5h13M13 0v34M31 0v34M13 17h18M22 0v8M22 26v8" stroke="#7a5a1e" strokeOpacity=".55" fill="none" />
    <rect x="16" y="9" width="12" height="16" rx="3" fill="none" stroke="#7a5a1e" strokeOpacity=".5" />
  </svg>;
}

function Bill() {
  return <svg width="44" height="29" viewBox="0 0 46 30" aria-hidden className="bk-chip">
    <rect x="1" y="1" width="44" height="28" rx="4" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.4" />
    <circle cx="23" cy="15" r="7" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.4" />
    <path d="M7 8v14M39 8v14" stroke="currentColor" strokeOpacity=".4" strokeWidth="1.4" />
  </svg>;
}

/**
 * One account drawn as a payment card. The top row (name and balance) stays readable when the
 * card sits in the wallet's pile with only 40 px showing.
 */
export function BankCard({ account, balance, hidden, className = "", style, children, topAmount = true, tag }: {
  account: Account; balance: number; hidden: boolean; className?: string; style?: CSSProperties; children?: ReactNode;
  /** The small balance in the top row, for the pile where only that row shows. */
  topAmount?: boolean;
  /** A compact card (no chip) with a label such as "FROM", and `children` as its amount. */
  tag?: string;
}) {
  const { t, language } = useLanguage();
  const foreign = account.currency !== "MAD";
  const kindLabel = t(`budget.kinds.${account.kind}`);
  const name = <span className="block truncate text-[14px] font-bold">{account.name}{foreign && <span className="bk-gold ms-1.5">{SYMBOL[account.currency]}</span>}</span>;
  if (tag) return <div className={`bk-card bk-${account.style} ${className}`} style={style} data-budget-card={account.id}>
    <span className="flex items-center justify-between gap-3"><span className="bk-muted text-[11px] font-bold tracking-[.12em]">{tag}</span>{account.kind === "cash" ? <Bill /> : <Chip />}</span>
    <span className="flex items-end justify-between gap-3">
      <span className="min-w-0">{name}<span data-emb className="bk-mono bk-muted mt-0.5 block text-[12px] tracking-[.1em]">{account.last4 ? `•••• ${account.last4}` : kindLabel}</span></span>
      {children}
    </span>
  </div>;
  return <div className={`bk-card bk-${account.style} ${className}`} style={style} data-budget-card={account.id}>
    <span className="bk-shine" aria-hidden />
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        {name}
        {kindLabel !== account.name && <span className="bk-muted mt-0.5 block text-[11.5px]">{kindLabel}</span>}
      </span>
      {topAmount && <Amount hidden={hidden} className="bk-num bk-top-amount shrink-0 text-[15px] font-semibold">{formatMoney(balance, account.currency, language)}</Amount>}
    </span>
    {account.kind === "cash" ? <Bill /> : <Chip />}
    <span className="flex items-end justify-between gap-3">
      <span className="min-w-0">
        <span data-emb className="bk-mono block text-[14px] tracking-[.14em]">{account.last4 ? `•••• ${account.last4}` : "•••• ••••"}</span>
        <span className="bk-muted mt-1.5 block text-[10.5px] font-semibold uppercase tracking-[.08em]">{t("budget.detail.balance")}</span>
        <Amount hidden={hidden} className="bk-num block text-[22px] font-bold leading-tight">{formatMoney(balance, account.currency, language)}</Amount>
      </span>
      {account.style === "graphite" ? <span className="bk-holo" aria-hidden /> : <span className="bk-muted text-end text-[10.5px] font-bold uppercase tracking-[.1em]">{t(`budget.kindsShort.${account.kind}`)}</span>}
    </span>
    {children}
  </div>;
}
