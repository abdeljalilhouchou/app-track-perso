"use client";

import { useEffect, useMemo, useState, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { BankCard } from "@/components/budget/bank-card";
import { CATEGORY_COLORS, CategoryGlyph } from "@/components/budget/category-ui";
import { addMovement, updateMovement } from "@/lib/actions/budget";
import { moveLimit, saveTemplate } from "@/lib/actions/budget-plan";
import { checkExpense, dueTemplates, monthBudgets, type ExpenseCheck } from "@/lib/budget-plan";
import type { PlanData } from "@/lib/budget-data";
import { localToday, useOnline } from "@/lib/offline/outbox";
import { useRemoveMovement } from "@/components/budget/movement-list";
import {
  categoriesFor, convert, effectOn, formatMoney, parseAmount, rateBetween, SYMBOL,
  type Account, type BudgetSettings, type Movement, type MovementKind, type Rates,
} from "@/lib/budget";
import { Icon } from "@/components/ui/icon";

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
            {money(show.amount, show.from)} <Icon name="arrow-right" inline /> {money(show.toAmount, show.to)}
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

const asText = (value: number) => String(value).replace(".", ",");

/**
 * Adds an expense, an income or a transfer — or, with `editing`, changes one already saved (its kind
 * stays). Amounts are typed in the chosen account's currency; a transfer between currencies uses an
 * editable rate.
 */
export function MovementSheet({ initialKind, accounts, balances: shownBalances, rates, initialAccountId, initialToAccountId, initialTemplateId, budget, editing, onClose }: {
  initialKind: MovementKind; accounts: Account[]; balances: Record<string, number>; rates: Rates; initialAccountId?: string; initialToAccountId?: string;
  initialTemplateId?: string;
  /** The movement being changed: the form opens filled in with it. */
  editing?: Movement;
  /** Step 2: budgets to check an expense against, and income templates. */
  budget?: { plan: PlanData | null; movements: Movement[]; settings: BudgetSettings };
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const m = (key: string, vars?: Record<string, string | number>) => t(`budget.move.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const removeMovement = useRemoveMovement();
  // While editing, balances are taken without the movement being changed.
  const balances = useMemo(() => editing
    ? Object.fromEntries(accounts.map((item) => [item.id, round2((shownBalances[item.id] ?? 0) - effectOn(editing, item.id))]))
    : shownBalances, [editing, accounts, shownBalances]);
  // Opened from an "expected" template (salary…): everything filled in from it.
  const preset = editing ? undefined : initialTemplateId ? budget?.plan?.templates.find((item) => item.id === initialTemplateId && accounts.some((acc) => acc.id === item.account_id)) : undefined;
  const [kind, setKind] = useState<MovementKind>(editing ? editing.kind : preset ? "income" : accounts.length < 2 && initialKind === "transfer" ? "expense" : initialKind);
  // The account chosen on screen, else the first current account (where most spending happens).
  const firstId = editing && accounts.some((account) => account.id === editing.account_id) ? editing.account_id : initialAccountId && accounts.some((account) => account.id === initialAccountId) ? initialAccountId
    : (accounts.find((account) => account.kind === "current") ?? accounts[0])?.id ?? "";
  const [accountId, setAccountId] = useState(preset?.account_id ?? firstId);
  const [toAccountId, setToAccountId] = useState(() => editing?.to_account_id ? editing.to_account_id : initialToAccountId && initialToAccountId !== firstId ? initialToAccountId : accounts.find((account) => account.id !== firstId)?.id ?? "");
  const [amountText, setAmountText] = useState(editing ? asText(editing.amount) : preset?.amount ? asText(preset.amount) : "");
  // A transfer between currencies keeps the rate it was made at.
  const [rateText, setRateText] = useState<string | null>(() => editing?.kind === "transfer" && editing.to_amount !== null && editing.amount > 0 && editing.to_amount !== editing.amount
    ? asText(Math.round((editing.to_amount / editing.amount) * 1e6) / 1e6) : null);
  const [feeText, setFeeText] = useState(editing?.fee ? asText(editing.fee) : "");
  const [category, setCategory] = useState<string>(editing?.category ?? preset?.category ?? ((editing?.kind ?? initialKind) === "income" ? "salary" : "groceries"));
  const [note, setNote] = useState(editing ? editing.note ?? "" : preset?.name ?? "");
  const [today] = useState(localToday);
  const [date, setDate] = useState(editing?.occurred_on ?? today);
  const [pending, startTransition] = useTransition();
  const [burst, setBurst] = useState<string | null>(null);
  const [show, setShow] = useState<TransferShow | null>(null);
  const plan = budget?.plan ?? null;
  const templates = useMemo(() => plan?.templates.filter((template) => accounts.some((item) => item.id === template.account_id)) ?? [], [plan, accounts]);
  const due = useMemo(() => new Set(dueTemplates(templates, budget?.movements ?? [], today).map((template) => template.id)), [templates, budget, today]);
  const [templateId, setTemplateId] = useState<string | null>(preset?.id ?? null);
  const [keepAsTemplate, setKeepAsTemplate] = useState(false);
  const [ask, setAsk] = useState<ExpenseCheck | null>(null);
  const template = templates.find((item) => item.id === templateId) ?? null;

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

  const pickTemplate = (id: string) => {
    const chosen = templates.find((item) => item.id === id);
    if (!chosen) return;
    setTemplateId(chosen.id);
    setAmountText(chosen.amount === null ? "" : String(chosen.amount).replace(".", ","));
    setAccountId(chosen.account_id);
    setCategory(chosen.category);
    setNote(chosen.name);
  };
  const chooseKind = (next: MovementKind) => {
    setKind(next);
    setTemplateId(null);
    if (next !== "transfer") setCategory(next === "income" ? "salary" : "groceries");
  };

  // Where the expense lands among the month's budgets (only for this month's expenses).
  const budgetCheck = (): ExpenseCheck | null => {
    if (kind !== "expense" || !plan || !budget || !account || amount === null || date.slice(0, 7) !== today.slice(0, 7)) return null;
    const others = editing ? budget.movements.filter((item) => item.id !== editing.id) : budget.movements;
    const rows = monthBudgets(plan.limits, plan.moves, others, accounts, today.slice(0, 7), today, budget.settings.currency, budget.settings.rates);
    return checkExpense(rows, category, convert(amount, account.currency, budget.settings.currency, budget.settings.rates));
  };

  const save = (confirmed = false) => startTransition(async () => {
    if (!account || amount === null) return;
    const check = budgetCheck();
    const overLook = { icon: "wallet", color: "var(--danger)" } as const;
    if (check && check.over > 0 && check.row.limit.on_exceed === "ask" && !confirmed) { setAsk(check); return; }
    const input = {
      kind, accountId: account.id, toAccountId: kind === "transfer" ? target?.id : undefined,
      amount: amountText, toAmount: kind === "transfer" ? toAmount : undefined, fee: kind === "transfer" ? feeText : undefined,
      category: kind === "transfer" ? undefined : category, note, date,
      templateId: kind === "income" && template && template.mode !== "keep" ? template.id : undefined,
    };
    try {
      const result = editing ? await updateMovement(editing.id, input) : await addMovement(input);
      if (result.error) { toast.error(result.error === "schema" ? t("budget.schema") : m(result.error === "validation" ? "invalid" : "error")); return; }
      if (editing) {
        toast.success(m("updated"));
        if (check && budget && check.after > check.row.amount && check.row.limit.alert_at.includes(100)) toast.warning(t("budgetPlan.alert.toastOver", { name: t(`budget.categories.${check.row.category}`), over: formatMoney(check.after - check.row.amount, budget.settings.currency, language, { decimals: false }) }), overLook);
        onClose();
        return;
      }
      if (kind === "transfer" && target && toAmount !== null) {
        setShow({ from: account, to: target, amount, toAmount, fee: fee ?? 0, fromBefore: balances[account.id] ?? 0, toBefore: balances[target.id] ?? 0 });
        return;
      }
      let saved = m(kind === "income" ? "savedIncome" : "savedExpense");
      if (kind === "income" && keepAsTemplate && !template && plan) {
        const kept = await saveTemplate({ name: note.trim() || t(`budget.categories.${category}`), category, amount: amountText, accountId: account.id, mode: "keep" });
        if (!kept.error) saved = t("budgetPlan.template.savedFromSheet");
      }
      toast.success(saved);
      // A budget crossed one of its alert levels: say so, with what is left.
      if (check && budget) {
        const name = t(`budget.categories.${check.row.category}`);
        const money = (value: number) => formatMoney(value, budget.settings.currency, language, { decimals: false });
        if (check.after > check.row.amount && check.row.limit.alert_at.includes(100)) toast.warning(t("budgetPlan.alert.toastOver", { name, over: money(check.after - check.row.amount) }), overLook);
        else if (check.level) toast.warning(t("budgetPlan.alert.toastLevel", { name, level: check.level, left: money(Math.max(0, check.row.amount - check.after)) }), { icon: "wallet", ring: [Math.max(0, check.after - amount) / check.row.amount, check.after / check.row.amount] });
      }
      // The sheet gives way to the coins, then closes.
      setBurst(SYMBOL[account.currency] === "MAD" ? "DH" : SYMBOL[account.currency]);
    } catch {
      toast.error(m("error"));
    }
  });

  /** "Take 60 MAD from Transport", then save the expense. */
  const takeFrom = (from: string, over: number) => startTransition(async () => {
    const result = await moveLimit({ month: today.slice(0, 7), from, to: category, amount: over });
    if (result.error) { toast.error(t("budgetPlan.error")); return; }
    setAsk(null);
    save(true);
  });

  if (show) return <TransferAnimation show={show} onClose={onClose} />;
  if (burst) return <CoinBurst symbol={burst} onDone={onClose} />;

  if (ask && budget) {
    const name = t(`budget.categories.${ask.row.category}`);
    const money = (value: number) => formatMoney(value, budget.settings.currency, language, { decimals: false });
    const donor = ask.donors[0];
    return <>
      <button type="button" aria-label={m("close")} onClick={() => setAsk(null)} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
      <section role="alertdialog" aria-modal="true" aria-labelledby="budget-ask-title" aria-describedby="budget-ask-text" className="budget-sheet" data-budget-ask>
        <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
        <div className="flex items-center gap-3">
          <span className="bk-shake grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fb7185]/20 text-[var(--bk-out)]" aria-hidden>
            <Icon name="warning" size={24} />
          </span>
          <div><h2 id="budget-ask-title" className="text-xl font-extrabold text-[var(--sh-ink)]">{t("budgetPlan.ask.title", { name })}</h2><p className="text-sm text-[var(--sh-mut)]">{t(`budget.categories.${category}`)} · {account ? formatMoney(amount ?? 0, account.currency, language) : ""}</p></div>
        </div>
        <div className="rounded-2xl bg-[var(--sh-field)] p-4">
          <p className="flex items-baseline justify-between text-sm text-[var(--sh-mut)]"><span>{t("budgetPlan.ask.after")}</span><span className="budget-amount"><b className="text-[var(--bk-out)]">{money(ask.after)}</b> / {money(ask.row.amount)}</span></p>
          <span className="mt-2.5 block h-2.5 overflow-hidden rounded-full bg-[var(--sh-soft)]" aria-hidden><span className="block h-full rounded-full" style={{ width: "100%", background: "repeating-linear-gradient(135deg, #fb7185 0 6px, #be123c 6px 12px)" }} /></span>
        </div>
        <p id="budget-ask-text" className="text-sm leading-relaxed text-[var(--sh-ink2)]">{t("budgetPlan.ask.text", { over: money(ask.over), days: ask.row.daysLeft })}</p>
        {donor && <button type="button" disabled={pending} onClick={() => takeFrom(donor.category, ask.over)} className="flex min-h-14 items-center justify-between gap-3 rounded-[18px] border border-[#34d399]/40 bg-[#34d399]/10 px-4 text-start disabled:opacity-50" data-budget-take={donor.category}>
          <span><span className="block text-[15px] font-bold text-[var(--sh-ink)]">{t("budgetPlan.ask.take", { over: money(ask.over), name: t(`budget.categories.${donor.category}`) })}</span><span className="block text-xs text-[var(--sh-mut)]">{t("budgetPlan.ask.takeHint", { left: money(donor.room), name: t(`budget.categories.${donor.category}`) })}</span></span>
          <Icon name="caret-right" inline className="text-[var(--bk-in)] rtl:rotate-180" />
        </button>}
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => setAsk(null)} className="min-h-12 rounded-2xl border border-[var(--sh-line)] text-sm font-bold text-[var(--sh-ink)]" data-budget-ask-edit>{t("budgetPlan.ask.edit")}</button>
          <button type="button" disabled={pending} onClick={() => { setAsk(null); save(true); }} className="min-h-12 rounded-2xl text-sm font-bold text-white disabled:opacity-50" style={{ background: GRADIENT.expense }} data-budget-ask-anyway>{t("budgetPlan.ask.anyway")}</button>
        </div>
      </section>
    </>;
  }

  const accountPicker = (value: string, onPick: (id: string) => void, exclude?: string, label = m("account")) => <fieldset>
    <legend className="mb-2 text-xs font-bold tracking-[.04em] text-[var(--sh-mut)]">{label}</legend>
    <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {accounts.filter((item) => item.id !== exclude).map((item) => <button key={item.id} type="button" aria-pressed={item.id === value} onClick={() => onPick(item.id)} className="budget-chip flex shrink-0 items-center gap-2" style={{ ["--chip" as string]: TINT[kind] } as CSSProperties}>
        <span className={`bk-${item.style} h-3.5 w-5 rounded-[4px]`} aria-hidden />{item.name}<span className="text-[11px] text-[var(--sh-mut)]">{SYMBOL[item.currency]}</span>
      </button>)}
    </div>
  </fieldset>;

  return <>
    <button type="button" aria-label={m("close")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby="budget-sheet-title" className="budget-sheet" data-budget-sheet={kind} data-budget-editing={editing?.id}>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id="budget-sheet-title" className="text-[22px] font-extrabold text-[var(--sh-ink)]">{editing ? m(kind === "expense" ? "editExpense" : kind === "income" ? "editIncome" : "editTransfer") : m(kind === "expense" ? "titleExpense" : kind === "income" ? "titleIncome" : "titleTransfer")}</h2>
        <button type="button" onClick={onClose} aria-label={m("close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--sh-soft)] text-[var(--sh-mut)]"><Icon name="x" inline /></button>
      </div>

      {!editing && <div role="tablist" aria-label={t("budget.title")} className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--sh-field)] p-1">
        {(["expense", "income", "transfer"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={kind === item} disabled={item === "transfer" && accounts.length < 2}
          onClick={() => chooseKind(item)} className="min-h-10 rounded-xl text-[13.5px] font-bold transition disabled:opacity-40"
          style={kind === item ? { background: GRADIENT[item], color: "#fff", boxShadow: "inset 0 1px 0 rgba(255,255,255,.3)" } : { color: "#a1a1b5" }} data-budget-kind={item}>{m(item)}</button>)}
      </div>}

      {accounts.length === 0 ? <p className="rounded-2xl bg-[var(--sh-field)] p-4 text-sm text-[var(--sh-ink2)]">{m("noAccount")}</p> : <>
        {kind === "income" && plan && !editing && templates.length > 0 && <div>
          <div className="mb-2 flex items-center justify-between"><span className="text-xs font-bold tracking-[.04em] text-[var(--sh-mut)]">{t("budgetPlan.template.mine")}</span>
            <a href="/budget/modeles" className="text-xs font-semibold text-[var(--bk-indigo)]">{t("budgetPlan.template.manage")}</a></div>
          <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {templates.map((item) => <button key={item.id} type="button" aria-pressed={templateId === item.id} onClick={() => pickTemplate(item.id)}
              className="flex min-h-[64px] min-w-[132px] shrink-0 flex-col items-start justify-center rounded-2xl border px-3 py-2 text-start transition" style={templateId === item.id ? { borderColor: "#34d399", background: "rgba(52,211,153,.14)" } : { borderColor: "#2b2b37" }} data-budget-template={item.id}>
              <span className="flex items-center gap-1.5 text-[14px] font-bold text-[var(--sh-ink)]">{item.name}{due.has(item.id) && <span className="rounded-full bg-[#fbbf24]/20 px-1.5 text-[10px] font-bold text-[var(--bk-warn)]">{t("budgetPlan.template.expected")}</span>}</span>
              <span className="text-[11.5px] text-[var(--sh-mut)]">{item.amount === null ? t("budgetPlan.template.free") : item.day_of_month ? t("budgetPlan.template.fixed", { amount: formatMoney(item.amount, accounts.find((acc) => acc.id === item.account_id)?.currency ?? "MAD", language, { decimals: false }), day: item.day_of_month }) : formatMoney(item.amount, accounts.find((acc) => acc.id === item.account_id)?.currency ?? "MAD", language, { decimals: false })}</span>
            </button>)}
          </div>
        </div>}
        <label className="flex flex-col items-center gap-1 rounded-[22px] border p-4" style={{ borderColor: `color-mix(in srgb, ${TINT[kind]} 35%, transparent)`, background: `color-mix(in srgb, ${TINT[kind]} 9%, transparent)` }}>
          <span className="text-xs font-bold tracking-[.04em] text-[var(--sh-ink2)]">{m("amount")} · {account ? SYMBOL[account.currency] : ""}</span>
          <input inputMode="decimal" autoComplete="off" placeholder="0,00" value={amountText} onChange={(event) => setAmountText(event.target.value)} className="budget-big-input" aria-invalid={amountText !== "" && amount === null} data-budget-amount autoFocus={!editing} />
          {after !== null && account && <span className="text-xs text-[var(--sh-mut)]">{m("balanceAfter", { value: formatMoney(after, account.currency, language) })}</span>}
        </label>

        {accountPicker(accountId, (id) => { setAccountId(id); if (id === toAccountId) setToAccountId(accounts.find((item) => item.id !== id)?.id ?? ""); setRateText(null); }, undefined, kind === "transfer" ? m("from") : m("account"))}

        {kind === "transfer" && accounts.length > 1 && <>
          {accountPicker(target?.id ?? "", (id) => { setToAccountId(id); setRateText(null); }, accountId, m("to"))}
          {crossCurrency && account && target && <div className="grid grid-cols-2 gap-2.5">
            <label className="budget-field"><span>{t("budget.modules.rates")}</span>
              <input inputMode="decimal" value={rateText ?? String(defaultRate)} onChange={(event) => setRateText(event.target.value)} className="budget-input" aria-describedby="budget-rate-hint" data-budget-rate />
              <span id="budget-rate-hint" className="text-[11px] font-medium tracking-normal text-[var(--sh-mut)]">{m("rate", { from: SYMBOL[account.currency], rate: Number.isFinite(rate) ? rate : "—", to: SYMBOL[target.currency] })}</span></label>
            <div className="budget-field"><span>{m("received")}</span>
              <p className="flex min-h-12 items-center rounded-[14px] bg-[var(--sh-field)] px-3.5 text-base font-bold" data-budget-received>{toAmount === null ? "—" : formatMoney(toAmount, target.currency, language)}</p></div>
          </div>}
          <label className="budget-field"><span>{m("fee")}</span>
            <input inputMode="decimal" placeholder="0" value={feeText} onChange={(event) => setFeeText(event.target.value)} className="budget-input" aria-invalid={fee === null} /></label>
        </>}

        {kind !== "transfer" && <fieldset>
          <legend className="mb-2 text-xs font-bold tracking-[.04em] text-[var(--sh-mut)]">{m("category")}</legend>
          <div className="grid grid-cols-4 gap-2">
            {categories.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className="bk-cat-tile" style={{ ["--cat" as string]: CATEGORY_COLORS[item] ?? "#94a3b8" } as CSSProperties} data-budget-category={item}>
              <span className="grid h-[34px] w-[34px] place-items-center rounded-[11px]" style={{ background: `color-mix(in srgb, ${CATEGORY_COLORS[item] ?? "#94a3b8"} 18%, transparent)` }} aria-hidden><CategoryGlyph category={item} size={16} /></span>
              <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight">{t(`budget.categories.${item}`)}</span>
            </button>)}
          </div>
        </fieldset>}

        <div className="grid grid-cols-[1fr_1fr_1.3fr] gap-2">
          <button type="button" aria-pressed={date === today} onClick={() => setDate(today)} className="budget-chip">{t("budget.day.today")}</button>
          <button type="button" aria-pressed={date === shiftDay(today, -1)} onClick={() => setDate(shiftDay(today, -1))} className="budget-chip">{t("budget.day.yesterday")}</button>
          <label className="sr-only" htmlFor="budget-date">{m("date")}</label>
          <input id="budget-date" type="date" max={date > today ? date : today} value={date} onChange={(event) => event.target.value && setDate(event.target.value)} className="budget-input min-h-[38px] text-sm" />
        </div>

        <label className="budget-field"><span>{m("note")}</span>
          <input maxLength={120} placeholder={m("notePlaceholder")} value={note} onChange={(event) => setNote(event.target.value)} className="budget-input" /></label>
      </>}

      {kind === "income" && template && <p className="-mt-2 text-center text-xs text-[var(--bk-in)]" data-budget-template-filled>{t("budgetPlan.template.filled")}</p>}
      {kind === "income" && plan && !editing && !template && accounts.length > 0 && <button type="button" role="switch" aria-checked={keepAsTemplate} onClick={() => setKeepAsTemplate((value) => !value)} className="flex items-center gap-3 rounded-2xl border border-[var(--sh-line)] p-3 text-start" data-budget-keep-template>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[var(--sh-ink)]">{t("budgetPlan.template.saveAs")}</span><span className="block text-xs text-[var(--sh-mut)]">{t("budgetPlan.template.saveAsHint")}</span></span>
        <span className="bk-switch" aria-checked={keepAsTemplate} aria-hidden />
      </button>}
      {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
      <button type="button" onClick={() => save()} disabled={pending || !canSave} className="min-h-14 rounded-[18px] text-base font-extrabold text-white transition active:scale-[.98] disabled:opacity-50" style={{ background: GRADIENT[kind], boxShadow: `0 18px 30px -18px ${TINT[kind]}` }} data-budget-save>
        {pending ? m("saving") : m(editing ? "saveChanges" : "save")}
      </button>
      {editing && <button type="button" disabled={pending || !online} onClick={() => { removeMovement(editing); onClose(); }} className="-mt-2 min-h-11 text-sm font-semibold text-[var(--bk-out)] disabled:opacity-50" data-budget-sheet-delete>{m("remove")}</button>}
    </section>
  </>;
}
