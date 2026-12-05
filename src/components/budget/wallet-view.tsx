"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { Amount, BankCard, useHiddenAmounts } from "@/components/budget/bank-card";
import { MovementRow, useDayLabel } from "@/components/budget/movement-list";
import { MovementSheet } from "@/components/budget/movement-sheet";
import { CardOrder } from "@/components/budget/card-order";
import { AlertCard, Ring, STATUS_COLOR, useBudgetRows } from "@/components/budget/plan-ui";
import { useToast } from "@/components/toast/toast-provider";
import { applyAutoIncomes } from "@/lib/actions/budget-plan";
import { saveAccountOrder } from "@/lib/actions/budget";
import { dueTemplates, monthTotals, type IncomeTemplate } from "@/lib/budget-plan";
import { fixedOfMonth } from "@/lib/budget-more";
import { PayFixedSheet } from "@/components/budget/fixed-view";
import type { PlanData } from "@/lib/budget-data";
import { useLocalToday } from "@/lib/offline/outbox";
import {
  applyOrder, balances as computeBalances, CURRENCIES, moveItem, formatMoney, monthFlows, monthOf, movementsOf, sortMovements, totalIn,
  type Account, type BudgetSettings, type Currency, type Movement, type MovementKind,
} from "@/lib/budget";

const CARD = 216;
const STEP = 40;
const TUCK = 16;

/** The Budget tools under the month: fixed expenses, loans, links with the other modules, the monthly recap. */
const TOOLS = [
  { key: "fixed", href: "/budget/fixes", color: "#facc15", path: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6" },
  { key: "loans", href: "/budget/prets", color: "#34d399", path: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
  { key: "links", href: "/budget/liens", color: "#f472b6", path: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" },
  { key: "recap", href: "/budget/bilan", color: "#a78bfa", path: "M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8-5-3.6-5 3.6 1.9-5.8L4 8.8h6.1z" },
] as const;

/** Digits that roll into place, like a counter. Anything that is not a digit stays as it is. */
export function Odometer({ text }: { text: string }) {
  let digit = 0;
  return <span className="bk-odo" aria-label={text} role="img">
    {[...text].map((char, index) => {
      if (!/\d/.test(char)) return <span key={index} aria-hidden className="whitespace-pre">{char}</span>;
      const i = digit++;
      return <span key={index} className="bk-odo-d" aria-hidden>
        <span className="bk-odo-c" style={{ ["--d" as string]: Number(char), ["--i" as string]: i } as CSSProperties}>
          {Array.from({ length: 20 }, (_, n) => <span key={n}>{n % 10}</span>)}
        </span>
      </span>;
    })}
  </span>;
}

export function EyeButton({ hidden, onToggle }: { hidden: boolean; onToggle: () => void }) {
  const { t } = useLanguage();
  return <button type="button" onClick={onToggle} aria-pressed={hidden} aria-label={t(hidden ? "budget.home.show" : "budget.home.hide")}
    className="grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-foreground-muted transition hover:text-foreground" data-budget-eye>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {hidden ? <><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-3 3.6M6.6 6.6C4.3 8.1 3 12 3 12s3.5 6 9 6a9 9 0 0 0 4.4-1.1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>
        : <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>}
    </svg>
  </button>;
}

const ACTIONS: { kind: MovementKind; color: string; path: string }[] = [
  { kind: "expense", color: "#fb7185", path: "M12 5v14M6 13l6 6 6-6" },
  { kind: "income", color: "#34d399", path: "M12 19V5M6 11l6-6 6 6" },
  { kind: "transfer", color: "#60a5fa", path: "M4 8h14l-3-3M20 16H6l3 3" },
];

/** The Budget home: the total, the pile of cards (one opens with an animation), quick actions and the latest movements. */
export function WalletView({ settings, accounts: serverAccounts, movements, plan = null, serverToday, initialAdd }: {
  settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan?: PlanData | null; serverToday: string; initialAdd: MovementKind | null;
}) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const [currency, setCurrency] = useState<Currency>(settings.currency);
  const [openId, setOpenId] = useState<string | null>(null);
  // The order chosen on this screen, shown at once while it is saved.
  const [order, setOrder] = useState<string[] | null>(null);
  const accounts = useMemo(() => applyOrder(serverAccounts, order), [serverAccounts, order]);
  const [reordering, setReordering] = useState(false);
  const [, startSaving] = useTransition();
  const [sheet, setSheet] = useState<{ kind: MovementKind; accountId?: string; templateId?: string } | null>(() => initialAdd && accounts.length ? { kind: initialAdd } : null);
  const dayLabel = useDayLabel(today);

  const balanceById = useMemo(() => computeBalances(accounts, movements), [accounts, movements]);
  const total = totalIn(accounts, balanceById, currency, settings.rates);
  const month = monthOf(today);
  const flows = monthFlows(movements, accounts, month, currency, settings.rates);
  const recent = useMemo(() => sortMovements(movements).slice(0, 6), [movements]);
  const open = accounts.find((account) => account.id === openId) ?? null;
  const toast = useToast();
  const { rows, alerts } = useBudgetRows(plan, movements, accounts, settings, month, today);
  const totals = monthTotals(rows);
  const expected = useMemo(() => plan ? dueTemplates(plan.templates, movements, today).filter((template) => template.mode === "remind") : [], [plan, movements, today]);
  // Fixed expenses to pay today (or already late this month), reminded ones only: automatic ones add themselves.
  const fixedDue = plan?.fixed?.length && today ? fixedOfMonth(plan.fixed, movements, accounts, month, today, settings.currency, settings.rates).items
    .filter((item) => (item.status === "due" || item.status === "late") && item.template.mode === "remind") : [];
  const [paying, setPaying] = useState<IncomeTemplate | null>(null);
  const [laterIds, setLaterIds] = useState<string[]>([]);

  // Automatic incomes and fixed expenses (salary on the 1st, rent…) are added once their day has come, when Budget opens.
  const autoAsked = useRef(false);
  useEffect(() => {
    if (!plan || autoAsked.current || !today || !dueTemplates([...plan.templates, ...(plan.fixed ?? [])], movements, today).some((template) => template.mode === "auto")) return;
    autoAsked.current = true;
    void applyAutoIncomes(today).then((result) => {
      if (result.added?.length) toast.success(t("budgetPlan.template.autoAdded", { names: result.added.join(", ") }));
      if (result.addedFixed?.length) toast.success(t("budgetMore.fixed.autoAdded", { names: result.addedFixed.join(", ") }));
    }).catch(() => {});
  }, [plan, movements, today, toast, t]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenId(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openId]);

  const saveOrder = useCallback((ids: string[], message?: string) => {
    const before = accounts.map((account) => account.id);
    if (ids.join() === before.join()) return;
    setOrder(ids);
    startSaving(async () => {
      const result = await saveAccountOrder(ids).catch(() => ({ error: "generic" as const }));
      if (result.error) { setOrder(before); toast.error(t("budget.order.error")); return; }
      toast.success(message ?? t("budget.order.saved"));
    });
  }, [accounts, toast, t]);

  // Press and hold a card (0.3 s): it lifts and follows the finger; the others make room. Let go
  // and it lands where it is, with a small vibration. Moving before the hold is a normal scroll.
  const pileRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: string; index: number; x: number; y: number; pointer: number; timer: number; active: boolean } | null>(null);
  const droppedAt = useRef(0);
  const [lift, setLift] = useState<{ id: string; from: number; dy: number } | null>(null);
  const liftTarget = lift ? Math.max(0, Math.min(accounts.length - 1, lift.from + Math.round(lift.dy / STEP))) : -1;
  const liftOrder = lift ? moveItem(accounts.map((account) => account.id), lift.from, liftTarget) : [];
  useEffect(() => {
    const pile = pileRef.current;
    if (!pile) return;
    // Once a card is held, the page must not scroll under the finger (iOS needs a non-passive listener).
    const onTouchMove = (event: TouchEvent) => { if (press.current?.active) event.preventDefault(); };
    pile.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => pile.removeEventListener("touchmove", onTouchMove);
  }, [accounts.length]);
  const endPress = () => { if (press.current) window.clearTimeout(press.current.timer); press.current = null; };
  const onSlotDown = (event: ReactPointerEvent, id: string, index: number) => {
    if (open || accounts.length < 2 || event.button !== 0) return;
    endPress();
    const timer = window.setTimeout(() => {
      if (!press.current) return;
      press.current.active = true;
      navigator.vibrate?.(12);
      setLift({ id, from: index, dy: 0 });
    }, 300);
    press.current = { id, index, x: event.clientX, y: event.clientY, pointer: event.pointerId, timer, active: false };
  };
  const onSlotMove = (event: ReactPointerEvent) => {
    const held = press.current;
    if (!held || held.pointer !== event.pointerId) return;
    if (!held.active) { if (Math.hypot(event.clientX - held.x, event.clientY - held.y) > 8) endPress(); return; }
    event.preventDefault();
    if (!(event.currentTarget as HTMLElement).hasPointerCapture?.(event.pointerId)) (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    setLift({ id: held.id, from: held.index, dy: event.clientY - held.y });
  };
  const onSlotUp = (event: ReactPointerEvent) => {
    const held = press.current;
    if (!held || held.pointer !== event.pointerId) return;
    endPress();
    if (!held.active || !lift) return;
    droppedAt.current = event.timeStamp;
    const to = liftTarget;
    setLift(null);
    if (to !== held.index) {
      navigator.vibrate?.(18);
      const moved = accounts[held.index];
      saveOrder(moveItem(accounts.map((account) => account.id), held.index, to), to === accounts.length - 1 ? t("budget.order.nowFront", { name: moved.name }) : undefined);
    }
  };
  const onSlotCancel = () => { endPress(); setLift(null); };

  const closeSheet = useCallback(() => {
    setSheet(null);
    if (initialAdd) router.replace("/budget", { scroll: false });
  }, [initialAdd, router]);

  // Closed: each card 40 px below the previous one, the last one in front. Open: the chosen card on
  // top, the others tucked underneath it, darker and smaller.
  const others = open ? accounts.filter((account) => account.id !== open.id) : [];
  const pileHeight = accounts.length === 0 ? 0 : open ? CARD + (others.length ? 12 + (others.length - 1) * TUCK : 0) : CARD + (accounts.length - 1) * STEP;
  const slotStyle = (account: Account, index: number): CSSProperties => {
    if (!open && lift) {
      if (account.id === lift.id) return { ["--i" as string]: index, transform: `translateY(${Math.max(-STEP, Math.min((accounts.length - 1) * STEP + STEP, index * STEP + lift.dy))}px)` } as CSSProperties;
      // Where this card sits once the held one is dropped at its target.
      const at = liftOrder.indexOf(account.id);
      return { ["--y" as string]: `${at * STEP}px`, ["--i" as string]: index, zIndex: at + 1 } as CSSProperties;
    }
    if (!open) return { ["--y" as string]: `${index * STEP}px`, ["--i" as string]: index, zIndex: index + 1 } as CSSProperties;
    if (account.id === open.id) return { ["--i" as string]: index, transform: "translateY(0)", zIndex: 30 } as CSSProperties;
    // Scaled from the bottom edge, so only a strip of each tucked card shows under the chosen one.
    const j = others.findIndex((item) => item.id === account.id);
    return { ["--i" as string]: index, transform: `translateY(${12 + j * TUCK}px) scale(${0.96 - j * 0.03})`, transformOrigin: "50% 100%", zIndex: others.length - j, transitionDelay: `${j * 40}ms` } as CSSProperties;
  };

  const openFlows = open ? monthFlows(movements, accounts, month, open.currency, settings.rates, open.id) : null;
  const openRecent = open ? movementsOf(movements, open.id).slice(0, 3) : [];
  const sectionTitle = "text-xs font-bold uppercase tracking-[.1em] text-foreground-muted";

  return <div className="budget-page mx-auto max-w-xl space-y-5" data-budget-wallet>
    <div className="flex items-center justify-between gap-3">
      {open
        ? <button type="button" onClick={() => setOpenId(null)} className="-ms-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[15px] font-semibold text-accent" data-budget-close-card>
            <span aria-hidden className="rtl:rotate-180">‹</span>{t("budget.wallet")}
          </button>
        : <h1 className="text-2xl font-semibold tracking-tight">{t("budget.title")}</h1>}
      {open && <h1 className="sr-only">{t("budget.title")}</h1>}
      <span className="flex items-center gap-2">
        {!open && accounts.length > 0 && <Link href="/budget/recherche" aria-label={t("budgetMore.tools.search")} className="grid h-11 w-11 place-items-center rounded-full border border-border bg-surface text-foreground-muted transition hover:text-foreground" data-budget-search-entry>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        </Link>}
        {!open && accounts.length > 1 && <button type="button" onClick={() => setReordering(true)} className="min-h-9 rounded-full border border-border bg-surface px-3 text-[12.5px] font-semibold text-foreground transition hover:bg-surface-muted" data-budget-reorder>{t("budget.order.reorder")}</button>}
        <EyeButton hidden={hidden} onToggle={toggleHidden} />
      </span>
    </div>

    <div className={`bk-fold ${open ? "is-folded" : ""}`} aria-hidden={!!open || undefined}>
      <div className="space-y-5">
        <section className="bk-in space-y-3" style={{ ["--i" as string]: 0 } as CSSProperties} aria-labelledby="budget-total-label">
          <div className="flex items-center justify-between gap-2">
            <p id="budget-total-label" className="text-sm text-foreground-muted">{t("budget.home.total")}</p>
            <div className="flex gap-1 rounded-full border border-border bg-surface p-0.5" role="group" aria-label={t("budget.home.currency")}>
              {CURRENCIES.map((code) => <button key={code} type="button" aria-pressed={currency === code} onClick={() => setCurrency(code)} tabIndex={open ? -1 : 0}
                className={`min-h-8 rounded-full px-2.5 text-xs font-bold transition ${currency === code ? "bg-foreground text-background" : "text-foreground-muted"}`} data-budget-currency={code}>{code}</button>)}
            </div>
          </div>
          <p className="text-[38px] font-bold leading-none tracking-tight" data-budget-total>
            <Amount hidden={hidden}><Odometer key={currency} text={formatMoney(total, currency, language)} /></Amount>
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-border bg-surface px-3.5 py-3">
              <p className="text-xs text-foreground-muted">{t("budget.home.monthIn")}</p>
              <Amount hidden={hidden} className="bk-in-text mt-0.5 block text-[17px] font-bold">{formatMoney(flows.income, currency, language, { sign: true })}</Amount>
            </div>
            <div className="rounded-2xl border border-border bg-surface px-3.5 py-3">
              <p className="text-xs text-foreground-muted">{t("budget.home.monthOut")}</p>
              <Amount hidden={hidden} className="bk-out-text mt-0.5 block text-[17px] font-bold">{formatMoney(-flows.expense, currency, language)}</Amount>
            </div>
          </div>
        </section>

        <nav aria-label={t("budget.title")} className="grid grid-cols-4 gap-2" data-budget-actions>
          {ACTIONS.map(({ kind, color, path }, index) => <button key={kind} type="button" tabIndex={open ? -1 : 0} disabled={!accounts.length || (kind === "transfer" && accounts.length < 2)}
            onClick={() => setSheet({ kind })} className="bk-press flex flex-col items-center gap-1.5 text-xs font-medium text-foreground disabled:opacity-40" data-budget-action={kind}>
            <span className="bk-pop-in grid h-[52px] w-[52px] place-items-center rounded-[18px]" style={{ ["--i" as string]: index, background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 32%, transparent)` } as CSSProperties}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
            </span>{t(`budget.quick.${kind}`)}
          </button>)}
          <Link href="/budget/nouveau-compte" tabIndex={open ? -1 : 0} className="bk-press flex flex-col items-center gap-1.5 text-xs font-medium text-foreground" data-budget-action="account">
            <span className="bk-pop-in grid h-[52px] w-[52px] place-items-center rounded-[18px] border border-border bg-surface" style={{ ["--i" as string]: 3 } as CSSProperties}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M12 9v6M9 12h6" /></svg>
            </span>{t("budget.home.addAccount")}
          </Link>
        </nav>

        {expected.map((template) => <div key={template.id} className="bk-in flex items-center gap-3 rounded-2xl border border-[#fbbf24]/35 bg-[#fbbf24]/10 p-3" data-budget-expected={template.id}>
          <span className="bk-shake grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fbbf24]/20 text-[#d97706]" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{t("budgetPlan.template.expectedBanner", { name: template.name })}</span>
            {template.amount !== null && <Amount hidden={hidden} className="block text-xs text-foreground-muted">{formatMoney(template.amount, accounts.find((account) => account.id === template.account_id)?.currency ?? settings.currency, language)}</Amount>}</span>
          <button type="button" tabIndex={open ? -1 : 0} onClick={() => setSheet({ kind: "income", templateId: template.id })} className="min-h-10 shrink-0 rounded-xl bg-foreground px-3.5 text-sm font-bold text-background" data-budget-expected-add>{t("budgetPlan.template.add")}</button>
        </div>)}

        {fixedDue.filter((item) => !laterIds.includes(item.template.id)).slice(0, 2).map((item) => <div key={item.template.id} className="bk-in bk-due-glow flex items-center gap-3 rounded-2xl border border-[#facc15]/35 bg-[#facc15]/10 p-3" data-budget-fixed-due={item.template.id}>
          <span className="bk-shake grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#facc15]/20 text-[#ca8a04]" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="M9 7h6M9 11h6" /></svg>
          </span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{item.template.name}</span>
            <span className="block truncate text-xs text-foreground-muted"><span className={`font-semibold ${item.status === "late" ? "bk-out-text" : "bk-warn-text"}`}>{t(`budgetMore.fixed.status.${item.status === "late" ? "late" : "due"}`)}</span>
              {item.template.amount !== null && <> · <Amount hidden={hidden}>{formatMoney(item.template.amount, accounts.find((account) => account.id === item.template.account_id)?.currency ?? settings.currency, language, { decimals: false })}</Amount></>}</span></span>
          <button type="button" tabIndex={open ? -1 : 0} onClick={() => setLaterIds((ids) => [...ids, item.template.id])} className="min-h-10 shrink-0 rounded-xl px-2 text-xs font-semibold text-foreground-muted" data-budget-fixed-later>{t("budgetMore.fixed.later")}</button>
          <button type="button" tabIndex={open ? -1 : 0} onClick={() => setPaying(item.template)} className="bk-press min-h-10 shrink-0 rounded-xl px-3.5 text-sm font-extrabold text-[#1a1405]" style={{ background: "linear-gradient(135deg, #fde047, #f59e0b)" }} data-budget-fixed-due-pay>{t("budgetMore.fixed.pay")}</button>
        </div>)}

        {accounts.length > 0 && <div className="flex gap-2.5">
        {plan && <Link href="/budget/mois" tabIndex={open ? -1 : 0} className="bk-in flex min-w-0 flex-1 items-center gap-3.5 rounded-[22px] border border-border bg-surface p-3.5 transition hover:bg-surface-muted" style={{ ["--i" as string]: 2 } as CSSProperties} data-budget-month-entry>
          {rows.length > 0
            ? <Ring share={totals.share} size={52} stroke={6} color={totals.share > 1 ? STATUS_COLOR.over : totals.share >= 0.8 ? STATUS_COLOR.near : "#818cf8"}><span className="text-[11px] font-black">{Math.round(totals.share * 100)}%</span></Ring>
            : <span className="grid h-[52px] w-[52px] place-items-center rounded-full border-2 border-dashed border-border text-lg text-foreground-muted" aria-hidden>+</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">{t("budgetPlan.month.entry")}</span>
            <span className="block truncate text-xs text-foreground-muted">{rows.length > 0 ? t("budgetPlan.month.entryText", { share: `${Math.round(totals.share * 100)} %` }) : t("budgetPlan.month.entryNone")}</span>
          </span>
          {rows.length > 0 && <Amount hidden={hidden} className="shrink-0 text-end text-sm font-bold">{formatMoney(totals.left, settings.currency, language, { decimals: false })}</Amount>}
          <span aria-hidden className="text-foreground-muted rtl:rotate-180">›</span>
        </Link>}
        <Link href="/budget/statistiques" tabIndex={open ? -1 : 0} aria-label={`${t("budget.stats.entry")} · ${t("budget.stats.entryHint")}`}
          className={`bk-in flex shrink-0 items-center rounded-[22px] border border-border bg-surface transition hover:bg-surface-muted ${plan ? "w-[86px] flex-col justify-center gap-1.5 p-2.5" : "flex-1 gap-3.5 p-3.5"}`} style={{ ["--i" as string]: 3 } as CSSProperties} data-budget-stats-entry>
          <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full" style={{ background: "conic-gradient(#a78bfa 0 34%, #f59e0b 34% 55%, #f87171 55% 70%, #38bdf8 70% 82%, #e879f9 82% 100%)" }} aria-hidden>
            <span className="grid h-[27px] w-[27px] place-items-center rounded-full bg-surface">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
            </span>
          </span>
          {plan ? <span className="text-[11.5px] font-bold" aria-hidden>{t("budget.stats.short")}</span>
            : <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{t("budget.stats.entry")}</span><span className="block truncate text-xs text-foreground-muted">{t("budget.stats.entryHint")}</span></span>}
        </Link>
        </div>}
        {alerts[0] && <Link href="/budget/mois" tabIndex={open ? -1 : 0} className="block" data-budget-wallet-alert><AlertCard alert={alerts[0]} currency={settings.currency} hidden={hidden} /></Link>}
        {accounts.length > 0 && <nav aria-label={t("budgetMore.tools.title")} className="grid grid-cols-4 gap-2" data-budget-tools>
          {TOOLS.map(({ key, href, color, path }, index) => <Link key={key} href={href} tabIndex={open ? -1 : 0} className="bk-in bk-press flex flex-col items-center gap-1.5 rounded-[20px] border border-border bg-surface px-1 py-3 text-[12px] font-semibold transition hover:bg-surface-muted" style={{ ["--i" as string]: index + 3 } as CSSProperties} data-budget-tool={key}>
            <span className="bk-pop-in grid h-10 w-10 place-items-center rounded-[14px]" style={{ ["--i" as string]: index + 4, background: `color-mix(in srgb, ${color} 15%, transparent)` } as CSSProperties} aria-hidden>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
            </span>{t(`budgetMore.tools.${key}`)}
          </Link>)}
        </nav>}
      </div>
    </div>

    {accounts.length === 0
      ? <section className="bk-in rounded-[26px] border border-dashed border-border bg-surface p-6 text-center" data-budget-empty>
          <div className="bk-indigo mx-auto mb-4 h-[86px] w-[136px] rounded-[14px] opacity-80 shadow-lg" aria-hidden />
          <h2 className="text-lg font-bold">{t("budget.home.emptyTitle")}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-foreground-muted">{t("budget.home.emptyText")}</p>
          <Link href="/budget/nouveau-compte" className="mt-4 inline-flex min-h-12 items-center justify-center rounded-2xl bg-accent px-5 text-sm font-bold text-on-accent">{t("budget.home.emptyCta")}</Link>
        </section>
      : <section aria-label={t("budget.home.cards")}>
          {!open && <p className="mb-2 flex justify-between text-xs text-foreground-muted"><span className={sectionTitle}>{t("budget.home.cards")}</span><span>{accounts.length > 1 ? t("budget.order.holdHint") : t("budget.home.tapHint")}</span></p>}
          <div ref={pileRef} className={`bk-pile ${open ? "is-open" : ""} ${lift ? "is-lifting" : ""}`} style={{ height: pileHeight }} data-budget-pile>
            {accounts.map((account, index) => {
              const selected = open?.id === account.id;
              const front = lift ? liftOrder[liftOrder.length - 1] === account.id : index === accounts.length - 1;
              return <button key={account.id} type="button" className={`bk-slot ${front ? "is-front" : ""} ${selected ? "is-selected" : ""} ${lift?.id === account.id ? "is-lifted" : ""}`} style={slotStyle(account, index)}
                aria-expanded={selected} aria-label={`${account.name} · ${t(`budget.kinds.${account.kind}`)}`}
                onPointerDown={(event) => onSlotDown(event, account.id, index)} onPointerMove={onSlotMove} onPointerUp={onSlotUp} onPointerCancel={onSlotCancel}
                onContextMenu={(event) => { if (press.current) event.preventDefault(); }}
                onClick={(event) => { if (event.timeStamp - droppedAt.current < 400) return; setOpenId(selected ? null : account.id); }} data-budget-slot={account.id}>
                <BankCard account={account} balance={balanceById[account.id] ?? 0} hidden={hidden} />
              </button>;
            })}
          </div>

          {open && openFlows && <div key={open.id} className="bk-panel mt-4 space-y-3" data-budget-panel={open.id}>
            <div className="grid grid-cols-[1fr_1fr_1.25fr] gap-2">
              <button type="button" onClick={() => setSheet({ kind: "expense", accountId: open.id })} className="bk-press min-h-12 rounded-2xl bg-foreground text-sm font-bold text-background" data-budget-panel-add>+ {t("budget.open.add")}</button>
              <button type="button" disabled={accounts.length < 2} onClick={() => setSheet({ kind: "transfer", accountId: open.id })} className="bk-press min-h-12 rounded-2xl border border-border bg-surface text-sm font-bold disabled:opacity-40" data-budget-panel-transfer>{t("budget.open.transfer")}</button>
              {accounts[accounts.length - 1]?.id === open.id
                ? <Link href={`/budget/compte/${open.id}`} className="bk-press grid min-h-12 place-items-center rounded-2xl border border-border bg-surface text-sm font-bold" data-budget-panel-details>{t("budget.open.details")}</Link>
                : <button type="button" onClick={() => saveOrder(moveItem(accounts.map((account) => account.id), accounts.findIndex((account) => account.id === open.id), accounts.length - 1), t("budget.order.nowFront", { name: open.name }))}
                    className="bk-press flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border border-[#a5b4fc]/45 bg-[#818cf8]/15 text-sm font-bold bk-indigo-text" data-budget-panel-front>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>{t("budget.order.toFront")}
                  </button>}
            </div>
            {accounts[accounts.length - 1]?.id !== open.id && <Link href={`/budget/compte/${open.id}`} className="-mt-1 flex min-h-10 items-center justify-center text-sm font-semibold text-accent" data-budget-panel-details>{t("budget.open.details")} ›</Link>}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-border bg-surface px-3.5 py-3"><p className="text-xs text-foreground-muted">{t("budget.home.monthIn")}</p>
                <Amount hidden={hidden} className="bk-in-text block text-base font-bold">{formatMoney(openFlows.income, open.currency, language, { sign: true })}</Amount></div>
              <div className="rounded-2xl border border-border bg-surface px-3.5 py-3"><p className="text-xs text-foreground-muted">{t("budget.home.monthOut")}</p>
                <Amount hidden={hidden} className="bk-out-text block text-base font-bold">{formatMoney(-openFlows.expense, open.currency, language)}</Amount></div>
            </div>
            <div className="rounded-[22px] border border-border bg-surface px-3 py-2">
              <p className={`${sectionTitle} px-1 pb-1 pt-2`}>{t("budget.open.last")}</p>
              {openRecent.length
                ? <ul>{openRecent.map((movement, index) => <MovementRow key={movement.id} movement={movement} accounts={accounts} accountId={open.id} hidden={hidden} index={index}
                    subtitle={`${dayLabel(movement.occurred_on)}${movement.kind !== "transfer" && movement.note ? ` · ${t(`budget.categories.${movement.category ?? "other"}`)}` : ""}`} />)}</ul>
                : <p className="px-1 pb-3 text-sm text-foreground-muted">{t("budget.open.none")}</p>}
            </div>
          </div>}
        </section>}

    {!open && accounts.length > 0 && <section className="rounded-[22px] border border-border bg-surface px-3 py-2" aria-labelledby="budget-recent">
      <h2 id="budget-recent" className={`${sectionTitle} px-1 pb-1 pt-2`}>{t("budget.home.recent")}</h2>
      {recent.length
        ? <ul>{recent.map((movement, index) => <MovementRow key={movement.id} movement={movement} accounts={accounts} hidden={hidden} index={index}
            subtitle={[dayLabel(movement.occurred_on), accounts.find((account) => account.id === movement.account_id)?.name].filter(Boolean).join(" · ")} />)}</ul>
        : <p className="px-1 pb-3 text-sm text-foreground-muted">{t("budget.home.noRecent")}</p>}
    </section>}

    <p className="flex items-start gap-2 px-1 text-xs text-foreground-muted">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-px shrink-0"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
      {t("budget.privacy")}
    </p>

    {reordering && <CardOrder accounts={accounts} balances={balanceById} hidden={hidden} onDone={(ids) => { setReordering(false); saveOrder(ids); }} />}
    {paying && <PayFixedSheet template={paying} accounts={accounts} today={today} onClose={() => setPaying(null)} />}
    {sheet && <MovementSheet initialKind={sheet.kind} initialAccountId={sheet.accountId} initialTemplateId={sheet.templateId} accounts={accounts} balances={balanceById} rates={settings.rates}
      budget={{ plan, movements, settings }} onClose={closeSheet} />}
  </div>;
}
