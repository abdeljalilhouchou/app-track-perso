"use client";

import { useDeferredValue, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { MovementEditor } from "@/components/budget/movement-editor";
import { MovementRow } from "@/components/budget/movement-list";
import { useMonthLabel } from "@/components/budget/plan-ui";
import { MoreHeader, Sheet, legend } from "@/components/budget/more-ui";
import { useLocalToday } from "@/lib/offline/outbox";
import { EXPENSE_CATEGORIES, formatMoney, INCOME_CATEGORIES, type Account, type BudgetSettings, type Movement, type MovementKind } from "@/lib/budget";
import { savedInMonth } from "@/lib/budget-plan";
import { EMPTY_FILTER, highlightParts, movementsCsv, parseSavedFilters, SEARCH_PERIODS, searchMovements, searchTotals, type SearchFilter, type SearchPeriod } from "@/lib/budget-more";
import { pdfPages, saveFile, statementPdf } from "@/lib/budget-export";
import type { PlanData } from "@/lib/budget-data";

const SAVED_KEY = "budget-saved-filters";
const listeners = new Set<() => void>();
const readSaved = () => { try { return localStorage.getItem(SAVED_KEY) ?? "[]"; } catch { return "[]"; } };
const subscribeSaved = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === SAVED_KEY) listener(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
};
function writeSaved(value: unknown) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(value)); } catch { /* private mode: not kept */ }
  for (const listener of listeners) listener();
}
const parseJson = (text: string) => { try { return JSON.parse(text) as unknown; } catch { return []; } };

/** The words found, highlighted with a wipe. */
function Highlight({ text, query }: { text: string; query: string }) {
  return <>{highlightParts(text, query).map((part, index) => part.hit ? <mark key={index} className="bk-mark bg-transparent">{part.text}</mark> : <span key={index}>{part.text}</span>)}</>;
}

function ExportSheet({ movements, accounts, settings, filter, onClose }: { movements: Movement[]; accounts: Account[]; settings: BudgetSettings; filter: SearchFilter; onClose: () => void }) {
  const { t, language } = useLanguage();
  const e = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.export.${key}`, vars);
  const toast = useToast();
  const today = useLocalToday();
  const label = useMonthLabel();
  const [format, setFormat] = useState<"csv" | "pdf">("pdf");
  const [period, setPeriod] = useState<SearchPeriod>(filter.period === "all" ? "3m" : filter.period);
  const [working, setWorking] = useState(false);
  const categoryName = (category: string) => t(`budget.categories.${category}`);
  const rows = useMemo(() => searchMovements(movements, accounts, { ...filter, period }, today, (category) => t(`budget.categories.${category}`)), [movements, accounts, filter, period, today, t]);
  const filtered = !!(filter.query || filter.category || filter.kind || filter.accountId);
  const pages = pdfPages(rows.length);
  const totals = searchTotals(rows, accounts, settings.currency, settings.rates);
  const preview = rows.slice(0, 7);
  const months = [...new Set(rows.map((row) => row.occurred_on.slice(0, 7)))];
  const saved = months.reduce((sum, month) => sum + savedInMonth(rows, accounts, month, settings.currency, settings.rates), 0);
  const from = rows[rows.length - 1]?.occurred_on, to = rows[0]?.occurred_on;
  const periodText = from && to ? e("pdfFrom", { from: label.day(from), to: label.day(to) }) : "";

  const run = async () => {
    if (!rows.length) { toast.error(e("empty")); return; }
    setWorking(true);
    try {
      if (format === "csv") {
        const csv = movementsCsv(rows, accounts, { headers: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => e(`headers.${i}`)), kind: (kind) => t(`budgetMore.search.kinds.${kind}`), category: categoryName }, language !== "en");
        await saveFile(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${e("file")}-${today}.csv`);
      } else {
        const blob = await statementPdf(rows, accounts, settings.currency, language, { received: totals.received, spent: totals.spent, saved }, {
          title: e("pdfTitle"), period: periodText, received: e("pdfReceived"), spent: e("pdfSpent"), saved: e("pdfSaved"),
          columns: [0, 1, 2, 3].map((i) => e(`pdfColumns.${i}`)), page: (page, count) => e("pdfPage", { page, pages: count }), category: categoryName, transfer: (name) => `→ ${name}`,
        });
        await saveFile(blob, `${e("file")}-${today}.pdf`);
      }
      toast.success(e("done"));
    } catch { toast.error(e("error")); }
    finally { setWorking(false); }
  };

  return <Sheet title={e("title")} onClose={onClose} label="budget-export-title" data="budget-export-sheet">
    <div className="relative -mt-1 grid h-[178px] place-items-center overflow-hidden rounded-[22px] bg-[radial-gradient(80%_80%_at_50%_0%,rgba(129,140,248,.28),transparent_70%)]" aria-hidden>
      <div key={format} className="bk-paper w-[176px] rounded-[10px] bg-white p-3 text-[#111827] shadow-[0_30px_50px_-20px_rgba(0,0,0,.8)]">
        {format === "pdf" ? <>
          <div className="flex items-center justify-between"><span className="text-[9px] font-black">track<span className="text-[#6366f1]">.perso</span></span><span className="text-[6px] text-[#6b7280]">{e("pdfTitle")}</span></div>
          <div className="mt-1.5 grid grid-cols-3 gap-1">{[["#059669", totals.received], ["#e11d48", totals.spent], ["#6366f1", saved]].map(([color, value], index) => <span key={index} className="rounded-[4px] border px-1 py-0.5 text-[6px] font-bold" style={{ borderColor: color as string, color: color as string }}>{formatMoney(value as number, settings.currency, language, { decimals: false })}</span>)}</div>
          <div className="mt-1.5 space-y-[3px]">{preview.map((row) => <div key={row.id} className="flex justify-between border-b border-[#e5e7eb] pb-[2px] text-[5.5px]">
            <span className="truncate">{row.note || categoryName(row.category ?? "other")}</span><span style={{ color: row.kind === "income" ? "#059669" : "#be123c" }}>{formatMoney(row.kind === "income" ? row.amount : -row.amount, "MAD", language, { symbol: false, decimals: false })}</span></div>)}</div>
        </> : <div className="grid grid-cols-[1fr_1.6fr_1fr] gap-px bg-[#d1d5db] text-[6px]">
          {[e("headers.0"), e("headers.3"), e("headers.6")].map((head) => <span key={head} className="bg-[#ecfdf5] px-1 py-0.5 font-bold text-[#065f46]">{head}</span>)}
          {preview.flatMap((row) => [<span key={`${row.id}d`} className="bg-white px-1 py-0.5">{row.occurred_on.slice(5)}</span>, <span key={`${row.id}n`} className="truncate bg-white px-1 py-0.5">{row.note || categoryName(row.category ?? "other")}</span>, <span key={`${row.id}a`} className="bg-white px-1 py-0.5 text-end">{row.kind === "income" ? "" : "-"}{Math.round(row.amount)}</span>])}
        </div>}
      </div>
    </div>
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--sh-field)] p-1" role="radiogroup" aria-label={e("title")}>
      {(["csv", "pdf"] as const).map((item) => <button key={item} type="button" role="radio" aria-checked={format === item} onClick={() => setFormat(item)} className={`min-h-11 rounded-xl text-sm font-bold transition ${format === item ? "bg-[var(--sh-ink)] text-[var(--sh-on-ink)]" : "text-[var(--sh-mut)]"}`} data-budget-export-format={item}>{e(item)}</button>)}
    </div>
    <fieldset><legend className={legend}>{e("period").toUpperCase()}</legend>
      <div className="flex flex-wrap gap-1.5">{SEARCH_PERIODS.map((item) => <button key={item} type="button" aria-pressed={period === item} onClick={() => setPeriod(item)} className="budget-chip" data-budget-export-period={item}>{t(`budgetMore.search.periods.${item}`)}</button>)}</div>
    </fieldset>
    <div className="rounded-2xl bg-[var(--sh-field)] px-4 py-3">
      <p className="text-[15px] font-bold text-[var(--sh-ink)]" data-budget-export-count>{rows.length === 1 ? e("countOne", { accounts: accounts.length }) : e("count", { accounts: accounts.length, count: rows.length })}</p>
      {filtered && <p className="mt-0.5 text-xs text-[var(--bk-indigo)]">{e("filtered")}</p>}
    </div>
    <p className="flex items-start gap-2 text-xs text-[var(--sh-mut)]">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-px shrink-0"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>{e("local")}
    </p>
    <button type="button" onClick={run} disabled={working || !rows.length} className="bk-press flex min-h-14 items-center justify-center gap-2 rounded-[18px] text-base font-extrabold text-white disabled:opacity-50" style={{ background: "linear-gradient(135deg, #818cf8, #4338ca)" }} data-budget-export-go>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
      {working ? e("working") : format === "csv" ? e("goCsv") : pages === 1 ? e("goPdfOne") : e("goPdf", { pages })}
    </button>
  </Sheet>;
}

const select = "min-h-9 shrink-0 appearance-none rounded-full border border-border bg-surface px-3 pe-7 text-[12.5px] font-semibold text-foreground bg-no-repeat bg-[length:12px] bg-[position:right_10px_center] rtl:bg-[position:left_10px_center]";
const arrow = { backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239a9ab8' stroke-width='3' stroke-linecap='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")" };

/** Search through every movement: words, category, kind, period, account; the total found; export. */
export function SearchView({ settings, accounts, movements, plan }: { settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan: PlanData | null }) {
  const { t, language } = useLanguage();
  const s = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.search.${key}`, vars);
  const toast = useToast();
  const [hidden] = useHiddenAmounts();
  const today = useLocalToday();
  const label = useMonthLabel();
  const [filter, setFilter] = useState<SearchFilter>(EMPTY_FILTER);
  const [exporting, setExporting] = useState(false);
  const query = useDeferredValue(filter.query);
  const savedText = useSyncExternalStore(subscribeSaved, readSaved, () => "[]");
  const saved = useMemo(() => parseSavedFilters(parseJson(savedText)), [savedText]);
  const categoryName = (category: string) => t(`budget.categories.${category}`);
  const { category, kind, period, accountId } = filter;
  const results = useMemo(() => today ? searchMovements(movements, accounts, { query, category, kind, period, accountId }, today, (name) => t(`budget.categories.${name}`)) : [],
    [movements, accounts, query, category, kind, period, accountId, today, t]);
  const totals = searchTotals(results, accounts, settings.currency, settings.rates);
  const searching = !!(query.trim() || filter.category || filter.kind || filter.period !== "all" || filter.accountId);
  const groups = useMemo(() => {
    const out: { month: string; items: Movement[] }[] = [];
    for (const movement of results.slice(0, 200)) {
      const month = movement.occurred_on.slice(0, 7);
      const last = out[out.length - 1];
      if (last?.month === month) last.items.push(movement); else out.push({ month, items: [movement] });
    }
    return out;
  }, [results]);
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR";
  const dayLabel = (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", numberingSystem: "latn" }).format(new Date(`${iso}T12:00:00`));
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const set = (patch: Partial<SearchFilter>) => setFilter((value) => ({ ...value, ...patch }));
  const money = (value: number) => formatMoney(value, settings.currency, language, { decimals: false });

  const saveFilter = () => {
    const name = window.prompt(s("saveName"), filter.query.trim() || s("saveDefault"))?.trim();
    if (!name) return;
    writeSaved([{ ...filter, name: name.slice(0, 40) }, ...saved.filter((item) => item.name !== name)].slice(0, 12));
    toast.success(s("saved"));
  };
  const categories = filter.kind === "income" ? INCOME_CATEGORIES : filter.kind === "expense" ? EXPENSE_CATEGORIES : [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES.filter((item) => item !== "other")];

  return <div className="budget-page mx-auto max-w-xl space-y-4 pb-24" data-budget-search>
    <MoreHeader title={s("title")} subtitle={s("subtitle")} />

    <label className="bk-in relative block" style={{ ["--i" as string]: 1 } as CSSProperties}>
      <span className="sr-only">{s("title")}</span>
      <svg className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-foreground-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
      <input type="search" enterKeyHint="search" value={filter.query} onChange={(event) => set({ query: event.target.value })} placeholder={s("placeholder")} maxLength={60}
        className="min-h-[54px] w-full rounded-[20px] border border-[#818cf8]/40 bg-surface ps-11 pe-12 text-[16px] font-medium text-foreground shadow-[0_0_0_4px_rgba(129,140,248,.1)] outline-none transition focus:border-[#818cf8] focus:shadow-[0_0_0_4px_rgba(129,140,248,.22)]" data-budget-search-input />
      {filter.query && <button type="button" onClick={() => set({ query: "" })} aria-label={s("clear")} className="absolute end-2.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-surface-muted text-foreground-muted" data-budget-search-clear>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>}
    </label>

    <div className="bk-in space-y-2.5" style={{ ["--i" as string]: 2 } as CSSProperties}>
      <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border bg-surface p-1" role="radiogroup" aria-label={s("filters")}>
        {([null, "expense", "income", "transfer"] as (MovementKind | null)[]).map((kind) => <button key={kind ?? "all"} type="button" role="radio" aria-checked={filter.kind === kind}
          onClick={() => set({ kind, category: kind === "transfer" ? null : filter.category })} className={`min-h-9 rounded-xl text-[12.5px] font-bold transition ${filter.kind === kind ? "bg-foreground text-background" : "text-foreground-muted"}`} data-budget-search-kind={kind ?? "all"}>{s(`kinds.${kind ?? "all"}`)}</button>)}
      </div>
      <div className="bk-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {filter.kind !== "transfer" && <select aria-label={s("allCategories")} value={filter.category ?? ""} onChange={(event) => set({ category: event.target.value || null })} className={`${select} ${filter.category ? "border-[#818cf8] bg-[#818cf8]/15" : ""}`} style={arrow} data-budget-search-category>
          <option value="">{s("allCategories")}</option>
          {categories.map((item) => <option key={item} value={item}>{categoryName(item)}</option>)}
        </select>}
        <select aria-label={s("periods.all")} value={filter.period} onChange={(event) => set({ period: event.target.value as SearchPeriod })} className={`${select} ${filter.period !== "all" ? "border-[#818cf8] bg-[#818cf8]/15" : ""}`} style={arrow} data-budget-search-period>
          {SEARCH_PERIODS.map((item) => <option key={item} value={item}>{s(`periods.${item}`)}</option>)}
        </select>
        {accounts.length > 1 && <select aria-label={s("allAccounts")} value={filter.accountId ?? ""} onChange={(event) => set({ accountId: event.target.value || null })} className={`${select} ${filter.accountId ? "border-[#818cf8] bg-[#818cf8]/15" : ""}`} style={arrow} data-budget-search-account>
          <option value="">{s("allAccounts")}</option>
          {accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
      </div>
      {saved.length > 0 && <div className="bk-chips -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1" aria-label={s("mine")}>
        <span className="shrink-0 text-[11px] font-bold uppercase tracking-[.08em] text-foreground-muted">{s("mine")}</span>
        {saved.map((item) => <span key={item.name} className="flex shrink-0 items-center overflow-hidden rounded-full border border-[#a78bfa]/40 bg-[#a78bfa]/10">
          <button type="button" onClick={() => setFilter({ query: item.query, category: item.category, kind: item.kind, period: item.period, accountId: item.accountId && byId.has(item.accountId) ? item.accountId : null })} className="min-h-8 ps-3 pe-1.5 text-[12.5px] font-semibold" data-budget-saved-filter={item.name}>{item.name}</button>
          <button type="button" onClick={() => writeSaved(saved.filter((other) => other.name !== item.name))} aria-label={s("removeSaved", { name: item.name })} className="grid h-8 w-7 place-items-center text-foreground-muted">×</button>
        </span>)}
      </div>}
    </div>

    {searching && <section className="bk-in flex items-center justify-between gap-3 rounded-[20px] border border-border bg-surface px-4 py-3.5" style={{ ["--i" as string]: 3, background: "linear-gradient(135deg, rgba(129,140,248,.12), transparent 70%), var(--surface)" } as CSSProperties} aria-live="polite" data-budget-search-summary>
      <div className="min-w-0">
        <p className="text-[16px] font-extrabold" data-budget-search-count>{results.length === 1 ? s("one") : s("results", { count: results.length })}</p>
        <p className="truncate text-xs text-foreground-muted">{s("scope", { period: s(`periods.${filter.period}`).toLowerCase() })}</p>
      </div>
      {results.length > 0 && <div className="shrink-0 text-end">
        <Amount hidden={hidden} className="block text-[22px] font-extrabold leading-tight">{money(totals.spent || totals.received)}</Amount>
        {totals.months > 1 && totals.spent > 0 && <Amount hidden={hidden} className="block text-xs font-semibold bk-indigo-text">{s("perMonth", { value: money(totals.perMonth) })}</Amount>}
        {totals.months <= 1 && <span className="block text-xs text-foreground-muted">{s(totals.spent ? "spent" : "received")}</span>}
      </div>}
    </section>}

    {searching && results.length === 0 && <div className="bk-in rounded-[22px] border border-dashed border-border p-6 text-center" data-budget-search-none>
      <p className="font-semibold">{s("none")}</p><p className="mt-1 text-sm text-foreground-muted">{s("noneHint")}</p>
    </div>}

    <MovementEditor accounts={accounts} movements={movements} settings={settings} plan={plan}>
      {groups.map((group, groupIndex) => <section key={group.month} className="space-y-1.5" aria-label={label.long(group.month)}>
        <h2 className="px-1 pt-1 text-xs font-bold uppercase tracking-[.1em] text-foreground-muted">{label.long(group.month)}</h2>
        <ul className="rounded-[22px] border border-border bg-surface px-2 py-1.5">
          {group.items.map((movement, index) => <MovementRow key={movement.id} movement={movement} accounts={accounts} hidden={hidden} index={Math.min(groupIndex * 3 + index, 12)}
            renderTitle={query.trim() ? (title) => <Highlight text={title} query={query} /> : undefined}
            subtitle={[movement.kind === "transfer" ? t("budget.move.transfer") : categoryName(movement.category ?? "other"), dayLabel(movement.occurred_on), byId.get(movement.account_id)?.name].filter(Boolean).join(" · ")} />)}
        </ul>
      </section>)}
    </MovementEditor>

    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-30 mx-auto flex max-w-xl gap-2 px-4 md:bottom-6">
      <button type="button" onClick={saveFilter} disabled={!searching} className="bk-press min-h-[52px] flex-1 rounded-[18px] border border-border bg-surface text-sm font-extrabold shadow-lg disabled:opacity-40" data-budget-search-save>{s("save")}</button>
      <button type="button" onClick={() => setExporting(true)} disabled={!movements.length} className="bk-press flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[18px] bg-foreground text-sm font-extrabold text-background shadow-lg disabled:opacity-40" data-budget-search-export>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>{s("export")}
      </button>
    </div>
    {exporting && <ExportSheet movements={movements} accounts={accounts} settings={settings} filter={{ ...filter, query }} onClose={() => setExporting(false)} />}
  </div>;
}
