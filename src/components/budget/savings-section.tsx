"use client";

import { useEffect, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount } from "@/components/budget/bank-card";
import { useMonthLabel } from "@/components/budget/plan-ui";
import { deleteGoal, deletePlan, saveGoal, savePlan } from "@/lib/actions/budget-plan";
import { useOnline } from "@/lib/offline/outbox";
import { formatMoney, parseAmount, type Account } from "@/lib/budget";
import { goalState, planProgress, type Goal, type SavingsPlan } from "@/lib/budget-plan";
import { Icon } from "@/components/ui/icon";

/** A small sheet shared by the plan and goal forms. */
function Sheet({ title, onClose, children, data }: { title: string; onClose: () => void; children: ReactNode; data: string }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);
  return <>
    <button type="button" aria-label={t("budgetPlan.close")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby={`${data}-title`} className="budget-sheet" data-budget-form-sheet={data}>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${data}-title`} className="text-[22px] font-extrabold text-[var(--sh-ink)]">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t("budgetPlan.close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--sh-soft)] text-[var(--sh-mut)]"><Icon name="x" inline /></button>
      </div>
      {children}
    </section>
  </>;
}

function useSaver() {
  const { t } = useLanguage();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const run = (call: () => Promise<{ error: string | null }>, success: string, after: () => void) => startTransition(async () => {
    try {
      const result = await call();
      if (result.error) { toast.error(t(result.error === "schema" ? "budgetPlan.schema" : result.error === "validation" ? "budgetPlan.invalid" : "budgetPlan.error")); return; }
      toast.success(success);
      after();
    } catch { toast.error(t("budgetPlan.error")); }
  });
  return { pending, run };
}

function PlanSheet({ account, plan, today, onClose }: { account: Account; plan: SavingsPlan | null; today: string; onClose: () => void }) {
  const { t } = useLanguage();
  const s = (key: string) => t(`budgetPlan.savings.${key}`);
  const online = useOnline();
  const { pending, run } = useSaver();
  const [amount, setAmount] = useState(plan ? String(plan.amount).replace(".", ",") : "");
  const [day, setDay] = useState(String(plan?.day_of_month ?? Number(today.slice(8, 10))));
  const [start, setStart] = useState(plan?.start_on ?? today);
  const [end, setEnd] = useState(plan?.end_on ?? "");
  const valid = parseAmount(amount) !== null && Number(day) >= 1 && Number(day) <= 31 && !!start && (!end || end > start);
  return <Sheet title={s("planTitle")} onClose={onClose} data="budget-plan">
    <label className="budget-field"><span>{s("planAmount")} · {account.currency}</span>
      <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="3 000" className="budget-input text-lg font-bold" data-budget-plan-amount /></label>
    <div className="grid grid-cols-2 gap-2.5">
      <label className="budget-field"><span>{s("planDay")}</span><input type="number" min={1} max={31} value={day} onChange={(event) => setDay(event.target.value)} className="budget-input" /></label>
      <label className="budget-field"><span>{s("planStart")}</span><input type="date" value={start} onChange={(event) => setStart(event.target.value)} className="budget-input" /></label>
    </div>
    <label className="budget-field"><span>{s("planEnd")}</span><input type="date" value={end} min={start} onChange={(event) => setEnd(event.target.value)} className="budget-input" data-budget-plan-end /></label>
    <button type="button" disabled={pending || !valid || !online} onClick={() => run(() => savePlan({ accountId: account.id, amount, day, start, end }), s("planSaved"), onClose)}
      className="min-h-14 rounded-[18px] text-base font-extrabold text-white disabled:opacity-50" style={{ background: "linear-gradient(135deg, #14b88a, #0f766e)" }} data-budget-plan-save>{s("planSave")}</button>
    {plan && <button type="button" disabled={pending || !online} onClick={() => { if (window.confirm(s("planRemoveConfirm"))) run(() => deletePlan(account.id), s("planRemoved"), onClose); }} className="-mt-2 min-h-11 text-sm font-semibold text-[var(--bk-out)]">{s("planRemove")}</button>}
  </Sheet>;
}

function GoalSheet({ account, goal, onClose }: { account: Account; goal: Goal | null; onClose: () => void }) {
  const { t } = useLanguage();
  const s = (key: string, vars?: Record<string, string>) => t(`budgetPlan.savings.${key}`, vars);
  const online = useOnline();
  const { pending, run } = useSaver();
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? String(goal.target).replace(".", ",") : "");
  const [saved, setSaved] = useState(goal ? String(goal.saved).replace(".", ",") : "");
  const [due, setDue] = useState(goal?.due_on ?? "");
  const valid = name.trim().length > 0 && parseAmount(target) !== null && (saved.trim() === "" || saved.trim() === "0" || parseAmount(saved) !== null);
  return <Sheet title={s(goal ? "goalEdit" : "goalTitle")} onClose={onClose} data="budget-goal">
    <label className="budget-field"><span>{s("goalName")}</span><input maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder={s("goalNamePlaceholder")} className="budget-input" data-budget-goal-name /></label>
    <div className="grid grid-cols-2 gap-2.5">
      <label className="budget-field"><span>{s("goalTarget")}</span><input inputMode="decimal" value={target} onChange={(event) => setTarget(event.target.value)} placeholder="12 000" className="budget-input font-bold" data-budget-goal-target /></label>
      <label className="budget-field"><span>{s("goalSaved")}</span><input inputMode="decimal" value={saved} onChange={(event) => setSaved(event.target.value)} placeholder="0" className="budget-input" data-budget-goal-saved /></label>
    </div>
    <label className="budget-field"><span>{s("goalDue")}</span><input type="date" value={due} onChange={(event) => setDue(event.target.value)} className="budget-input" /></label>
    <button type="button" disabled={pending || !valid || !online} onClick={() => run(() => saveGoal({ id: goal?.id, name, target, saved, due, accountId: account.id }), s("goalSavedToast"), onClose)}
      className="min-h-14 rounded-[18px] text-base font-extrabold text-white disabled:opacity-50" style={{ background: "linear-gradient(135deg, #6366f1, #4338ca)" }} data-budget-goal-save>{s("goalSave")}</button>
    {goal && <button type="button" disabled={pending || !online} onClick={() => { if (window.confirm(s("goalRemoveConfirm", { name: goal.name }))) run(() => deleteGoal(goal.id), s("goalRemoved"), onClose); }} className="-mt-2 min-h-11 text-sm font-semibold text-[var(--bk-out)]">{s("goalRemove")}</button>}
  </Sheet>;
}

/** On a savings account's page: its plan (amount, day, end) and its goals. */
export function SavingsSection({ account, balance, plan, goals, today, hidden, onPutAside, onWithdraw }: {
  account: Account; balance: number; plan: SavingsPlan | null; goals: Goal[]; today: string; hidden: boolean; onPutAside: () => void; onWithdraw: () => void;
}) {
  const { t, language } = useLanguage();
  const s = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.savings.${key}`, vars);
  const label = useMonthLabel();
  const [sheet, setSheet] = useState<"plan" | Goal | "goal" | null>(null);
  const money = (value: number) => hidden ? "•••" : formatMoney(value, account.currency, language, { decimals: false });
  const progress = plan ? planProgress(plan, today, balance) : null;
  const sectionTitle = "text-xs font-bold uppercase tracking-[.1em] text-foreground-muted";

  return <div className="space-y-5" data-budget-savings={account.id}>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={onPutAside} className="bk-press min-h-12 rounded-2xl text-sm font-bold text-white" style={{ background: "linear-gradient(135deg, #14b88a, #0f766e)" }} data-budget-put-aside>{s("putAside")}</button>
      <button type="button" onClick={onWithdraw} className="bk-press min-h-12 rounded-2xl border border-border bg-surface text-sm font-bold" data-budget-withdraw>{s("withdraw")}</button>
    </div>

    <section className="rounded-[22px] border border-border bg-surface p-4" aria-labelledby="budget-plan-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="budget-plan-title" className={sectionTitle}>{s("plan")}</h2>
        <button type="button" onClick={() => setSheet("plan")} className="min-h-9 rounded-full bg-accent-soft px-3 text-xs font-bold text-accent" data-budget-plan-edit>{plan ? s("editPlan") : s("setPlan")}</button>
      </div>
      {plan && progress ? <div className="mt-3 space-y-3" data-budget-plan>
        <p className="text-[15px]"><b>{s("planLine", { amount: money(plan.amount), day: plan.day_of_month })}</b> <span className="text-foreground-muted">{plan.end_on ? s("until", { date: label.day(plan.end_on) }) : s("noEnd")}</span></p>
        {progress.total !== null && <>
          <span className="block h-2.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden><span className="bk-grow block h-full rounded-full bg-[#34d399]" style={{ width: `${Math.min(100, (progress.done / Math.max(1, progress.total)) * 100)}%` }} /></span>
          <p className="flex justify-between text-xs text-foreground-muted"><span>{label.short(plan.start_on.slice(0, 7))}</span><span>{s("payments", { done: progress.done, total: progress.total })}</span><span>{plan.end_on ? label.short(plan.end_on.slice(0, 7)) : ""}</span></p>
        </>}
        {progress.total === null && <p className="text-xs text-foreground-muted">{s("paymentsOpen", { done: progress.done })}</p>}
        <div className="grid grid-cols-2 gap-2.5">
          {progress.next && <div className="rounded-2xl bg-surface-muted p-3"><p className="text-xs text-foreground-muted">{s("nextLabel")}</p><p className="text-sm font-bold">{label.day(progress.next)}</p></div>}
          {progress.finalAmount !== null && plan.end_on && <div className="rounded-2xl bg-surface-muted p-3"><p className="text-xs text-foreground-muted">{label.day(plan.end_on)}</p><Amount hidden={hidden} className="text-sm font-bold">{formatMoney(progress.finalAmount, account.currency, language, { decimals: false })}</Amount></div>}
        </div>
      </div> : <p className="mt-2 text-sm text-foreground-muted">{s("noPlan")}</p>}
    </section>

    <section className="rounded-[22px] border border-border bg-surface p-4" aria-labelledby="budget-goals-title">
      <div className="flex items-center justify-between gap-2">
        <h2 id="budget-goals-title" className={sectionTitle}>{s("goals")}</h2>
        <button type="button" onClick={() => setSheet("goal")} className="min-h-9 rounded-full bg-accent-soft px-3 text-xs font-bold text-accent" data-budget-goal-add>{s("addGoal")}</button>
      </div>
      {goals.length === 0 && <p className="mt-2 text-sm text-foreground-muted">{s("noGoals")}</p>}
      <ul className="mt-2 space-y-1">
        {goals.map((goal, index) => { const state = goalState(goal, today); return <li key={goal.id}>
          <button type="button" onClick={() => setSheet(goal)} className="bk-in w-full rounded-2xl px-1 py-2.5 text-start transition hover:bg-surface-muted" style={{ ["--i" as string]: index } as CSSProperties} data-budget-goal={goal.id}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0"><span className="flex items-center gap-1.5 truncate text-[15px] font-semibold">{goal.name}{state.left === 0 && <span className="bk-pop-in grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#34d399] text-[11px] text-white" aria-hidden data-budget-goal-reached><Icon name="check" inline /></span>}</span>
                <span className="block text-xs text-foreground-muted">{goal.due_on ? `${label.short(goal.due_on.slice(0, 7))} ${goal.due_on.slice(0, 4)} · ${state.left === 0 ? s("reached") : state.onTrack ? `${s("onTrack")} · ${s("perMonth", { value: money(state.perMonth ?? 0) })}` : s("late")}` : `${s("noDate")}${state.left === 0 ? ` · ${s("reached")}` : ""}`}</span></span>
              <Amount hidden={hidden} className="shrink-0 text-sm text-foreground-muted"><b className="text-foreground">{formatMoney(goal.saved, account.currency, language, { decimals: false, symbol: false })}</b> / {formatMoney(goal.target, account.currency, language, { decimals: false, symbol: false })}</Amount>
            </span>
            <span className="mt-2 block h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden><span className={`bk-grow block h-full rounded-full ${state.left === 0 ? "bk-shine-bar" : ""}`} style={{ width: `${state.share * 100}%`, background: state.left === 0 ? "#34d399" : "#818cf8", ["--i" as string]: index } as CSSProperties} /></span>
          </button>
        </li>; })}
      </ul>
    </section>

    {sheet === "plan" && <PlanSheet account={account} plan={plan} today={today} onClose={() => setSheet(null)} />}
    {sheet !== null && sheet !== "plan" && <GoalSheet account={account} goal={sheet === "goal" ? null : sheet} onClose={() => setSheet(null)} />}
  </div>;
}
