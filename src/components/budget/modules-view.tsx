"use client";

import { useEffect, useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { saveBudgetSettings } from "@/lib/actions/budget";
import { useOnline } from "@/lib/offline/outbox";
import { CURRENCIES, type BudgetSettings, type Currency } from "@/lib/budget";

function WalletGlyph() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 7a2 2 0 0 1 2-2h12v4" /><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M16 13.5h2" />
  </svg>;
}

/** The activation sheet: what Budget does with the person's data, and the main currency. */
function ActivateSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t } = useLanguage();
  const s = (key: string) => t(`budget.modules.${key}`);
  const toast = useToast();
  const online = useOnline();
  const [currency, setCurrency] = useState<Currency>("MAD");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  const activate = () => startTransition(async () => {
    try {
      const result = await saveBudgetSettings({ enabled: true, currency });
      if (result.error) { toast.error(result.error === "schema" ? s("schema") : s("error")); return; }
      toast.success(s("enabled"));
      onDone();
    } catch {
      toast.error(s("error"));
    }
  });

  const points = [
    { key: "point1", path: "M4 10h16M6 10V7l6-3 6 3v3M6 10v8M18 10v8M10 14v4M14 14v4M4 20h16" },
    { key: "point2", path: "M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z" },
    { key: "point3", path: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0" },
  ];

  return <>
    <button type="button" aria-label={s("cancel")} onClick={onClose} className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px]" />
    <section role="dialog" aria-modal="true" aria-labelledby="budget-activate-title" className="budget-sheet" data-budget-activate>
      <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-[var(--sh-grab)]" />
      <div className="flex items-center gap-3">
        <span className="bk-indigo grid h-12 w-12 place-items-center rounded-2xl text-white"><WalletGlyph /></span>
        <h2 id="budget-activate-title" className="text-[22px] font-extrabold text-[var(--sh-ink)]">{s("sheetTitle")}</h2>
      </div>
      <ul className="space-y-3">
        {points.map(({ key, path }, index) => <li key={key} className="bk-in flex items-start gap-3 rounded-2xl bg-[var(--sh-soft)] p-3.5" style={{ ["--i" as string]: index } as CSSProperties}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-0.5 shrink-0"><path d={path} /></svg>
          <span className="text-sm leading-relaxed text-[var(--sh-ink2)]">{s(key)}</span>
        </li>)}
      </ul>
      <fieldset>
        <legend className="mb-2 text-xs font-bold tracking-[.04em] text-[var(--sh-mut)]">{s("mainCurrency")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {CURRENCIES.map((code) => <button key={code} type="button" aria-pressed={currency === code} onClick={() => setCurrency(code)} className="budget-chip min-h-11" data-budget-main-currency={code}>{t(`budget.currencies.${code}`)}</button>)}
        </div>
      </fieldset>
      {!online && <p className="text-center text-xs text-[var(--bk-warn)]">{t("budget.offline")}</p>}
      <button type="button" onClick={activate} disabled={pending || !online} className="min-h-14 rounded-[18px] text-base font-extrabold text-white transition active:scale-[.98] disabled:opacity-50" style={{ background: "linear-gradient(135deg, #6366f1, #4338ca)" }} data-budget-activate-confirm>
        {pending ? s("activating") : s("activate")}
      </button>
      <button type="button" onClick={onClose} className="-mt-2 min-h-11 text-sm font-semibold text-[var(--sh-mut)]">{s("cancel")}</button>
    </section>
  </>;
}

/** Profile > My modules: Budget can be turned on and off; its currency and exchange rates live here. */
export function ModulesView({ settings, available }: { settings: BudgetSettings; available: boolean }) {
  const { t } = useLanguage();
  const s = (key: string) => t(`budget.modules.${key}`);
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const [sheet, setSheet] = useState(false);
  const [eur, setEur] = useState(String(settings.rates.EUR));
  const [usd, setUsd] = useState(String(settings.rates.USD));
  const [pending, startTransition] = useTransition();

  const run = (input: Parameters<typeof saveBudgetSettings>[0], success: string) => startTransition(async () => {
    try {
      const result = await saveBudgetSettings(input);
      if (result.error) toast.error(result.error === "schema" ? s("schema") : s("error")); else toast.success(success);
    } catch {
      toast.error(s("error"));
    }
  });
  const toggle = () => {
    if (!settings.enabled) { setSheet(true); return; }
    if (window.confirm(s("disableConfirm"))) run({ enabled: false }, s("disabled"));
  };
  const rate = (text: string) => Number(text.replace(",", "."));
  const ratesValid = [eur, usd].every((text) => rate(text) > 0 && rate(text) < 10_000);

  return <div className="space-y-4">
    <p className="text-sm text-foreground-muted">{s("intro")}</p>
    {!available && <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-foreground-muted" data-budget-schema>{s("schema")}</p>}

    <section className="overflow-hidden rounded-[24px] border border-border bg-surface" data-budget-module>
      <div className="flex items-center gap-3 p-4">
        <span className="bk-indigo grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white"><WalletGlyph /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{s("budgetName")}</p>
          <p className="text-xs text-foreground-muted">{s("budgetDesc")}</p>
        </div>
        <button type="button" role="switch" aria-checked={settings.enabled} aria-label={s("budgetName")} disabled={!available || pending || !online} onClick={toggle} className="bk-switch disabled:opacity-50" data-budget-switch />
      </div>
      <p className="border-t border-border px-4 py-2.5 text-xs font-semibold" style={{ color: settings.enabled ? "var(--bk-in)" : "var(--foreground-muted)" }}>{s(settings.enabled ? "on" : "off")}</p>

      {settings.enabled && <div className="space-y-4 border-t border-border p-4">
        <Link href="/budget" className="flex min-h-12 items-center justify-center rounded-2xl bg-accent text-sm font-bold text-on-accent" data-budget-open>{s("open")}</Link>

        <fieldset>
          <legend className="mb-2 text-xs font-bold uppercase tracking-[.08em] text-foreground-muted">{s("mainCurrency")}</legend>
          <div className="grid grid-cols-3 gap-2">
            {CURRENCIES.map((code) => <button key={code} type="button" aria-pressed={settings.currency === code} disabled={pending || !online} onClick={() => run({ currency: code }, s("currencySaved"))}
              className={`min-h-11 rounded-2xl border px-2 text-sm font-semibold transition ${settings.currency === code ? "border-accent bg-accent-soft" : "border-border text-foreground-muted"}`}>{t(`budget.currencies.${code}`)}</button>)}
          </div>
        </fieldset>

        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); if (ratesValid) run({ rates: { EUR: rate(eur), USD: rate(usd) } }, s("ratesSaved")); }}>
          <p className="text-xs font-bold uppercase tracking-[.08em] text-foreground-muted">{s("rates")}</p>
          <p className="text-xs text-foreground-muted">{s("ratesHint")}</p>
          <div className="grid grid-cols-2 gap-2">
            {([["rateEur", eur, setEur], ["rateUsd", usd, setUsd]] as const).map(([key, value, set]) => <label key={key} className="flex min-h-12 items-center gap-2 rounded-2xl border border-border px-3">
              <span className="shrink-0 text-sm text-foreground-muted">{s(key)}</span>
              <input inputMode="decimal" value={value} onChange={(event) => set(event.target.value)} className="min-w-0 flex-1 bg-transparent text-base font-bold outline-none" aria-invalid={!(rate(value) > 0)} data-budget-rate-input={key} />
              <span className="text-xs text-foreground-muted">MAD</span>
            </label>)}
          </div>
          <button type="submit" disabled={pending || !online || !ratesValid} className="min-h-11 w-full rounded-2xl border border-border text-sm font-semibold disabled:opacity-50">{s("saveRates")}</button>
        </form>
      </div>}
    </section>

    <p className="px-1 text-xs text-foreground-muted">{t("budget.privacy")}</p>
    {sheet && <ActivateSheet onClose={() => setSheet(false)} onDone={() => { setSheet(false); router.push("/budget"); }} />}
  </div>;
}
