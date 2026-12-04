"use client";

import { useEffect, useMemo, useState, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { BankCard } from "@/components/budget/bank-card";
import { addMovement } from "@/lib/actions/budget";
import { localToday, useOnline } from "@/lib/offline/outbox";
import {
  categoriesFor, formatMoney, parseAmount, rateBetween, SYMBOL,
  type Account, type MovementKind, type Rates,
} from "@/lib/budget";

const TINT: Record<MovementKind, string> = { expense: "#fb7185", income: "#34d399", transfer: "#818cf8" };
const GRADIENT: Record<MovementKind, string> = {
  expense: "linear-gradient(135deg, #fb7185, #e11d48)", income: "linear-gradient(135deg, #4ade80, #059669)", transfer: "linear-gradient(135deg, #818cf8, #4338ca)",
};
const round2 = (value: number) => Math.round(value * 100) / 100;
const shiftDay = (iso: string, days: number) => {
  const date = new Date(`${iso}T12:00:00`); date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export type TransferShow = { from: Account; to: Account; amount: number; toAmount: number; fee: number; fromBefore: number; toBefore: number };

/** A short shower of coins from the middle of the screen, when money is saved. */
export function CoinBurst({ symbol, onDone }: { symbol: string; onDone: () => void }) {
  useEffect(() => { const timer = window.setTimeout(onDone, 1500); return () => window.clearTimeout(timer); }, [onDone]);
  const coins = [[-120, -260, 200], [90, -300, -160], [-40, -340, 260], [150, -200, 120], [-160, -150, -220], [40, -230, 300], [110, -360, 180], [-90, -380, -260]];
  return createPortal(<div className="bk-burst" aria-hidden>
    {coins.map(([dx, dy, r], i) => <span key={i} className="bk-coin" style={{ ["--i" as string]: i, ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ["--r" as string]: `${r}deg` } as CSSProperties}>{symbol}</span>)}
  </div>, document.body);
}

/** The full-screen transfer: coins fly from one card to the other, both balances change, then a check. */
export function TransferAnimation({ show, onClose }: { show: TransferShow; onClose: () => void }) {
  const { t, language } = useLanguage();
  const [done, setDone] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setDone(true), reduce ? 50 : 2300);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.clearTimeout(timer); document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  const fromAfter = round2(show.fromBefore - show.amount - show.fee);
  const toAfter = round2(show.toBefore + show.toAmount);
  const money = (value: number, account: Account) => formatMoney(value, account.currency, language);
  const symbol = SYMBOL[show.from.currency] === "MAD" ? "DH" : SYMBOL[show.from.currency];
  const swap = (before: string, after: string, at: string, tone: string) => <span className="relative inline-grid text-end">
    <span className="bk-swap-old col-start-1 row-start-1" style={{ ["--at" as string]: at } as CSSProperties}>{before}</span>
    <span className="bk-swap-new col-start-1 row-start-1" style={{ ["--at" as string]: at, color: tone } as CSSProperties}>{after}</span>
  </span>;

  return createPortal(<div className="bk-send" role="dialog" aria-modal="true" aria-labelledby="bk-send-title" data-budget-transfer-show>
    <div className="bk-send-inner">
      <h2 id="bk-send-title" className="flex min-h-11 items-center justify-center text-[17px] font-bold">{done ? t("budget.send.done") : t("budget.send.title")}</h2>
      <div className="relative mt-6">
        <BankCard account={show.from} balance={fromAfter} hidden={false} className="bk-send-src" tag={t("budget.move.from").toUpperCase()}>
          <span className="budget-amount shrink-0 text-[20px] font-semibold">{swap(money(show.fromBefore, show.from), money(fromAfter, show.from), ".75s", "#fda4af")}</span>
        </BankCard>
        <div className="relative h-[170px]" aria-hidden>
          <svg width="60" height="170" viewBox="0 0 60 170" className="absolute left-1/2 top-0 -ml-[30px]"><path d="M30 0 C 70 55, -10 115, 30 170" fill="none" stroke="rgba(232,199,122,.55)" strokeWidth="2" strokeDasharray="4 7" /></svg>
          {[40, -38, 22, -20, 46, -44].map((dx, i) => <span key={i} className="bk-coin bk-send-coin" style={{ ["--i" as string]: i, ["--dx" as string]: `${dx}px`, ["--h" as string]: "170px" } as CSSProperties}>{symbol}</span>)}
          <span dir="ltr" className="absolute left-1/2 top-1/2 z-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border border-white/10 bg-[#0a0a12]/85 px-3.5 py-2 text-[13px] font-semibold text-[#c7d2fe]">
            {money(show.amount, show.from)} → {money(show.toAmount, show.to)}
          </span>
        </div>
        <BankCard account={show.to} balance={toAfter} hidden={false} className="bk-send-dst" tag={t("budget.move.to").toUpperCase()}>
          <span className="budget-amount shrink-0 text-[20px] font-semibold">{swap(money(show.toBefore, show.to), money(toAfter, show.to), "1.6s", "#fde68a")}</span>
        </BankCard>
      </div>
      {!done
        ? <div className="mt-8" role="status">
            <p className="mb-2.5 text-center text-[13.5px] text-[#9a9ab8]">{t("budget.send.progress", { amount: money(show.amount, show.from), name: show.to.name })}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="bk-bar h-full" style={{ background: "linear-gradient(90deg, #e8c77a, #818cf8)" }} /></div>
          </div>
        : <div className="bk-done mt-6 flex flex-col items-center gap-2.5" role="status" data-budget-transfer-done>
            <svg className="bk-ring" width="60" height="60" viewBox="0 0 60 60" aria-hidden><circle cx="30" cy="30" r="28" fill="#34d399" /><path className="bk-check" d="M18 31l8 8 16-17" fill="none" stroke="#052e1c" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <p className="text-lg font-bold">{t("budget.send.done")}</p>
            <p className="text-[13px] text-[#9a9ab8]">{t("budget.send.doneHint")}</p>
            <button type="button" onClick={onClose} autoFocus className="mt-1.5 min-h-[54px] w-full rounded-[18px] bg-[#ededf2] text-base font-bold text-[#0a0a12]" data-budget-transfer-finish>{t("budget.send.finish")}</button>
          </div>}
    </div>
  </div>, document.body);
}

/**
 * Adds an expense, an income or a transfer. Amounts are typed in the chosen account's currency;
 * a transfer between currencies uses an editable rate.
 */
export function MovementSheet({ initialKind, accounts, balances, rates, initialAccountId, onClose }: {
  initialKind: MovementKind; accounts: Account[]; balances: Record<string, number>; rates: Rates; initialAccountId?: string; onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const m = (key: string, vars?: Record<string, string | number>) => t(`budget.move.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const [kind, setKind] = useState<MovementKind>(accounts.length < 2 && initialKind === "transfer" ? "expense" : initialKind);
  // The account chosen on screen, else the first current account (where most spending happens).
  const firstId = initialAccountId && accounts.some((account) => account.id === initialAccountId) ? initialAccountId
    : (accounts.find((account) => account.kind === "current") ?? accounts[0])?.id ?? "";
  const [accountId, setAccountId] = useState(firstId);
  const [toAccountId, setToAccountId] = useState(() => accounts.find((account) => account.id !== firstId)?.id ?? "");
  const [amountText, setAmountText] = useState("");
  const [rateText, setRateText] = useState<string | null>(null);
  const [feeText, setFeeText] = useState("");
  const [category, setCategory] = useState<string>(initialKind === "income" ? "salary" : "groceries");
  const [note, setNote] = useState("");
  const [today] = useState(localToday);
  const [date, setDate] = useState(today);
  const [pending, startTransition] = useTransition();
  const [burst, setBurst] = useState<string | null>(null);
  const [show, setShow] = useState<TransferShow | null>(null);

  useEffect(() => {
    if (show) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose, show]);

  const account = accounts.find((item) => item.id === accountId);
  const target = accounts.find((item) => item.id === toAccountId && item.id !== accountId) ?? accounts.find((item) => item.id !== accountId);
  const amount = parseAmount(amountText);
  const crossCurrency = kind === "transfer" && account && target && account.currency !== target.currency;
  const defaultRate = account && target ? rateBetween(account.currency, target.currency, rates) : 1;
  const rate = crossCurrency ? (rateText === null ? defaultRate : Number(rateText.replace(",", "."))) : 1;
  const toAmount = amount !== null && Number.isFinite(rate) && rate > 0 ? round2(amount * rate) : null;
  const fee = feeText.trim() === "" ? 0 : parseAmount(feeText);
  const after = account && amount !== null ? round2((balances[account.id] ?? 0) + (kind === "income" ? amount : -(amount + (kind === "transfer" ? fee ?? 0 : 0)))) : null;
  const categories = useMemo(() => categoriesFor(kind), [kind]);
  const canSave = online && !!account && amount !== null && (kind !== "transfer" || (!!target && toAmount !== null && fee !== null));

  const chooseKind = (next: MovementKind) => {
    setKind(next);
    if (next !== "transfer") setCategory(next === "income" ? "salary" : "groceries");
  };

  const save = () => startTransition(async () => {
    if (!account || amount === null) return;
    const input = {
      kind, accountId: account.id, toAccountId: kind === "transfer" ? target?.id : undefined,
      amount: amountText, toAmount: kind === "transfer" ? toAmount : undefined, fee: kind === "transfer" ? feeText : undefined,
      category: kind === "transfer" ? undefined : category, note, date,
    };
    try {
      const result = await addMovement(input);
      if (result.error) { toast.error(result.error === "schema" ? t("budget.schema") : m(result.error === "validation" ? "invalid" : "error")); return; }
      if (kind === "transfer" && target && toAmount !== null) {
        setShow({ from: account, to: target, amount, toAmount, fee: fee ?? 0, fromBefore: balances[account.id] ?? 0, toBefore: balances[target.id] ?? 0 });
        return;
      }
      toast.success(m(kind === "income" ? "savedIncome" : "savedExpense"));
      // The sheet gives way to the coins, then closes.
      setBurst(SYMBOL[account.currency] === "MAD" ? "DH" : SYMBOL[account.currency]);
    } catch {
      toast.error(m("error"));
    }
  });

  if (show) return <TransferAnimation show={show} onClose={onClose} />;
  if (burst) return <CoinBurst symbol={burst} onDone={onClose} />;

  const accountPicker = (value: string, onPick: (id: string) => void, exclude?: string, label = m("account")) => <fieldset>
    <legend className="mb-2 text-xs font-bold tracking-[.04em] text-[#a1a1b5]">{label}</legend>
    <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {accounts.filter((item) => item.id !== exclude).map((item) => <button key={item.id} type="button" aria-pressed={item.id === value} onClick={() => onPick(item.id)} className="budget-chip flex shrink-0 items-center gap-2" style={{ ["--chip" as string]: TINT[kind] } as CSSProperties}>
        <span className={`bk-${item.style} h-3.5 w-5 rounded-[4px]`} aria-hidden />{item.name}<span className="text-[11px] text-[#8a8aa0]">{SYMBOL[item.currency]}</span>
      </button>)}
    </div>
  </fieldset>;

  return <>
    <button type="button" aria-label={m("close")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby="budget-sheet-title" className="budget-sheet" data-budget-sheet={kind}>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[#3a3a52]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id="budget-sheet-title" className="text-[22px] font-extrabold text-white">{m(kind === "expense" ? "titleExpense" : kind === "income" ? "titleIncome" : "titleTransfer")}</h2>
        <button type="button" onClick={onClose} aria-label={m("close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#23232e] text-[#a1a1b5]">✕</button>
      </div>

      <div role="tablist" aria-label={t("budget.title")} className="grid grid-cols-3 gap-1 rounded-2xl bg-[#181822] p-1">
        {(["expense", "income", "transfer"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={kind === item} disabled={item === "transfer" && accounts.length < 2}
          onClick={() => chooseKind(item)} className="min-h-10 rounded-xl text-[13.5px] font-bold transition disabled:opacity-40"
          style={kind === item ? { background: GRADIENT[item], color: "#fff", boxShadow: "inset 0 1px 0 rgba(255,255,255,.3)" } : { color: "#a1a1b5" }} data-budget-kind={item}>{m(item)}</button>)}
      </div>

      {accounts.length === 0 ? <p className="rounded-2xl bg-[#181822] p-4 text-sm text-[#c6c6d4]">{m("noAccount")}</p> : <>
        <label className="flex flex-col items-center gap-1 rounded-[22px] border p-4" style={{ borderColor: `color-mix(in srgb, ${TINT[kind]} 35%, transparent)`, background: `color-mix(in srgb, ${TINT[kind]} 9%, transparent)` }}>
          <span className="text-xs font-bold tracking-[.04em] text-[#c6c6d4]">{m("amount")} · {account ? SYMBOL[account.currency] : ""}</span>
          <input inputMode="decimal" autoComplete="off" placeholder="0,00" value={amountText} onChange={(event) => setAmountText(event.target.value)} className="budget-big-input" aria-invalid={amountText !== "" && amount === null} data-budget-amount autoFocus />
          {after !== null && account && <span className="text-xs text-[#a1a1b5]">{m("balanceAfter", { value: formatMoney(after, account.currency, language) })}</span>}
        </label>

        {accountPicker(accountId, (id) => { setAccountId(id); if (id === toAccountId) setToAccountId(accounts.find((item) => item.id !== id)?.id ?? ""); setRateText(null); }, undefined, kind === "transfer" ? m("from") : m("account"))}

        {kind === "transfer" && accounts.length > 1 && <>
          {accountPicker(target?.id ?? "", (id) => { setToAccountId(id); setRateText(null); }, accountId, m("to"))}
          {crossCurrency && account && target && <div className="grid grid-cols-2 gap-2.5">
            <label className="budget-field"><span>{t("budget.modules.rates")}</span>
              <input inputMode="decimal" value={rateText ?? String(defaultRate)} onChange={(event) => setRateText(event.target.value)} className="budget-input" aria-describedby="budget-rate-hint" data-budget-rate />
              <span id="budget-rate-hint" className="text-[11px] font-medium tracking-normal text-[#8a8aa0]">{m("rate", { from: SYMBOL[account.currency], rate: Number.isFinite(rate) ? rate : "—", to: SYMBOL[target.currency] })}</span></label>
            <div className="budget-field"><span>{m("received")}</span>
              <p className="flex min-h-12 items-center rounded-[14px] bg-[#181822] px-3.5 text-base font-bold" data-budget-received>{toAmount === null ? "—" : formatMoney(toAmount, target.currency, language)}</p></div>
          </div>}
          <label className="budget-field"><span>{m("fee")}</span>
            <input inputMode="decimal" placeholder="0" value={feeText} onChange={(event) => setFeeText(event.target.value)} className="budget-input" aria-invalid={fee === null} /></label>
        </>}

        {kind !== "transfer" && <fieldset>
          <legend className="mb-2 text-xs font-bold tracking-[.04em] text-[#a1a1b5]">{m("category")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className="budget-chip" style={{ ["--chip" as string]: TINT[kind] } as CSSProperties} data-budget-category={item}>{t(`budget.categories.${item}`)}</button>)}
          </div>
        </fieldset>}

        <div className="grid grid-cols-[1fr_1fr_1.3fr] gap-2">
          <button type="button" aria-pressed={date === today} onClick={() => setDate(today)} className="budget-chip">{t("budget.day.today")}</button>
          <button type="button" aria-pressed={date === shiftDay(today, -1)} onClick={() => setDate(shiftDay(today, -1))} className="budget-chip">{t("budget.day.yesterday")}</button>
          <label className="sr-only" htmlFor="budget-date">{m("date")}</label>
          <input id="budget-date" type="date" max={today} value={date} onChange={(event) => event.target.value && setDate(event.target.value)} className="budget-input min-h-[38px] text-sm" />
        </div>

        <label className="budget-field"><span>{m("note")}</span>
          <input maxLength={120} placeholder={m("notePlaceholder")} value={note} onChange={(event) => setNote(event.target.value)} className="budget-input" /></label>
      </>}

      {!online && <p className="text-center text-xs text-[#fbbf24]">{t("budget.offline")}</p>}
      <button type="button" onClick={save} disabled={pending || !canSave} className="min-h-14 rounded-[18px] text-base font-extrabold text-white transition active:scale-[.98] disabled:opacity-50" style={{ background: GRADIENT[kind], boxShadow: `0 18px 30px -18px ${TINT[kind]}` }} data-budget-save>
        {pending ? m("saving") : m("save")}
      </button>
    </section>
  </>;
}
