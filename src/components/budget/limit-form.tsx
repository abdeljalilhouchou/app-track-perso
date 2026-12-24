"use client";

import { useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { CategoryIcon } from "@/components/budget/plan-ui";
import { deleteLimit, saveLimit } from "@/lib/actions/budget-plan";
import { useOnline } from "@/lib/offline/outbox";
import { EXPENSE_CATEGORIES, formatMoney, parseAmount, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { ALERT_LEVELS, shiftMonth, spentByCategory, type AlertLevel, type Limit } from "@/lib/budget-plan";
import { Icon } from "@/components/ui/icon";

/** Sets (or changes) the monthly budget of one spending category, with how it should warn. */
export function LimitForm({ limit, taken, initialCategory, settings, accounts, movements, today }: {
  limit: Limit | null; taken: string[]; initialCategory: string | null; settings: BudgetSettings; accounts: Account[]; movements: Movement[]; today: string;
}) {
  const { t, language } = useLanguage();
  const l = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.limit.${key}`, vars);
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const free = EXPENSE_CATEGORIES.filter((item) => !taken.includes(item) || item === limit?.category);
  const [category, setCategory] = useState(limit?.category ?? (initialCategory && free.includes(initialCategory as never) ? initialCategory : free[0] ?? "other"));
  const [amountText, setAmountText] = useState(limit ? String(limit.amount).replace(".", ",") : "");
  const [onExceed, setOnExceed] = useState<"warn" | "ask">(limit?.on_exceed ?? "warn");
  const [levels, setLevels] = useState<AlertLevel[]>(limit?.alert_at ?? [80, 100]);
  const [pace, setPace] = useState(limit?.pace_alert ?? true);
  const [carry, setCarry] = useState(limit?.carry_over ?? false);
  const [pending, startTransition] = useTransition();
  const amount = parseAmount(amountText);
  const name = t(`budget.categories.${category}`);

  // The last three full months in this category, to choose a realistic amount.
  const month = today.slice(0, 7);
  const history = [3, 2, 1].map((back) => spentByCategory(movements, accounts, shiftMonth(month, -back), settings.currency, settings.rates)[category] ?? 0);
  const money = (value: number) => formatMoney(value, settings.currency, language, { decimals: false, symbol: false });

  const save = () => startTransition(async () => {
    try {
      const result = await saveLimit({ category, amount: amountText, on_exceed: onExceed, alert_at: levels, pace_alert: pace, carry_over: carry });
      if (result.error) { toast.error(t(result.error === "schema" ? "budgetPlan.schema" : result.error === "validation" ? "budgetPlan.invalid" : "budgetPlan.error")); return; }
      toast.success(l("saved"));
      router.push(`/budget/budgets/${category}`);
    } catch { toast.error(t("budgetPlan.error")); }
  });
  const remove = () => {
    if (!limit || !window.confirm(l("removeConfirm", { name }))) return;
    startTransition(async () => {
      const result = await deleteLimit(limit.category);
      if (result.error) { toast.error(t("budgetPlan.error")); return; }
      toast.success(l("removed"));
      router.push("/budget/mois");
    });
  };

  const label = "text-xs font-bold uppercase tracking-[.08em] text-foreground-muted";
  const choice = (active: boolean) => `bk-chosen flex w-full items-start gap-3 rounded-2xl border p-3.5 text-start transition ${active ? "border-accent bg-accent-soft" : "border-border bg-surface"}`;
  const toggle = (on: boolean, set: (value: boolean) => void, title: string, hint: string, data: string) => <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 text-start" data-budget-toggle={data}>
    <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{title}</span><span className="block text-xs text-foreground-muted">{hint}</span></span>
    <span className="bk-switch" aria-checked={on} aria-hidden />
  </button>;

  return <div className="budget-page mx-auto max-w-xl space-y-6" data-budget-limit-form>
    <div>
      <Link href={limit ? `/budget/budgets/${limit.category}` : "/budget/mois"} className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent"><Icon name="caret-left" inline className="rtl:rotate-180" />{t("budgetPlan.month.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{limit ? l("editTitle", { name }) : l("newTitle")}</h1>
    </div>

    {!limit && <fieldset className="bk-in space-y-2" style={{ ["--i" as string]: 0 } as CSSProperties}><legend className={label}>{l("category")}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {EXPENSE_CATEGORIES.map((item) => { const used = taken.includes(item); return <button key={item} type="button" disabled={used} aria-pressed={category === item} onClick={() => setCategory(item)}
          className={`bk-chosen flex min-h-12 items-center gap-2 rounded-2xl border px-2.5 text-start text-sm font-semibold transition disabled:opacity-40 ${category === item ? "border-accent bg-accent-soft" : "border-border bg-surface"}`} data-budget-limit-category={item}>
          <CategoryIcon category={item} size={30} /><span className="min-w-0"><span className="block truncate">{t(`budget.categories.${item}`)}</span>{used && <span className="block text-[10.5px] font-medium text-foreground-muted">{l("taken")}</span>}</span>
        </button>; })}
      </div>
    </fieldset>}

    <label className="bk-in block space-y-2" style={{ ["--i" as string]: 1 } as CSSProperties}><span className={label}>{l("amount")}</span>
      <span className="flex items-baseline gap-2 rounded-[22px] border border-border bg-surface px-4 py-3">
        <input inputMode="decimal" value={amountText} onChange={(event) => setAmountText(event.target.value)} placeholder="1 500" aria-invalid={amountText !== "" && amount === null}
          className="min-w-0 flex-1 bg-transparent text-[34px] font-extrabold tracking-tight outline-none" data-budget-limit-amount />
        <span className="text-sm font-bold text-foreground-muted">{settings.currency}</span>
      </span>
      <span className="block text-xs text-foreground-muted" data-budget-limit-history>{history.some((value) => value > 0) ? l("history", { values: `${history.map(money).join(" · ")} ${settings.currency}` }) : l("noHistory")}</span>
    </label>

    <fieldset className="bk-in space-y-2" style={{ ["--i" as string]: 2 } as CSSProperties}><legend className={label}>{l("exceed")}</legend>
      {(["warn", "ask"] as const).map((item) => <button key={item} type="button" aria-pressed={onExceed === item} onClick={() => setOnExceed(item)} className={choice(onExceed === item)} data-budget-exceed={item}>
        <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${onExceed === item ? "border-accent" : "border-border"}`} aria-hidden>{onExceed === item && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}</span>
        <span><span className="block text-[14.5px] font-semibold">{l(item)}</span><span className="block text-xs text-foreground-muted">{l(`${item}Hint`)}</span></span>
      </button>)}
    </fieldset>

    <fieldset className="bk-in space-y-2" style={{ ["--i" as string]: 3 } as CSSProperties}><legend className={label}>{l("alertAt")}</legend>
      <div className="grid grid-cols-3 gap-2">
        {ALERT_LEVELS.map((level) => { const on = levels.includes(level); return <button key={level} type="button" aria-pressed={on} onClick={() => setLevels((current) => on ? current.filter((item) => item !== level) : [...current, level].sort((a, b) => a - b))}
          className={`bk-chosen min-h-11 rounded-2xl border text-sm font-bold transition ${on ? "border-accent bg-accent-soft" : "border-border bg-surface text-foreground-muted"}`} data-budget-level={level}>{level} %</button>; })}
      </div>
    </fieldset>

    <div className="bk-in space-y-2" style={{ ["--i" as string]: 4 } as CSSProperties}>
      {toggle(pace, setPace, l("pace"), l("paceHint"), "pace")}
      {toggle(carry, setCarry, l("carry"), l("carryHint"), "carry")}
    </div>

    {!online && <p className="text-sm text-[#d97706]">{t("budget.offline")}</p>}
    <button type="button" onClick={save} disabled={pending || amount === null || !online} className="min-h-14 w-full rounded-[18px] bg-accent text-base font-extrabold text-on-accent transition active:scale-[.98] disabled:opacity-50" data-budget-limit-save>
      {pending ? l("saving") : limit ? l("save") : l("create", { name })}
    </button>
    {limit && <button type="button" onClick={remove} disabled={pending || !online} className="min-h-12 w-full rounded-2xl border border-border text-sm font-semibold text-[var(--bk-out)] disabled:opacity-50" data-budget-limit-delete>{l("remove")}</button>}
  </div>;
}
