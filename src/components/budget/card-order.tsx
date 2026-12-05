"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useLanguage } from "@/components/language-provider";
import { Amount } from "@/components/budget/bank-card";
import { formatMoney, moveItem, type Account } from "@/lib/budget";

const ROW = 70;

/**
 * "Card order": the cards as a list, the one in front first. Each moves with its ≡ handle or with
 * the arrows (keyboard and screen readers). `onDone` gets the new order, back of the pile first.
 */
export function CardOrder({ accounts, balances, hidden, onDone }: {
  accounts: Account[]; balances: Record<string, number>; hidden: boolean; onDone: (ids: string[]) => void;
}) {
  const { t, language } = useLanguage();
  const o = (key: string, vars?: Record<string, string | number>) => t(`budget.order.${key}`, vars);
  // Shown front first: the reverse of the pile.
  const [list, setList] = useState(() => [...accounts].reverse());
  const [drag, setDrag] = useState<{ id: string; from: number; dy: number } | null>(null);
  const start = useRef<{ y: number; pointer: number } | null>(null);
  const [said, setSaid] = useState("");
  const finish = () => onDone([...list].reverse().map((account) => account.id));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onDone([...list].reverse().map((account) => account.id)); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [list, onDone]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = moveItem(list, from, to);
    setList(next);
    navigator.vibrate?.(8);
    setSaid(o("moved", { name: next[to].name, place: to + 1, count: next.length }));
  };
  const target = drag ? Math.max(0, Math.min(list.length - 1, drag.from + Math.round(drag.dy / ROW))) : -1;

  const onDown = (event: ReactPointerEvent, id: string, index: number) => {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    start.current = { y: event.clientY, pointer: event.pointerId };
    setDrag({ id, from: index, dy: 0 });
    navigator.vibrate?.(10);
  };
  const onMove = (event: ReactPointerEvent) => {
    if (!start.current || start.current.pointer !== event.pointerId || !drag) return;
    setDrag({ ...drag, dy: event.clientY - start.current.y });
  };
  const onUp = (event: ReactPointerEvent) => {
    if (!start.current || start.current.pointer !== event.pointerId || !drag) return;
    start.current = null;
    move(drag.from, target);
    setDrag(null);
  };

  // While one row is dragged, the others make room for it.
  const shift = (index: number) => {
    if (!drag || index === drag.from) return 0;
    if (drag.from < target && index > drag.from && index <= target) return -ROW;
    if (drag.from > target && index < drag.from && index >= target) return ROW;
    return 0;
  };

  return <>
    <button type="button" aria-label={o("done")} onClick={finish} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby="budget-order-title" className="budget-sheet" data-budget-order>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id="budget-order-title" className="text-[22px] font-extrabold text-[var(--sh-ink)]">{o("title")}</h2>
        <button type="button" onClick={finish} className="min-h-10 rounded-full bg-[var(--sh-ink)] px-4 text-sm font-extrabold text-[var(--sh-on-ink)]" data-budget-order-done>{o("done")}</button>
      </div>
      <p className="-mt-1 text-[13.5px] text-[var(--sh-ink2)]">{o("hint")}</p>
      <ol className="relative flex flex-col gap-2.5 ps-4" style={{ minHeight: list.length * ROW - 10 }}>
        <span aria-hidden className="absolute -start-1 top-3 text-[10px] font-extrabold tracking-[.12em] text-[var(--bk-in)] [writing-mode:vertical-rl] rotate-180">{o("front").toUpperCase()}</span>
        {list.map((account, index) => {
          const lifted = drag?.id === account.id;
          const style: CSSProperties = lifted
            ? { transform: `translateY(${drag.dy}px) rotate(-1.2deg) scale(1.03)`, zIndex: 3, borderColor: "rgba(165,180,252,.6)", boxShadow: "0 24px 40px -14px #000", transition: "none" }
            : { transform: `translateY(${shift(index)}px)` };
          return <li key={account.id} className="bk-order-row" style={style} data-budget-order-row={account.id}>
            <span className={`bk-${account.style} h-[34px] w-[52px] shrink-0 rounded-[7px] shadow-[inset_0_0_0_1px_rgba(255,255,255,.18)]`} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-bold text-[var(--sh-ink)]">{account.name}</span>
              <span className="block truncate text-xs text-[var(--sh-mut)]">{t(`budget.kinds.${account.kind}`)} · <Amount hidden={hidden}>{formatMoney(balances[account.id] ?? 0, account.currency, language)}</Amount></span>
            </span>
            <span className="flex flex-col gap-0.5">
              <button type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={o("up", { name: account.name })} className="grid h-[22px] w-[34px] place-items-center rounded-lg bg-[var(--sh-soft)] text-[var(--sh-ink2)] disabled:opacity-30" data-budget-order-up={account.id}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 15l6-6 6 6" /></svg>
              </button>
              <button type="button" disabled={index === list.length - 1} onClick={() => move(index, index + 1)} aria-label={o("down", { name: account.name })} className="grid h-[22px] w-[34px] place-items-center rounded-lg bg-[var(--sh-soft)] text-[var(--sh-ink2)] disabled:opacity-30" data-budget-order-down={account.id}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </span>
            <span role="presentation" title={o("handle", { name: account.name })} onPointerDown={(event) => onDown(event, account.id, index)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { start.current = null; setDrag(null); }}
              className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center text-[var(--sh-mut)] active:cursor-grabbing" data-budget-order-handle={account.id}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><path d="M5 8h14M5 12h14M5 16h14" /></svg>
            </span>
          </li>;
        })}
      </ol>
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
    </section>
  </>;
}
