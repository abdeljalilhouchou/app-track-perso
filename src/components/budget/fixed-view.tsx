"use client";

import { useMemo, useState, useTransition, type CSSProperties } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { EyeButton, Odometer } from "@/components/budget/wallet-view";
import { CATEGORY_COLORS, CategoryIcon } from "@/components/budget/category-ui";
import { AccountChips, errorKey, legend, MoreHeader, sectionTitle, Sheet } from "@/components/budget/more-ui";
import { deleteTemplate, saveTemplate } from "@/lib/actions/budget-plan";
import { payFixed } from "@/lib/actions/budget-more";
import { useLocalToday, useOnline } from "@/lib/offline/outbox";
import { balances as computeBalances, EXPENSE_CATEGORIES, formatMoney, parseAmount, SYMBOL, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { fixedOfMonth, fixedPerYear, freeToSpend, type FixedItem, type FixedStatus } from "@/lib/budget-more";
import type { IncomeTemplate } from "@/lib/budget-plan";
import type { PlanData } from "@/lib/budget-data";

export const FIXED_STATUS_COLOR: Record<FixedStatus, string> = { paid: "#34d399", late: "#fb7185", due: "#facc15", upcoming: "#818cf8", nodate: "#94a3b8" };
/** The same status as text: darker in light mode so it stays readable on white. */
const FIXED_STATUS_TEXT: Record<FixedStatus, string> = { paid: "var(--bk-in)", late: "var(--bk-out)", due: "var(--bk-warn)", upcoming: "var(--bk-indigo)", nodate: "var(--foreground-muted)" };

/** "Paid": the amount (usual one filled in), the account and the day, then one tap. */
export function PayFixedSheet({ template, accounts, today, onClose }: { template: IncomeTemplate; accounts: Account[]; today: string; onClose: () => void }) {
  const { t } = useLanguage();
  const f = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.fixed.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(template.amount ? String(template.amount).replace(".", ",") : "");
  const [accountId, setAccountId] = useState<string | null>(accounts.some((item) => item.id === template.account_id) ? template.account_id : accounts[0]?.id ?? null);
  const [date, setDate] = useState(today);
  const account = accounts.find((item) => item.id === accountId);
  const valid = parseAmount(amount) !== null && !!accountId && !!date;
  const save = () => startTransition(async () => {
    try {
      const result = await payFixed({ templateId: template.id, amount, accountId, date });
      if (result.error) { toast.error(result.error === "already" ? f("already") : t(errorKey(result.error))); if (result.error === "already") onClose(); return; }
      navigator.vibrate?.(14);
      toast.success(f("paid", { name: template.name }));
      onClose();
    } catch { toast.error(t("budgetMore.error")); }
  });
  return <Sheet title={f("paySheet.title", { name: template.name })} onClose={onClose} label="budget-pay-fixed-title" data="budget-pay-fixed">
    <label className="budget-field"><span>{f("paySheet.amount")} · {account ? SYMBOL[account.currency] : ""}</span>
      <input inputMode="decimal" autoFocus={template.amount === null} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" className="budget-input text-lg font-bold" data-budget-pay-amount /></label>
    <fieldset><legend className={legend}>{f("paySheet.account")}</legend><AccountChips accounts={accounts} value={accountId} onChange={setAccountId} color="#facc15" data="budget-pay-account" /></fieldset>
    <label className="budget-field"><span>{f("paySheet.date")}</span><input type="date" value={date} max={today} onChange={(event) => setDate(event.target.value)} className="budget-input" /></label>
    {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
    <button type="button" onClick={save} disabled={pending || !valid || !online} className="bk-press min-h-14 rounded-[18px] text-base font-extrabold text-[#1a1405] disabled:opacity-50" style={{ background: "linear-gradient(135deg, #fde047, #f59e0b)" }} data-budget-pay-confirm>{pending ? f("paySheet.saving") : f("paySheet.confirm")}</button>
  </Sheet>;
}

/** Adding or changing a fixed expense: name, category, amount, account, day and what happens that day. */
function FixedSheet({ template, accounts, onClose }: { template: IncomeTemplate | null; accounts: Account[]; onClose: () => void }) {
  const { t } = useLanguage();
  const s = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.fixed.sheet.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState(template?.category ?? "housing");
  const [same, setSame] = useState(template ? template.amount !== null : true);
  const [amount, setAmount] = useState(template?.amount ? String(template.amount).replace(".", ",") : "");
  const [accountId, setAccountId] = useState<string | null>(template?.account_id ?? (accounts.find((item) => item.kind === "current") ?? accounts[0])?.id ?? null);
  const [day, setDay] = useState(template?.day_of_month ?? 1);
  const [mode, setMode] = useState<"auto" | "remind">(template?.mode === "auto" ? "auto" : "remind");
  const chosenMode = same ? mode : "remind";
  const account = accounts.find((item) => item.id === accountId);
  const valid = name.trim().length > 0 && !!accountId && (!same || parseAmount(amount) !== null);

  const save = () => startTransition(async () => {
    try {
      const result = await saveTemplate({ id: template?.id, kind: "expense", name, icon: category, category, amount: same ? amount : "", accountId, day, mode: chosenMode });
      if (result.error) { toast.error(t(errorKey(result.error))); return; }
      toast.success(s("saved"));
      onClose();
    } catch { toast.error(t("budgetMore.error")); }
  });
  const remove = () => {
    if (!template || !window.confirm(s("removeConfirm", { name: template.name }))) return;
    startTransition(async () => {
      const result = await deleteTemplate(template.id);
      if (result.error) { toast.error(t("budgetMore.error")); return; }
      toast.success(s("removed"));
      onClose();
    });
  };

  return <Sheet title={s(template ? "editTitle" : "newTitle")} onClose={onClose} label="budget-fixed-title" data="budget-fixed-sheet">
    <label className="budget-field"><span>{s("name")}</span><input maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder={s("namePlaceholder")} className="budget-input" data-budget-fixed-name /></label>

    <fieldset><legend className={legend}>{s("category")}</legend>
      <div className="bk-chips -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">{EXPENSE_CATEGORIES.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}
        className="budget-chip bk-chosen flex shrink-0 items-center gap-1.5" style={{ ["--chip" as string]: CATEGORY_COLORS[item] } as CSSProperties} data-budget-fixed-category={item}>
        <CategoryIcon category={item} size={22} />{t(`budget.categories.${item}`)}</button>)}</div>
    </fieldset>

    <fieldset><legend className={legend}>{s("amount")}</legend>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--sh-field)] p-1">
        {[true, false].map((value) => <button key={String(value)} type="button" aria-pressed={same === value} onClick={() => setSame(value)} className="min-h-10 rounded-xl text-sm font-bold transition" style={same === value ? { background: "linear-gradient(135deg, #fde047, #f59e0b)", color: "#1a1405" } : { color: "#a1a1b5" }} data-budget-fixed-same={String(value)}>{s(value ? "same" : "varies")}</button>)}
      </div>
    </fieldset>
    {same && <label className="budget-field"><span>{s("usual")} · {account ? SYMBOL[account.currency] : ""}</span><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="3 000" className="budget-input text-lg font-bold" data-budget-fixed-amount /></label>}

    <fieldset><legend className={legend}>{s("account")}</legend><AccountChips accounts={accounts} value={accountId} onChange={setAccountId} color="#facc15" data="budget-fixed-account" /></fieldset>

    <fieldset><legend className={legend}>{s("day")} · <span className="font-semibold normal-case text-[var(--bk-warn)]">{s("dayValue", { day })}</span></legend>
      <div className="grid grid-cols-7 gap-1.5" role="radiogroup" aria-label={s("day")}>
        {Array.from({ length: 31 }, (_, i) => i + 1).map((value) => <button key={value} type="button" role="radio" aria-checked={day === value} onClick={() => setDay(value)}
          className={`grid h-10 place-items-center rounded-xl text-sm font-bold tabular-nums transition ${day === value ? "bk-chosen scale-105 text-[#1a1405] shadow-[0_6px_18px_-6px_rgba(250,204,21,.7)]" : "bg-[var(--sh-field)] text-[var(--sh-ink2)]"}`}
          style={day === value ? { background: "linear-gradient(135deg, #fde047, #f59e0b)" } : undefined} data-budget-fixed-day={value}>{value}</button>)}
      </div>
    </fieldset>

    <fieldset className="space-y-2"><legend className={legend}>{s("mode")}</legend>
      {(["auto", "remind"] as const).map((item) => {
        const disabled = item === "auto" && !same;
        return <button key={item} type="button" disabled={disabled} aria-pressed={chosenMode === item} onClick={() => setMode(item)}
          className="bk-chosen flex w-full items-start gap-3 rounded-2xl border p-3 text-start transition disabled:opacity-40" style={chosenMode === item ? { borderColor: "#facc15", background: "rgba(250,204,21,.1)" } : { borderColor: "#2b2b37" }} data-budget-fixed-mode={item}>
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${chosenMode === item ? "border-[#facc15]" : "border-[var(--sh-line)]"}`} aria-hidden>{chosenMode === item && <span className="h-2.5 w-2.5 rounded-full bg-[#facc15]" />}</span>
          <span><span className="block text-sm font-semibold text-[var(--sh-ink)]">{s(item)}</span><span className="block text-xs text-[var(--sh-mut)]">{disabled ? s("autoNeedsAmount") : s(`${item}Hint`)}</span></span>
        </button>;
      })}
    </fieldset>

    {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
    <button type="button" onClick={save} disabled={pending || !valid || !online} className="bk-press min-h-14 rounded-[18px] text-base font-extrabold text-[#1a1405] disabled:opacity-50" style={{ background: "linear-gradient(135deg, #fde047, #f59e0b)" }} data-budget-fixed-save>{pending ? s("saving") : s("save")}</button>
    {template && <button type="button" onClick={remove} disabled={pending || !online} className="-mt-2 min-h-11 text-sm font-semibold text-[var(--bk-out)]" data-budget-fixed-remove>{s("remove")}</button>}
  </Sheet>;
}

/** Fixed expenses: the month's total, what is still to pay, a timeline of the month, the money really free. */
export function FixedView({ settings, accounts, movements, plan, serverToday }: { settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan: PlanData; serverToday: string }) {
  const { t, language } = useLanguage();
  const f = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.fixed.${key}`, vars);
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const month = today.slice(0, 7);
  const [sheet, setSheet] = useState<IncomeTemplate | "new" | null>(null);
  const [paying, setPaying] = useState<IncomeTemplate | null>(null);
  const data = useMemo(() => fixedOfMonth(plan.fixed, movements, accounts, month, today, settings.currency, settings.rates), [plan.fixed, movements, accounts, month, today, settings]);
  const balanceById = useMemo(() => computeBalances(accounts, movements), [accounts, movements]);
  const free = freeToSpend(accounts, balanceById, data.left, settings.currency, settings.rates);
  const money = (value: number, decimals = false) => formatMoney(value, settings.currency, language, { decimals });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const paidShare = data.total > 0 ? data.paid / data.total : 0;
  const reservedShare = free.available > 0 ? Math.min(1, data.left / free.available) : 1;
  const perYear = fixedPerYear(data);

  const statusLabel = (item: FixedItem) => item.status === "upcoming" && item.date ? f("status.upcoming", { day: Number(item.date.slice(8, 10)) }) : f(`status.${item.status}`);

  return <div className="budget-page mx-auto max-w-xl space-y-4" data-budget-fixed>
    <MoreHeader title={f("title")} subtitle={f("subtitle")} right={<span className="flex items-center gap-2">
      <EyeButton hidden={hidden} onToggle={toggleHidden} />
      <button type="button" disabled={!accounts.length} onClick={() => setSheet("new")} aria-label={f("sheet.newTitle")} className="bk-press grid h-11 w-11 place-items-center rounded-full bg-foreground text-background disabled:opacity-50" data-budget-fixed-new>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </span>} />

    {data.count === 0
      ? <section className="bk-in rounded-[24px] border border-dashed border-border bg-surface p-6 text-center" style={{ ["--i" as string]: 1 } as CSSProperties} data-budget-fixed-empty>
          <span className="bk-pop-in mx-auto mb-3 grid h-16 w-16 place-items-center rounded-[22px] bg-[#facc15]/15 text-[var(--bk-warn)]" aria-hidden>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="M9 7h6M9 11h6M9 15h3" /></svg>
          </span>
          <h2 className="text-lg font-bold">{f("none")}</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-foreground-muted">{f("noneHint")}</p>
          <button type="button" disabled={!accounts.length} onClick={() => setSheet("new")} className="bk-press mt-4 inline-flex min-h-12 items-center justify-center rounded-2xl px-5 text-sm font-extrabold text-[#1a1405] disabled:opacity-50" style={{ background: "linear-gradient(135deg, #fde047, #f59e0b)" }}>+ {f("sheet.newTitle")}</button>
        </section>
      : <>
        <section className="bk-in relative overflow-hidden rounded-[24px] border border-[#facc15]/30 p-[18px]" style={{ ["--i" as string]: 1, background: "radial-gradient(120% 90% at 100% 0%, rgba(250,204,21,.16), transparent 60%), var(--surface)" } as CSSProperties} data-budget-fixed-summary>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] text-foreground-muted">{f("month")}</p>
              <Amount hidden={hidden} className="mt-0.5 block whitespace-nowrap text-[32px] font-bold leading-tight tracking-tight">
                <Odometer text={formatMoney(data.total, settings.currency, language, { decimals: false, symbol: false })} /><span className="text-[15px] font-semibold text-foreground-muted"> {settings.currency}</span>
              </Amount>
            </div>
            <span className="bk-pop-in mt-1 shrink-0 rounded-full bg-[#34d399]/15 px-3 py-1 text-xs font-bold bk-in-text" data-budget-fixed-count>{f("paidOf", { paid: data.paidCount, count: data.count })}</span>
          </div>
          <span className="mt-3 block h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]" aria-hidden>
            <span className="bk-grow block h-full rounded-full" style={{ width: `${Math.max(paidShare * 100, paidShare > 0 ? 4 : 0)}%`, background: "linear-gradient(90deg, #34d399, #10b981)" }} />
          </span>
          <p className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 text-sm"><span className="text-foreground-muted">{f("left")}</span>
            <Amount hidden={hidden} className="font-extrabold bk-warn-text">{money(data.left)}</Amount><span className="text-foreground-muted">{f("reserved")}</span></p>
        </section>

        <section className="bk-in rounded-[22px] border border-border bg-surface p-4" style={{ ["--i" as string]: 2 } as CSSProperties} aria-labelledby="budget-free" data-budget-fixed-free>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="budget-free" className="text-[15px] font-bold">{f("free")}</h2>
            <Amount hidden={hidden} className={`text-xl font-extrabold ${free.free < 0 ? "bk-out-text" : "bk-in-text"}`}>{money(free.free)}</Amount>
          </div>
          <span className="mt-3 flex h-3 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]" aria-hidden>
            <span className="bk-grow h-full" style={{ width: `${reservedShare * 100}%`, background: "repeating-linear-gradient(-45deg, #f59e0b 0 6px, #fbbf24 6px 12px)" }} />
            <span className="bk-grow h-full" style={{ ["--i" as string]: 2, width: `${(1 - reservedShare) * 100}%`, background: "linear-gradient(90deg, #34d399, #10b981)" } as CSSProperties} />
          </span>
          <div className="mt-2 flex justify-between gap-3 text-xs text-foreground-muted">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f59e0b]" aria-hidden />{f("reservedBar")} · <Amount hidden={hidden}>{money(data.left)}</Amount></span>
            <span>{f("available")} · <Amount hidden={hidden}>{money(free.available)}</Amount></span>
          </div>
          <p className="mt-2 text-xs leading-snug text-foreground-muted">{f("freeHint")}</p>
        </section>

        <section className="bk-in rounded-[22px] border border-border bg-surface px-3 py-3" style={{ ["--i" as string]: 3 } as CSSProperties} aria-labelledby="budget-fixed-timeline">
          <h2 id="budget-fixed-timeline" className={`${sectionTitle} px-1 pb-2`}>{f("timeline")}</h2>
          <ol className="relative">
            <span aria-hidden className="bk-tl-line absolute bottom-6 start-[19px] top-6 w-[2px] rounded-full bg-[color-mix(in_srgb,var(--foreground)_12%,transparent)]" />
            {data.items.map((item, index) => {
              const color = FIXED_STATUS_COLOR[item.status];
              const account = byId.get(item.template.account_id);
              const canPay = item.status !== "paid" && accounts.length > 0;
              return <li key={item.template.id} className="bk-in relative flex items-center gap-3 py-1.5" style={{ ["--i" as string]: index + 4 } as CSSProperties} data-budget-fixed-row={item.template.id} data-status={item.status}>
                <span className={`bk-tl-dot relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 bg-surface ${item.status === "late" ? "bk-late" : ""}`} style={{ ["--i" as string]: index, borderColor: color } as CSSProperties} aria-hidden>
                  {item.status === "paid"
                    ? <svg className="bk-paid-in" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    : <span className="text-[13px] font-black tabular-nums" style={{ color: FIXED_STATUS_TEXT[item.status] }}>{item.date ? Number(item.date.slice(8, 10)) : "·"}</span>}
                </span>
                <button type="button" onClick={() => setSheet(item.template)} className={`flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-2 text-start transition hover:bg-surface-muted ${item.status === "due" ? "bk-due-glow" : ""}`} data-budget-fixed-edit={item.template.id}>
                  <span className="hidden shrink-0 min-[420px]:block"><CategoryIcon category={item.template.category} size={36} /></span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[15px] font-bold ${item.status === "paid" ? "text-foreground-muted line-through decoration-[#34d399]/70 decoration-2" : ""}`}>{item.template.name}</span>
                    <span className="block truncate text-xs text-foreground-muted">
                      <span className="font-semibold" style={{ color: item.status === "upcoming" || item.status === "nodate" ? undefined : FIXED_STATUS_TEXT[item.status] }}>{statusLabel(item)}</span>
                      {` · ${f(`modeShort.${item.template.mode}`)}${account ? ` · ${account.name}` : ""}`}
                    </span>
                  </span>
                  <Amount hidden={hidden} className={`shrink-0 text-sm font-bold ${item.status === "paid" ? "text-foreground-muted" : ""}`}>
                    {item.paid !== null ? formatMoney(-item.paid, account?.currency ?? settings.currency, language, { decimals: false }) : item.template.amount !== null ? formatMoney(-item.template.amount, account?.currency ?? settings.currency, language, { decimals: false }) : f("variable")}
                  </Amount>
                </button>
                {canPay && (item.status === "due" || item.status === "late") && <button type="button" onClick={() => setPaying(item.template)} className="bk-press min-h-10 shrink-0 rounded-xl px-3 text-[13px] font-extrabold text-[#1a1405]" style={{ background: "linear-gradient(135deg, #fde047, #f59e0b)" }} data-budget-fixed-pay={item.template.id}>{f("pay")}</button>}
                {canPay && item.status !== "due" && item.status !== "late" && <button type="button" onClick={() => setPaying(item.template)} aria-label={`${f("pay")} · ${item.template.name}`} className="bk-press grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border text-foreground-muted" data-budget-fixed-pay={item.template.id}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </button>}
                {item.status === "paid" && <span className="w-10 shrink-0" aria-hidden />}
              </li>;
            })}
          </ol>
        </section>

        {perYear > 0 && <section className="bk-in flex gap-3 rounded-[20px] border border-[#a78bfa]/30 bg-[#a78bfa]/10 p-3.5" style={{ ["--i" as string]: 5 } as CSSProperties} data-budget-fixed-year>
          <span className="bk-shake grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#a78bfa]/20 text-[#8b5cf6]" aria-hidden>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></svg>
          </span>
          <p className="text-[13.5px] leading-snug"><Amount hidden={hidden}>{f("perYear", { value: money(perYear) })}</Amount> <span className="text-foreground-muted">{f("perYearHint")}</span></p>
        </section>}
      </>}

    {sheet && <FixedSheet template={sheet === "new" ? null : sheet} accounts={accounts} onClose={() => setSheet(null)} />}
    {paying && <PayFixedSheet template={paying} accounts={accounts} today={today} onClose={() => setPaying(null)} />}
  </div>;
}
