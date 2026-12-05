"use client";

import { useCallback, useMemo, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { EyeButton, Odometer } from "@/components/budget/wallet-view";
import { CoinBurst } from "@/components/budget/movement-sheet";
import { AccountChips, errorKey, legend, MoreHeader, sectionTitle, Sheet } from "@/components/budget/more-ui";
import { addLoanPayment, deleteLoan, deleteLoanPayment, saveLoan, settleLoan, updateLoan } from "@/lib/actions/budget-more";
import { useLocalToday, useOnline } from "@/lib/offline/outbox";
import { CURRENCIES, formatMoney, parseAmount, SYMBOL, type Account, type BudgetSettings, type Currency } from "@/lib/budget";
import { loanState, loanTotals, personHue, sortLoans, type Loan, type LoanDirection, type LoanPayment } from "@/lib/budget-more";

const LENT = "#34d399";
const BORROWED = "#fbbf24";
/** A colour used as text: darkened in light mode, where the pale tone is hard to read on white. */
const ink = (color: string) => `color-mix(in srgb, ${color} var(--bk-text-mix), #000)`;

function useDay() {
  const { language } = useLanguage();
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR";
  return useCallback((iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", numberingSystem: "latn" }).format(new Date(`${iso}T12:00:00`)), [locale]);
}

/** A round initial, its colour taken from the name. */
export function PersonAvatar({ name, size = 44, faded = false, index = 0 }: { name: string; size?: number; faded?: boolean; index?: number }) {
  const hue = personHue(name);
  return <span className="bk-avatar grid shrink-0 place-items-center rounded-full font-black text-white" aria-hidden
    style={{ ["--i" as string]: index, width: size, height: size, fontSize: size * 0.4, background: `radial-gradient(circle at 30% 25%, hsl(${hue} 85% 68%), hsl(${hue} 70% 42%))`, boxShadow: `0 8px 22px -10px hsl(${hue} 80% 50%)`, filter: faded ? "grayscale(.7) brightness(.7)" : undefined } as CSSProperties}>
    {name.trim().charAt(0).toUpperCase() || "?"}
  </span>;
}

/** A new loan or debt: who, which way, how much, from or to which account, when it should come back. */
function LoanSheet({ accounts, settings, person: presetPerson, direction: presetDirection, onClose }: { accounts: Account[]; settings: BudgetSettings; person?: string; direction?: LoanDirection; onClose: () => void }) {
  const { t } = useLanguage();
  const s = (key: string) => t(`budgetMore.loans.sheet.${key}`);
  const toast = useToast();
  const router = useRouter();
  const online = useOnline();
  const today = useLocalToday();
  const [pending, startTransition] = useTransition();
  const [direction, setDirection] = useState<LoanDirection>(presetDirection ?? "lent");
  const [person, setPerson] = useState(presetPerson ?? "");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState<string | null>((accounts.find((item) => item.kind === "cash") ?? accounts.find((item) => item.kind === "current"))?.id ?? null);
  const [currency, setCurrency] = useState<Currency>(settings.currency);
  const [start, setStart] = useState(today);
  const [hasDue, setHasDue] = useState(true);
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const account = accounts.find((item) => item.id === accountId);
  const code = account?.currency ?? currency;
  const color = direction === "lent" ? LENT : BORROWED;
  const valid = person.trim().length > 0 && parseAmount(amount) !== null && !!start && (!hasDue || !due || due >= start);

  const save = () => startTransition(async () => {
    try {
      const result = await saveLoan({ person, direction, amount, currency: code, start: start || today, due: hasDue ? due : "", accountId, note });
      if (result.error) { toast.error(t(errorKey(result.error))); return; }
      navigator.vibrate?.(12);
      toast.success(s(direction === "lent" ? "savedLent" : "savedBorrowed"));
      onClose();
      if (result.id) router.push(`/budget/prets/${result.id}`);
    } catch { toast.error(t("budgetMore.error")); }
  });

  return <Sheet title={s("title")} onClose={onClose} label="budget-loan-title" data="budget-loan-sheet">
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--sh-field)] p-1" role="radiogroup" aria-label={s("title")}>
      {(["lent", "borrowed"] as const).map((item) => <button key={item} type="button" role="radio" aria-checked={direction === item} onClick={() => setDirection(item)}
        className="min-h-11 rounded-xl text-sm font-bold transition" style={direction === item ? { background: item === "lent" ? "linear-gradient(135deg, #4ade80, #059669)" : "linear-gradient(135deg, #fde047, #f59e0b)", color: item === "lent" ? "#fff" : "#1a1405" } : { color: "#a1a1b5" }} data-budget-loan-direction={item}>{s(item)}</button>)}
    </div>
    <label className="budget-field"><span>{s("person")}</span>
      <span className="flex items-center gap-3">{person.trim() && <PersonAvatar name={person} size={44} />}<input maxLength={40} value={person} onChange={(event) => setPerson(event.target.value)} placeholder={s("personPlaceholder")} className="budget-input" data-budget-loan-person /></span></label>
    <label className="budget-field"><span>{s("amount")} · {SYMBOL[code]}</span><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="500" className="budget-input text-lg font-bold" data-budget-loan-amount /></label>
    <fieldset><legend className={legend}>{s(direction === "lent" ? "fromAccount" : "toAccount")}</legend>
      <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} color={color} none={s("noAccount")} data="budget-loan-account" />
    </fieldset>
    {!account && <div className="flex gap-1.5">{CURRENCIES.map((item) => <button key={item} type="button" aria-pressed={currency === item} onClick={() => setCurrency(item)} className="budget-chip" style={{ ["--chip" as string]: color } as CSSProperties}>{item}</button>)}</div>}
    <div className="grid grid-cols-2 gap-2.5">
      <label className="budget-field"><span>{s("start")}</span><input type="date" value={start} max={today} onChange={(event) => setStart(event.target.value)} className="budget-input" data-budget-loan-start /></label>
      <label className="budget-field"><span>{s("due")}</span><input type="date" value={due} disabled={!hasDue} min={start} onChange={(event) => setDue(event.target.value)} className="budget-input disabled:opacity-40" data-budget-loan-due /></label>
    </div>
    <button type="button" aria-pressed={!hasDue} onClick={() => setHasDue((value) => !value)} className="budget-chip -mt-2 self-start">{s("noDue")}</button>
    <label className="budget-field"><span>{s("note")}</span><input maxLength={120} value={note} onChange={(event) => setNote(event.target.value)} placeholder={s("notePlaceholder")} className="budget-input" /></label>
    {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
    <button type="button" onClick={save} disabled={pending || !valid || !online} className="bk-press min-h-14 rounded-[18px] text-base font-extrabold disabled:opacity-50" style={{ background: direction === "lent" ? "linear-gradient(135deg, #4ade80, #059669)" : "linear-gradient(135deg, #fde047, #f59e0b)", color: direction === "lent" ? "#fff" : "#1a1405" }} data-budget-loan-save>{pending ? s("saving") : s("save")}</button>
  </Sheet>;
}

type Tab = "all" | LoanDirection;

/** Loans and debts: what people owe the person, what the person owes, and each one's state. */
export function LoansView({ settings, accounts, loans, payments, serverToday }: { settings: BudgetSettings; accounts: Account[]; loans: Loan[]; payments: LoanPayment[]; serverToday: string }) {
  const { t, language } = useLanguage();
  const l = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.loans.${key}`, vars);
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const day = useDay();
  const [tab, setTab] = useState<Tab>("all");
  const [creating, setCreating] = useState(false);
  const totals = loanTotals(loans, payments, settings.currency, settings.rates, today);
  const sorted = useMemo(() => sortLoans(loans, payments, today), [loans, payments, today]);
  const shown = sorted.filter((loan) => tab === "all" || loan.direction === tab);
  const bare = (value: number) => formatMoney(value, settings.currency, language, { decimals: false, symbol: false });
  const next = totals.nextDebt;

  return <div className="budget-page mx-auto max-w-xl space-y-4" data-budget-loans>
    <MoreHeader title={l("title")} subtitle={l("subtitle")} right={<span className="flex items-center gap-2">
      <EyeButton hidden={hidden} onToggle={toggleHidden} />
      <button type="button" onClick={() => setCreating(true)} aria-label={l("new")} className="bk-press grid h-11 w-11 place-items-center rounded-full bg-foreground text-background" data-budget-loan-new>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </span>} />

    <div className="grid grid-cols-2 gap-2.5">
      <section className="bk-in rounded-[22px] border p-4" style={{ ["--i" as string]: 1, borderColor: "rgba(52,211,153,.35)", background: "radial-gradient(120% 100% at 0% 0%, rgba(52,211,153,.2), transparent 65%), var(--surface)" } as CSSProperties} data-budget-loans-owed>
        <p className="text-[13px] font-semibold bk-in-text">{l("owedToMe")}</p>
        <Amount hidden={hidden} className="mt-1 block whitespace-nowrap text-[28px] font-extrabold leading-tight"><Odometer text={bare(totals.owedToMe)} /></Amount>
        <p className="mt-1 text-xs text-foreground-muted">{totals.owing === 0 ? l("nobody") : totals.owing === 1 ? l("person") : l("people", { count: totals.owing })}</p>
      </section>
      <section className="bk-in rounded-[22px] border p-4" style={{ ["--i" as string]: 2, borderColor: "rgba(251,191,36,.35)", background: "radial-gradient(120% 100% at 100% 0%, rgba(251,191,36,.18), transparent 65%), var(--surface)" } as CSSProperties} data-budget-loans-owe>
        <p className="text-[13px] font-semibold bk-warn-text">{l("iOwe")}</p>
        <Amount hidden={hidden} className="mt-1 block whitespace-nowrap text-[28px] font-extrabold leading-tight"><Odometer text={bare(totals.iOwe)} /></Amount>
        <p className="mt-1 truncate text-xs text-foreground-muted">{next ? (next.days < 0 ? l("nextDebtLate", { name: next.person }) : next.days === 0 ? l("nextDebtToday", { name: next.person }) : l("nextDebt", { name: next.person, days: next.days })) : totals.owed ? (totals.owed === 1 ? l("person") : l("people", { count: totals.owed })) : l("nobody")}</p>
      </section>
    </div>

    {loans.length > 0 && <div className="bk-in grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1" style={{ ["--i" as string]: 3 } as CSSProperties} role="tablist">
      {(["all", "lent", "borrowed"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`min-h-10 rounded-xl text-[13px] font-bold transition ${tab === item ? "bg-foreground text-background" : "text-foreground-muted"}`} data-budget-loans-tab={item}>{l(`tabs.${item}`)}</button>)}
    </div>}

    {loans.length === 0
      ? <section className="bk-in rounded-[24px] border border-dashed border-border bg-surface p-6 text-center" style={{ ["--i" as string]: 3 } as CSSProperties} data-budget-loans-empty>
          <div className="mx-auto mb-3 flex justify-center -space-x-3 rtl:space-x-reverse" aria-hidden><PersonAvatar name="K" /><PersonAvatar name="S" index={1} /><PersonAvatar name="Y" index={2} /></div>
          <h2 className="text-lg font-bold">{l("none")}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-foreground-muted">{l("noneHint")}</p>
          <button type="button" onClick={() => setCreating(true)} className="bk-press mt-4 inline-flex min-h-12 items-center justify-center rounded-2xl bg-accent px-5 text-sm font-bold text-on-accent">+ {l("new")}</button>
        </section>
      : <ul className="space-y-2" key={tab}>{shown.map((loan, index) => {
          const state = loanState(loan, payments, today);
          const color = loan.direction === "lent" ? LENT : BORROWED;
          const signed = formatMoney(loan.direction === "lent" ? state.left || loan.amount : -(state.left || loan.amount), loan.currency, language, { sign: true, decimals: false });
          return <li key={loan.id}>
            <Link href={`/budget/prets/${loan.id}`} className={`bk-in flex items-center gap-3 rounded-[20px] border border-border bg-surface p-3.5 transition hover:bg-surface-muted ${state.settled ? "opacity-60" : ""}`} style={{ ["--i" as string]: index + 3 } as CSSProperties} data-budget-loan-row={loan.id}>
              <PersonAvatar name={loan.person} faded={state.settled} index={index} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-bold">{loan.person}</span>
                <span className="block truncate text-xs text-foreground-muted">
                  {state.settled && loan.settled_on ? `${loan.note ? `${loan.note} · ` : ""}${l("settledOn", { date: day(loan.settled_on) })}`
                    : [l(loan.direction === "lent" ? "lentLine" : "borrowedLine", { amount: formatMoney(loan.amount, loan.currency, language, { decimals: false }), date: day(loan.started_on) }), loan.due_on && !state.late ? l("dueOn", { date: day(loan.due_on) }) : null].filter(Boolean).join(" · ")}
                </span>
                {!state.settled && state.paid > 0 && <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]" aria-hidden>
                  <span className="bk-grow block h-full rounded-full" style={{ ["--i" as string]: index, width: `${state.share * 100}%`, background: color } as CSSProperties} /></span>}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {!state.settled && <Amount hidden={hidden} className="text-[16px] font-extrabold" style={{ color: ink(color) }}>{signed}</Amount>}
                {state.late && <span className="bk-late rounded-full bg-[#fb7185]/15 px-2 py-0.5 text-[11px] font-bold text-[#e11d48]" data-budget-loan-late>{l("late", { days: state.daysLate })}</span>}
                {state.settled && <span className="flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-bold text-foreground-muted">✓ {l("settled")}</span>}
              </span>
            </Link>
          </li>;
        })}</ul>}

    <p className="bk-in flex items-start gap-2.5 rounded-[18px] border border-[#818cf8]/30 bg-[#818cf8]/10 px-4 py-3 text-[13px] leading-snug" style={{ ["--i" as string]: 6 } as CSSProperties}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-px shrink-0 bk-indigo-text"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {l("privacy")}
    </p>
    {creating && <LoanSheet accounts={accounts} settings={settings} onClose={() => setCreating(false)} />}
  </div>;
}

/** A repayment: how much (everything by default), to or from which account, which day. */
function RepaySheet({ loan, left, accounts, onClose, onSettled }: { loan: Loan; left: number; accounts: Account[]; onClose: () => void; onSettled: () => void }) {
  const { t, language } = useLanguage();
  const p = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.loans.pay.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const today = useLocalToday();
  const [pending, startTransition] = useTransition();
  const usable = accounts.filter((account) => account.currency === loan.currency);
  const [amount, setAmount] = useState(String(left).replace(".", ","));
  const [accountId, setAccountId] = useState<string | null>((usable.find((item) => item.kind === "cash") ?? usable[0])?.id ?? null);
  const [date, setDate] = useState(today);
  const value = parseAmount(amount);
  const valid = value !== null && value <= left + 0.001 && !!date;
  const color = loan.direction === "lent" ? LENT : BORROWED;
  const save = () => startTransition(async () => {
    try {
      const result = await addLoanPayment({ loanId: loan.id, amount, accountId, date });
      if (result.error) { toast.error(t(errorKey(result.error))); return; }
      navigator.vibrate?.(result.settled ? [12, 60, 18] : 12);
      if (result.settled) onSettled(); else toast.success(p("saved"));
      onClose();
    } catch { toast.error(t("budgetMore.error")); }
  });
  return <Sheet title={p("title")} onClose={onClose} label="budget-repay-title" data="budget-repay-sheet">
    <label className="budget-field"><span>{p("amount")} · {SYMBOL[loan.currency]}</span><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="budget-input text-lg font-bold" data-budget-repay-amount /></label>
    <button type="button" aria-pressed={value === left} onClick={() => setAmount(String(left).replace(".", ","))} className="budget-chip -mt-2 self-start" style={{ ["--chip" as string]: color } as CSSProperties}>{p("all", { amount: formatMoney(left, loan.currency, language, { decimals: false }) })}</button>
    <fieldset><legend className={legend}>{p(loan.direction === "lent" ? "toAccount" : "fromAccount")}</legend>
      <AccountChips accounts={usable} value={accountId} onChange={setAccountId} color={color} none={t("budgetMore.loans.sheet.noAccount")} data="budget-repay-account" /></fieldset>
    <label className="budget-field"><span>{p("date")}</span><input type="date" value={date} max={today} onChange={(event) => setDate(event.target.value)} className="budget-input" /></label>
    {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
    <button type="button" onClick={save} disabled={pending || !valid || !online} className="bk-press min-h-14 rounded-[18px] text-base font-extrabold disabled:opacity-50" style={{ background: loan.direction === "lent" ? "linear-gradient(135deg, #4ade80, #059669)" : "linear-gradient(135deg, #fde047, #f59e0b)", color: loan.direction === "lent" ? "#fff" : "#1a1405" }} data-budget-repay-save>{p("save")}</button>
  </Sheet>;
}

function EditLoanSheet({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const { t } = useLanguage();
  const s = (key: string) => t(`budgetMore.loans.sheet.${key}`);
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [person, setPerson] = useState(loan.person);
  const [note, setNote] = useState(loan.note ?? "");
  const [due, setDue] = useState(loan.due_on ?? "");
  const save = () => startTransition(async () => {
    const result = await updateLoan(loan.id, { person, note, due });
    if (result.error) { toast.error(t(errorKey(result.error))); return; }
    toast.success(t("budgetMore.loans.detail.editSaved"));
    onClose();
  });
  return <Sheet title={t("budgetMore.loans.detail.edit")} onClose={onClose} label="budget-loan-edit-title">
    <label className="budget-field"><span>{s("person")}</span><input maxLength={40} value={person} onChange={(event) => setPerson(event.target.value)} className="budget-input" /></label>
    <label className="budget-field"><span>{s("due")}</span><input type="date" value={due} min={loan.started_on} onChange={(event) => setDue(event.target.value)} className="budget-input" /></label>
    <label className="budget-field"><span>{s("note")}</span><input maxLength={120} value={note} onChange={(event) => setNote(event.target.value)} placeholder={s("notePlaceholder")} className="budget-input" /></label>
    <button type="button" onClick={save} disabled={pending || !person.trim()} className="bk-press min-h-14 rounded-[18px] bg-[var(--sh-ink)] text-base font-extrabold text-[var(--sh-on-ink)] disabled:opacity-50">{s("save")}</button>
  </Sheet>;
}

/** One loan: where it stands, every repayment, and the celebration once it is all paid back. */
export function LoanView({ settings, accounts, loan, payments, serverToday }: { settings: BudgetSettings; accounts: Account[]; loan: Loan; payments: LoanPayment[]; serverToday: string }) {
  const { t, language } = useLanguage();
  const d = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.loans.detail.${key}`, vars);
  const toast = useToast();
  const router = useRouter();
  const online = useOnline();
  const [hidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const day = useDay();
  const [pending, startTransition] = useTransition();
  const [repaying, setRepaying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [burst, setBurst] = useState(false);
  const [celebrated, setCelebrated] = useState(false);
  const own = payments.filter((payment) => payment.loan_id === loan.id).sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.created_at.localeCompare(b.created_at));
  const state = loanState(loan, own, today);
  const color = loan.direction === "lent" ? LENT : BORROWED;
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const money = (value: number) => formatMoney(value, loan.currency, language, { decimals: false });
  const last = own[own.length - 1];
  const lastAccount = last?.account_id ? byId.get(last.account_id) : undefined;
  const R = 46, C = 2 * Math.PI * R;

  const run = (action: () => Promise<{ error: string | null }>, done?: () => void) => startTransition(async () => {
    try {
      const result = await action();
      if (result.error) { toast.error(t(errorKey(result.error))); return; }
      done?.();
    } catch { toast.error(t("budgetMore.error")); }
  });
  const remove = () => {
    if (!window.confirm(d("removeConfirm", { name: loan.person }))) return;
    run(() => deleteLoan(loan.id), () => { toast.success(d("removed")); router.push("/budget/prets"); });
  };

  const events: { key: string; dot: string; title: string; text: string; payment?: LoanPayment; strong?: boolean }[] = [
    { key: "start", dot: "#fbbf24", title: d(loan.direction === "lent" ? "eventLent" : "eventBorrowed", { amount: money(loan.amount) }), text: day(loan.started_on) },
    ...own.map((payment) => {
      const account = payment.account_id ? byId.get(payment.account_id) : undefined;
      const where = account ? d(loan.direction === "lent" ? "to" : "from", { name: account.name }) : d("byHand");
      return { key: payment.id, dot: color, title: d("eventPay", { amount: money(payment.amount) }), text: `${payment.paid_on === today ? d("today") : day(payment.paid_on)} · ${where}`, payment };
    }),
  ];
  if (state.settled) events.push({ key: "settled", dot: "#34d399", title: d("eventSettled"), text: loan.settled_on ? (loan.settled_on === today ? d("today") : day(loan.settled_on)) : "", strong: true });

  return <div className="budget-page mx-auto max-w-xl space-y-4" data-budget-loan={loan.id} data-settled={state.settled || undefined}>
    <MoreHeader title={loan.person} subtitle={loan.note ?? undefined} back="/budget/prets" backLabel={t("budgetMore.loans.title")} right={
      <button type="button" onClick={() => setEditing(true)} className="min-h-9 rounded-full border border-border bg-surface px-3 text-[12.5px] font-semibold" data-budget-loan-edit>{d("edit")}</button>} />

    <div className="flex flex-col items-center text-center">
      <PersonAvatar name={loan.person} size={76} />
      <p className="bk-in mt-2.5 text-sm text-foreground-muted" style={{ ["--i" as string]: 1 } as CSSProperties}>
        <Amount hidden={hidden}>{d(loan.direction === "lent" ? "lentIntro" : "borrowedIntro", { amount: money(loan.amount), date: day(loan.started_on) })}</Amount>
      </p>
    </div>

    {state.settled
      ? <section key={String(celebrated)} className="bk-settle relative overflow-hidden rounded-[26px] border border-[#34d399]/35 p-6 text-center" style={{ background: "radial-gradient(90% 80% at 50% 0%, rgba(52,211,153,.22), transparent 70%), var(--surface)" }} data-budget-loan-settled>
          <svg className="bk-ring bk-halo mx-auto rounded-full" width="76" height="76" viewBox="0 0 76 76" aria-hidden>
            <circle cx="38" cy="38" r="34" fill="rgba(52,211,153,.14)" stroke="#34d399" strokeWidth="3" />
            <path className="bk-check" d="M24 39l9 9 19-20" fill="none" stroke="#34d399" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h2 className="mt-3 text-[22px] font-extrabold leading-tight">{d(loan.direction === "lent" ? "settledLent" : "settledBorrowed", { name: loan.person })}</h2>
          <p className="mt-1 text-sm text-foreground-muted">
            {last && lastAccount ? <Amount hidden={hidden}>{d(loan.direction === "lent" ? "settledAdded" : "settledTaken", { amount: formatMoney(last.amount, loan.currency, language, { decimals: false }), account: lastAccount.name })}</Amount>
              : d("settledHand")}
          </p>
        </section>
      : <section className="bk-in flex items-center gap-5 rounded-[24px] border border-border bg-surface p-5" style={{ ["--i" as string]: 2 } as CSSProperties} data-budget-loan-open>
          <svg width="108" height="108" viewBox="0 0 108 108" className="-rotate-90 shrink-0" aria-hidden>
            <circle cx="54" cy="54" r={R} fill="none" stroke="color-mix(in srgb, var(--foreground) 10%, transparent)" strokeWidth="10" />
            <circle className="bk-ring-fill" cx="54" cy="54" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${state.share * C} ${C}`} style={{ ["--len" as string]: C } as CSSProperties} />
          </svg>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-foreground-muted">{d("left")}</p>
            <Amount hidden={hidden} className="block text-[28px] font-extrabold leading-tight" style={{ color: ink(color) }}><Odometer text={formatMoney(state.left, loan.currency, language, { decimals: false, symbol: false })} /><span className="text-sm font-semibold text-foreground-muted"> {SYMBOL[loan.currency]}</span></Amount>
            <p className="mt-1 text-xs text-foreground-muted">{d("paid")} · <Amount hidden={hidden}>{money(state.paid)}</Amount></p>
            {state.late && <span className="bk-late mt-2 inline-block rounded-full bg-[#fb7185]/15 px-2.5 py-1 text-xs font-bold text-[#e11d48]">{t("budgetMore.loans.late", { days: state.daysLate })}</span>}
            {!state.late && loan.due_on && <p className="mt-1 text-xs font-semibold" style={{ color: ink(color) }}>{t("budgetMore.loans.dueOn", { date: day(loan.due_on) })}</p>}
          </div>
        </section>}

    <section className="bk-in" style={{ ["--i" as string]: 3 } as CSSProperties} aria-labelledby="budget-loan-history">
      <h2 id="budget-loan-history" className={`${sectionTitle} px-1 pb-2`}>{d("history")}</h2>
      <ol className="relative space-y-1">
        <span aria-hidden className="bk-tl-line absolute bottom-3 start-[7px] top-3 w-[2px] rounded-full bg-[color-mix(in_srgb,var(--foreground)_14%,transparent)]" />
        {events.map((event, index) => <li key={event.key} className="relative flex items-start gap-3 py-1.5" data-budget-loan-event={event.key}>
          <span className={`bk-tl-dot relative z-[1] mt-1 shrink-0 rounded-full ${event.strong ? "h-4 w-4 shadow-[0_0_14px_#34d399]" : "h-3.5 w-3.5"}`} style={{ ["--i" as string]: index, background: event.dot, marginInlineStart: event.strong ? 0 : 1 } as CSSProperties} aria-hidden />
          <p className="min-w-0 flex-1 text-sm leading-snug"><Amount hidden={hidden} className="font-bold" style={event.strong ? { color: "#10b981" } : undefined}>{event.title}</Amount> <span className="text-foreground-muted">· {event.text}</span></p>
          {event.payment && <button type="button" disabled={pending || !online} onClick={() => { if (window.confirm(d("removePaymentConfirm", { amount: money(event.payment!.amount) }))) run(() => deleteLoanPayment(event.payment!.id)); }} className="shrink-0 text-xs font-semibold text-foreground-muted underline-offset-2 hover:underline">{d("removePayment")}</button>}
        </li>)}
      </ol>
    </section>

    <div className="grid grid-cols-2 gap-2">
      {state.settled
        ? <>
            <button type="button" onClick={() => setCreating(true)} className="bk-press min-h-[52px] rounded-[18px] border border-border bg-surface px-2 text-sm font-extrabold" data-budget-loan-again>{d("newLoan", { name: loan.person })}</button>
            <Link href="/budget/prets" className="bk-press grid min-h-[52px] place-items-center rounded-[18px] bg-foreground text-sm font-extrabold text-background">{d("done")}</Link>
          </>
        : <>
            <button type="button" disabled={pending || !online} onClick={() => run(() => settleLoan(loan.id, today), () => { setCelebrated(true); setBurst(true); })} className="bk-press min-h-[52px] rounded-[18px] border border-border bg-surface text-sm font-extrabold disabled:opacity-50" data-budget-loan-settle>{d("markSettled")}</button>
            <button type="button" disabled={!online} onClick={() => setRepaying(true)} className="bk-press min-h-[52px] rounded-[18px] text-sm font-extrabold disabled:opacity-50" style={{ background: loan.direction === "lent" ? "linear-gradient(135deg, #4ade80, #059669)" : "linear-gradient(135deg, #fde047, #f59e0b)", color: loan.direction === "lent" ? "#fff" : "#1a1405" }} data-budget-loan-repay>{d(loan.direction === "lent" ? "repayLent" : "repayBorrowed")}</button>
          </>}
    </div>
    <div className="flex justify-center gap-4">
      {state.settled && loan.settled_on && <button type="button" disabled={pending || !online} onClick={() => run(() => settleLoan(loan.id, null))} className="min-h-11 text-sm font-semibold text-accent">{d("reopen")}</button>}
      <button type="button" disabled={pending || !online} onClick={remove} className="min-h-11 text-sm font-semibold text-[#e11d48]" data-budget-loan-remove>{d("remove")}</button>
    </div>

    {repaying && <RepaySheet loan={loan} left={state.left} accounts={accounts} onClose={() => setRepaying(false)} onSettled={() => { setCelebrated(true); setBurst(true); }} />}
    {editing && <EditLoanSheet loan={loan} onClose={() => setEditing(false)} />}
    {creating && <LoanSheet accounts={accounts} settings={settings} person={loan.person} direction={loan.direction} onClose={() => setCreating(false)} />}
    {burst && <CoinBurst symbol={SYMBOL[loan.currency] === "MAD" ? "DH" : SYMBOL[loan.currency]} onDone={() => setBurst(false)} />}
  </div>;
}
