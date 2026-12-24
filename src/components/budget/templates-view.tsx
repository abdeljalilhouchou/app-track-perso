"use client";

import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { CategoryIcon } from "@/components/budget/plan-ui";
import { deleteTemplate, saveTemplate } from "@/lib/actions/budget-plan";
import { useOnline } from "@/lib/offline/outbox";
import { formatMoney, INCOME_CATEGORIES, parseAmount, SYMBOL, type Account } from "@/lib/budget";
import { TEMPLATE_MODES, type IncomeTemplate, type TemplateMode } from "@/lib/budget-plan";
import { Icon } from "@/components/ui/icon";

function TemplateSheet({ template, accounts, onClose }: { template: IncomeTemplate | null; accounts: Account[]; onClose: () => void }) {
  const { t } = useLanguage();
  const m = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.template.${key}`, vars);
  const toast = useToast();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState(template?.category ?? "salary");
  const [fixed, setFixed] = useState(template ? template.amount !== null : true);
  const [amount, setAmount] = useState(template?.amount ? String(template.amount).replace(".", ",") : "");
  const [accountId, setAccountId] = useState(template?.account_id ?? (accounts.find((item) => item.kind === "current") ?? accounts[0])?.id ?? "");
  const [day, setDay] = useState(template?.day_of_month ? String(template.day_of_month) : "1");
  const [hasDay, setHasDay] = useState(template ? template.day_of_month !== null : true);
  const [mode, setMode] = useState<TemplateMode>(template?.mode ?? "remind");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  // An automatic income needs an amount and a day; a reminder needs a day.
  const modeAllowed = (item: TemplateMode) => item === "keep" || (hasDay && (item === "remind" || fixed));
  const chosenMode = modeAllowed(mode) ? mode : "keep";
  const valid = name.trim().length > 0 && !!accountId && (!fixed || parseAmount(amount) !== null);
  const account = accounts.find((item) => item.id === accountId);

  const save = () => startTransition(async () => {
    try {
      const result = await saveTemplate({ id: template?.id, name, icon: category, category, amount: fixed ? amount : "", accountId, day: hasDay ? day : "", mode: chosenMode });
      if (result.error) { toast.error(t(result.error === "schema" ? "budgetPlan.schema" : result.error === "validation" ? "budgetPlan.invalid" : "budgetPlan.error")); return; }
      toast.success(m("saved"));
      onClose();
    } catch { toast.error(t("budgetPlan.error")); }
  });
  const remove = () => {
    if (!template || !window.confirm(m("removeConfirm", { name: template.name }))) return;
    startTransition(async () => {
      const result = await deleteTemplate(template.id);
      if (result.error) { toast.error(t("budgetPlan.error")); return; }
      toast.success(m("removed"));
      onClose();
    });
  };
  const legend = "mb-2 text-xs font-bold tracking-[.04em] text-[var(--sh-mut)]";

  return <>
    <button type="button" aria-label={t("budgetPlan.close")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby="budget-template-title" className="budget-sheet" data-budget-template-sheet>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 id="budget-template-title" className="text-[22px] font-extrabold text-[var(--sh-ink)]">{m(template ? "editTitle" : "newTitle")}</h2>
        <button type="button" onClick={onClose} aria-label={t("budgetPlan.close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--sh-soft)] text-[var(--sh-mut)]"><Icon name="x" inline /></button>
      </div>

      <label className="budget-field"><span>{m("name")}</span><input maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder={m("namePlaceholder")} className="budget-input" data-budget-template-name /></label>

      <fieldset><legend className={legend}>{m("icon")}</legend>
        <div className="flex flex-wrap gap-1.5">{INCOME_CATEGORIES.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className="budget-chip bk-chosen flex items-center gap-1.5" style={{ ["--chip" as string]: "#34d399" } as CSSProperties}>
          <CategoryIcon category={item} size={22} />{t(`budget.categories.${item}`)}</button>)}</div>
      </fieldset>

      <fieldset><legend className={legend}>{m("amount")}</legend>
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--sh-field)] p-1">
          {[true, false].map((value) => <button key={String(value)} type="button" aria-pressed={fixed === value} onClick={() => setFixed(value)} className="min-h-10 rounded-xl text-sm font-bold transition" style={fixed === value ? { background: "linear-gradient(135deg, #4ade80, #059669)", color: "#fff" } : { color: "#a1a1b5" }} data-budget-template-fixed={String(value)}>{m(value ? "fixedLabel" : "freeLabel")}</button>)}
        </div>
      </fieldset>
      {fixed && <label className="budget-field"><span>{m("usual")} · {account ? SYMBOL[account.currency] : ""}</span><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="12 500" className="budget-input text-lg font-bold" data-budget-template-amount /></label>}

      <fieldset><legend className={legend}>{m("account")}</legend>
        <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{accounts.map((item) => <button key={item.id} type="button" aria-pressed={accountId === item.id} onClick={() => setAccountId(item.id)} className="budget-chip flex shrink-0 items-center gap-2" style={{ ["--chip" as string]: "#34d399" } as CSSProperties}>
          <span className={`bk-${item.style} h-3.5 w-5 rounded-[4px]`} aria-hidden />{item.name}</button>)}</div>
      </fieldset>

      <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
        <label className="budget-field"><span>{m("day")}</span>
          <input type="number" min={1} max={31} disabled={!hasDay} value={day} onChange={(event) => setDay(event.target.value)} className="budget-input disabled:opacity-40" aria-describedby="budget-template-day" data-budget-template-day />
          <span id="budget-template-day" className="text-[11px] font-medium tracking-normal text-[var(--sh-mut)]">{hasDay ? m("dayValue", { day }) : m("noDay")}</span></label>
        <button type="button" aria-pressed={!hasDay} onClick={() => setHasDay((value) => !value)} className="budget-chip mb-6">{m("noDay")}</button>
      </div>

      <fieldset className="space-y-2"><legend className={legend}>{m("title")}</legend>
        {TEMPLATE_MODES.map((item) => <button key={item} type="button" disabled={!modeAllowed(item)} aria-pressed={chosenMode === item} onClick={() => setMode(item)}
          className="bk-chosen flex w-full items-start gap-3 rounded-2xl border p-3 text-start transition disabled:opacity-40" style={chosenMode === item ? { borderColor: "#34d399", background: "rgba(52,211,153,.1)" } : { borderColor: "#2b2b37" }} data-budget-template-mode={item}>
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${chosenMode === item ? "border-[#34d399]" : "border-[var(--sh-line)]"}`} aria-hidden>{chosenMode === item && <span className="h-2.5 w-2.5 rounded-full bg-[#34d399]" />}</span>
          <span><span className="block text-sm font-semibold text-[var(--sh-ink)]">{m(item)}</span><span className="block text-xs text-[var(--sh-mut)]">{m(`${item}Hint`)}</span></span>
        </button>)}
      </fieldset>

      {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
      <button type="button" onClick={save} disabled={pending || !valid || !online} className="min-h-14 rounded-[18px] text-base font-extrabold text-white disabled:opacity-50" style={{ background: "linear-gradient(135deg, #4ade80, #059669)" }} data-budget-template-save>{pending ? m("saving") : m("save")}</button>
      {template && <button type="button" onClick={remove} disabled={pending || !online} className="-mt-2 min-h-11 text-sm font-semibold text-[var(--bk-out)]">{m("remove")}</button>}
    </section>
  </>;
}

/** Income templates: salary, rent received… kept at hand, expected, or added by themselves. */
export function TemplatesView({ templates, accounts }: { templates: IncomeTemplate[]; accounts: Account[] }) {
  const { t, language } = useLanguage();
  const m = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.template.${key}`, vars);
  const [sheet, setSheet] = useState<IncomeTemplate | "new" | null>(null);
  const byId = new Map(accounts.map((account) => [account.id, account]));
  return <div className="budget-page mx-auto max-w-xl space-y-5" data-budget-templates>
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <Link href="/budget" className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent"><Icon name="caret-left" inline className="rtl:rotate-180" />{t("budget.wallet")}</Link>
        <h1 className="text-2xl font-semibold tracking-tight">{m("title")}</h1>
      </div>
      <button type="button" disabled={!accounts.length} onClick={() => setSheet("new")} className="min-h-11 shrink-0 whitespace-nowrap rounded-full bg-accent px-4 text-sm font-bold text-on-accent disabled:opacity-50" data-budget-template-new>+ {m("new")}</button>
    </div>
    {templates.length === 0
      ? <div className="rounded-[22px] border border-dashed border-border p-6 text-center"><p className="font-semibold">{m("none")}</p><p className="mt-1 text-sm text-foreground-muted">{m("noneHint")}</p></div>
      : <ul className="space-y-2">{templates.map((template, index) => { const account = byId.get(template.account_id); return <li key={template.id}>
          <button type="button" onClick={() => setSheet(template)} className="bk-in flex w-full items-center gap-3 rounded-[20px] border border-border bg-surface p-3.5 text-start transition hover:bg-surface-muted" style={{ ["--i" as string]: index } as CSSProperties} data-budget-template-row={template.id}>
            <CategoryIcon category={template.category} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold">{template.name}</span>
              <span className="block truncate text-xs text-foreground-muted">{[template.amount === null ? m("free") : formatMoney(template.amount, account?.currency ?? "MAD", language, { decimals: false }), template.day_of_month ? m("dayValue", { day: template.day_of_month }) : null, account?.name].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-foreground-muted">{m(`${template.mode}Short`)}</span>
          </button>
        </li>; })}</ul>}
    {sheet && <TemplateSheet template={sheet === "new" ? null : sheet} accounts={accounts} onClose={() => setSheet(null)} />}
  </div>;
}
