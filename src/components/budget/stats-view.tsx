"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { CATEGORY_COLORS, CategoryIcon } from "@/components/budget/category-ui";
import { EyeButton } from "@/components/budget/wallet-view";
import { Bold, useMonthLabel } from "@/components/budget/plan-ui";
import { useLocalToday } from "@/lib/offline/outbox";
import { formatMoney, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import {
  biggestExpenses, categoryDeltas, STATS_VIEWS, type StatsView, dailySpending, evolution, evolutionSummary, heatLevel, lastMonths, monthStats, percentChange, shiftMonth,
} from "@/lib/budget-stats";


const INCOME = "#34d399";
const EXPENSE = "#fb7185";
const HEAT = ["var(--surface-muted)", "rgba(251,113,133,.24)", "rgba(251,113,133,.45)", "rgba(251,113,133,.7)", "#fb7185"];
const card = "rounded-[22px] border border-border bg-surface p-4";
const h2 = "text-xs font-bold uppercase tracking-[.08em] text-foreground-muted";

function Section({ title, aside, index, children, className = "" }: { title: string; aside?: ReactNode; index: number; children: ReactNode; className?: string }) {
  const id = `stats-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return <section className={`bk-in ${card} ${className}`} style={{ ["--i" as string]: index } as CSSProperties} aria-labelledby={id}>
    <div className="flex items-baseline justify-between gap-3"><h2 id={id} className={`${h2} shrink-0`}>{title}</h2><span className="min-w-0 text-end">{aside}</span></div>
    {children}
  </section>;
}

type Ctx = {
  t: (key: string, vars?: Record<string, string | number>) => string;
  s: (key: string, vars?: Record<string, string | number>) => string;
  language: string; locale: string; hidden: boolean; label: ReturnType<typeof useMonthLabel>;
  money: (value: number) => string; bare: (value: number) => string;
  settings: BudgetSettings; accounts: Account[]; movements: Movement[]; month: string; today: string;
  scope: { accounts: Account[]; currency: BudgetSettings["currency"]; rates: BudgetSettings["rates"] };
};

/** Budget statistics: the month (where the money went), six months side by side, and what moved. */
export function StatsView({ settings, accounts, movements, view, month: chosen, serverToday }: {
  settings: BudgetSettings; accounts: Account[]; movements: Movement[]; view: StatsView; month: string | null; serverToday: string;
}) {
  const { t, language } = useLanguage();
  const s = (key: string, vars?: Record<string, string | number>) => t(`budget.stats.${key}`, vars);
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const thisMonth = today.slice(0, 7);
  const month = chosen && chosen <= thisMonth ? chosen : thisMonth;
  const label = useMonthLabel();
  const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR";
  const scope = useMemo(() => ({ accounts, currency: settings.currency, rates: settings.rates }), [accounts, settings]);
  const money = (value: number) => formatMoney(value, settings.currency, language, { decimals: false });
  const bare = (value: number) => formatMoney(value, settings.currency, language, { decimals: false, symbol: false });
  const href = (next: StatsView, m = month) => `/budget/statistiques?vue=${next}${m !== thisMonth ? `&m=${m}` : ""}`;

  const subtitle = view === "evolution"
    ? s("range", { from: label.long(shiftMonth(month, -5)), to: label.long(month) })
    : view === "trends" ? s("trendsSub", { month: label.long(month), previous: label.short(shiftMonth(month, -1)) })
    : s("allAccounts", { month: label.long(month) });
  const c: Ctx = { t, s, language, locale, hidden, label, money, bare, settings, accounts, movements, month, today, scope };
  const arrow = "grid h-9 w-9 place-items-center rounded-full border border-border bg-surface text-foreground-muted transition hover:text-foreground";

  return <div className="budget-page mx-auto max-w-xl space-y-4" data-budget-stats={view}>
    <div className="bk-in flex items-center gap-3" style={{ ["--i" as string]: 0 } as CSSProperties}>
      <Link href="/budget" aria-label={t("budget.wallet")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-foreground transition hover:bg-surface-muted">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="text-xl font-extrabold tracking-tight">{s("title")}</h1>
        <p className="truncate text-[12.5px] text-foreground-muted" data-budget-stats-sub>{subtitle}</p>
      </div>
      <EyeButton hidden={hidden} onToggle={toggleHidden} />
    </div>

    <nav aria-label={s("viewsLabel")} className="bk-in grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1" style={{ ["--i" as string]: 1 } as CSSProperties}>
      {STATS_VIEWS.map((item) => <Link key={item} href={href(item)} aria-current={view === item ? "page" : undefined} replace scroll={false}
        className={`grid min-h-[38px] place-items-center rounded-xl text-[13px] font-semibold transition ${view === item ? "bg-foreground text-background" : "text-foreground-muted hover:text-foreground"}`} data-budget-stats-tab={item}>{s(`views.${item}`)}</Link>)}
    </nav>

    {view !== "evolution" && <div className="flex items-center justify-between gap-2">
      <Link href={href(view, shiftMonth(month, -1))} aria-label={s("previous")} className={arrow} data-budget-stats-prev><span aria-hidden className="rtl:rotate-180">‹</span></Link>
      <span className="text-sm font-bold">{label.long(month)}</span>
      {month < thisMonth ? <Link href={href(view, shiftMonth(month, 1))} aria-label={s("next")} className={arrow} data-budget-stats-next><span aria-hidden className="rtl:rotate-180">›</span></Link> : <span className="h-9 w-9" />}
    </div>}

    <div key={`${view}-${month}`} className="space-y-4">
      {view === "month" && <MonthPanel c={c} />}
      {view === "evolution" && <EvolutionPanel c={c} />}
      {view === "trends" && <TrendsPanel c={c} />}
    </div>
  </div>;
}

function MonthPanel({ c }: { c: Ctx }) {
    const { t, s, hidden, label, money, bare, settings, movements, month, today, scope } = c;
    const stats = monthStats(movements, month, today, scope);
    const total = stats.spent;
    const prevName = label.short(shiftMonth(month, -1));
    const vs = (now: number, before: number) => {
      const change = percentChange(now, before);
      if (change === null) return s("noPrev", { month: prevName });
      if (change === 0) return s("same", { month: prevName });
      return s(change > 0 ? "up" : "down", { value: Math.abs(change), month: prevName });
    };
    const spentChange = percentChange(stats.spent, stats.previous.spent);
    const kpis = [
      { key: "spent", value: stats.spent, note: vs(stats.spent, stats.previous.spent), tone: spentChange !== null && spentChange < 0 ? "bk-in-text" : spentChange ? "bk-out-text" : "text-foreground-muted" },
      { key: "received", value: stats.received, note: vs(stats.received, stats.previous.received), tone: "text-foreground-muted" },
      { key: "saved", value: stats.saved, note: stats.received > 0 ? s("savedShare", { value: Math.round((stats.saved / stats.received) * 100) }) : "—", tone: stats.saved > 0 ? "bk-in-text" : "text-foreground-muted" },
      { key: "perDay", value: stats.perDay, note: s("perDayHint", { days: stats.days }), tone: "text-foreground-muted" },
    ];
    return <>
      <div className="grid grid-cols-2 gap-2">
        {kpis.map((kpi, i) => <div key={kpi.key} className="bk-in rounded-[20px] border border-border bg-surface px-3.5 py-3" style={{ ["--i" as string]: 2 + i } as CSSProperties} data-budget-stats-kpi={kpi.key}>
          <p className="text-xs text-foreground-muted">{s(kpi.key)}</p>
          <p className="mt-0.5 text-[22px] font-bold tracking-tight"><Amount hidden={hidden}>{bare(kpi.value)}</Amount><span className="text-xs font-medium text-foreground-muted"> {settings.currency}</span></p>
          <p className={`mt-0.5 truncate text-[11.5px] font-semibold ${kpi.tone}`}>{kpi.note}</p>
        </div>)}
      </div>
      {total > 0
        ? <>
            <Section index={6} title={s("where")} aside={<span className="text-xs text-foreground-muted">{s("tapPart")}</span>}>
              <Donut c={c} parts={stats.categories} total={total} monthName={label.long(month)} />
            </Section>
            <Section index={7} title={s("byCategory")} className="space-y-3">
              {stats.categories.map((item, i) => <div key={item.category} className="flex items-center gap-3" data-budget-stats-category={item.category}>
                <CategoryIcon category={item.category} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-[13.5px]"><span className="truncate font-semibold">{t(`budget.categories.${item.category}`)}</span>
                    <Amount hidden={hidden} className="shrink-0 font-bold">{money(item.amount)}</Amount></div>
                  <span className="mt-1.5 block h-[5px] overflow-hidden rounded-full bg-surface-muted" aria-hidden>
                    <span className="bk-grow block h-full rounded-full" style={{ ["--i" as string]: i, width: `${Math.max(3, (item.amount / stats.categories[0].amount) * 100)}%`, background: CATEGORY_COLORS[item.category] ?? "#94a3b8" } as CSSProperties} />
                  </span>
                </div>
              </div>)}
            </Section>
          </>
        : <div className="bk-in rounded-[22px] border border-dashed border-border p-6 text-center" data-budget-stats-empty><p className="font-semibold">{s("none")}</p><p className="mt-1 text-sm text-foreground-muted">{s("noneHint")}</p></div>}
    </>;
}

function Donut({ c, parts, total, monthName }: { c: Ctx; parts: { category: string; amount: number }[]; total: number; monthName: string }) {
    const { t, s, hidden, money, bare, settings } = c;
    const [picked, setPicked] = useState<string | null>(null);
    const R = 62, C = 2 * Math.PI * R, gap = parts.length > 1 ? 2.2 : 0;
    const lengths = parts.map((part) => (part.amount / total) * C);
    const segments = parts.map((part, i) => ({ ...part, i, dash: Math.max(lengths[i] - gap, 0.5), offset: lengths.slice(0, i).reduce((sum, value) => sum + value, 0) }));
    const chosen = parts.find((part) => part.category === picked) ?? null;
    const shown = parts.slice(0, 5);
    return <div className="mt-2 flex items-center gap-4">
      <svg width="150" height="150" viewBox="0 0 160 160" role="img" aria-label={s("chartDonut", { month: monthName, value: hidden ? "•••" : money(total) })} className="shrink-0" direction="ltr" data-budget-stats-donut>
        <circle cx="80" cy="80" r={R} fill="none" stroke="var(--surface-muted)" strokeWidth="20" />
        {segments.map((segment) => <circle key={segment.category} className="bk-donut-seg" cx="80" cy="80" r={R} fill="none" stroke={CATEGORY_COLORS[segment.category] ?? "#94a3b8"}
          strokeWidth={picked === segment.category ? 24 : 20} strokeDasharray={`${segment.dash} ${C}`} strokeDashoffset={-segment.offset} transform="rotate(-90 80 80)"
          style={{ ["--i" as string]: segment.i, opacity: picked && picked !== segment.category ? 0.35 : 1, cursor: "pointer" } as CSSProperties} onClick={() => setPicked(picked === segment.category ? null : segment.category)} />)}
        <text x="80" y="77" textAnchor="middle" className="fill-foreground text-[21px] font-bold">{hidden ? "•••" : bare(chosen ? chosen.amount : total)}</text>
        <text x="80" y="95" textAnchor="middle" className="fill-foreground-muted text-[10.5px]">{chosen ? t(`budget.categories.${chosen.category}`) : `${settings.currency} ${s("spentCenter")}`}</text>
      </svg>
      <ul className="flex min-w-0 flex-1 flex-col gap-1">
        {shown.map((part) => <li key={part.category}>
          <button type="button" aria-pressed={picked === part.category} onClick={() => setPicked(picked === part.category ? null : part.category)}
            className={`flex min-h-8 w-full items-center gap-2 rounded-lg px-1.5 text-start text-[12.5px] transition ${picked === part.category ? "bg-surface-muted" : ""}`} data-budget-stats-part={part.category}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: CATEGORY_COLORS[part.category] ?? "#94a3b8" }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{t(`budget.categories.${part.category}`)}</span>
            <b className="shrink-0">{Math.round((part.amount / total) * 100)} %</b>
          </button>
        </li>)}
        {parts.length > 5 && <li className="ps-6 text-xs text-foreground-muted">{s("others", { count: parts.length - 5 })}</li>}
      </ul>
    </div>;
}

function EvolutionPanel({ c }: { c: Ctx }) {
    const { s, language, locale, hidden, label, money, bare, settings, movements, month, scope } = c;
    const months = lastMonths(month, 6);
    const points = evolution(movements, months, scope);
    const summary = evolutionSummary(points);
    const short = new Intl.DateTimeFormat(locale, { month: "short", numberingSystem: "latn" });
    const name = (m: string) => short.format(new Date(`${m}-15T12:00:00`));
    const k = (value: number) => {
      const abs = Math.abs(value);
      const text = abs >= 1000 ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1, numberingSystem: "latn" }).format(abs / 1000)} k` : bare(abs);
      return `${value < 0 ? "−" : "+"}${text}`;
    };
    if (summary.months === 0) return <div className="bk-in rounded-[22px] border border-dashed border-border p-6 text-center" data-budget-stats-empty><p className="font-semibold">{s("noHistory")}</p></div>;

    // Bars: income (green) and spending (red) side by side for each month, the net above.
    const W = 330, H = 150, base = 126, top = 18;
    const max = Math.max(1, ...points.flatMap((point) => [point.received, point.spent]));
    const step = W / points.length, bw = 14;
    const worthFirst = points[0].total, worthLast = points[points.length - 1].total;
    const lo = Math.min(...points.map((point) => point.total)), hi = Math.max(...points.map((point) => point.total));
    const LW = 330, LH = 118, lb = 98, lt = 14, span = hi - lo || 1;
    const pts = points.map((point, i) => [12 + (i * (LW - 70)) / (points.length - 1), lb - ((point.total - lo) / span) * (lb - lt)] as const);
    const line = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")}`;
    const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${lb} L${pts[0][0].toFixed(1)} ${lb} Z`;
    const change = worthLast - worthFirst;

    return <>
      <Section index={2} title={s("io")} aside={<span className="flex gap-2.5 text-[11.5px] text-foreground-muted">
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: INCOME }} />{s("incomeLegend")}</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm" style={{ background: EXPENSE }} />{s("expenseLegend")}</span></span>}>
        <p className="mb-1 mt-1.5 text-[13.5px]">
          {summary.keptShare !== null && summary.keptShare >= 0 ? <Bold text={(value) => s("keptShare", { value })} value={`${summary.keptShare} %`} className="bk-in-text" /> : summary.keptShare !== null ? s("spentMore") : null}
          {summary.tightest && <> {s("tightest", { month: label.long(summary.tightest.month).replace(/\s\d{4}$/, "") })}</>}
        </p>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" direction="ltr" role="img" aria-label={s("chartIo", { count: points.length })} data-budget-stats-bars>
          {[0.33, 0.66, 1].map((share) => <line key={share} x1="0" x2={W} y1={base - share * (base - top)} y2={base - share * (base - top)} stroke="var(--border)" strokeOpacity=".7" />)}
          <line x1="0" x2={W} y1={base} y2={base} stroke="var(--border)" />
          {points.map((point, i) => {
            const cx = step * i + step / 2;
            const ha = (point.received / max) * (base - top), hb = (point.spent / max) * (base - top);
            const last = i === points.length - 1;
            return <g key={point.month}>
              <rect className="bk-col" style={{ ["--i" as string]: i } as CSSProperties} x={cx - bw - 1} y={base - ha} width={bw} height={Math.max(ha, 0.01)} rx="4" fill={INCOME}><title>{`${name(point.month)} · ${s("incomeLegend")} ${hidden ? "•••" : money(point.received)}`}</title></rect>
              <rect className="bk-col" style={{ ["--i" as string]: i } as CSSProperties} x={cx + 1} y={base - hb} width={bw} height={Math.max(hb, 0.01)} rx="4" fill={EXPENSE}><title>{`${name(point.month)} · ${s("expenseLegend")} ${hidden ? "•••" : money(point.spent)}`}</title></rect>
              <text x={cx} y={base + 16} textAnchor="middle" className={last ? "fill-foreground text-[11px] font-bold" : "fill-foreground-muted text-[11px]"}>{name(point.month)}</text>
              {!hidden && (point.received > 0 || point.spent > 0) && <text x={cx} y={base - Math.max(ha, hb) - 6} textAnchor="middle" className="text-[10.5px] font-bold" fill={point.kept >= 0 ? "var(--bk-in)" : "var(--bk-out)"}>{k(point.kept)}</text>}
            </g>;
          })}
        </svg>
      </Section>

      <Section index={3} title={s("worth")} aside={!hidden && change !== 0 ? <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-bold ${change > 0 ? "bk-in-text bg-[#34d399]/15" : "bk-out-text bg-[#fb7185]/15"}`}>{s("worthChange", { value: formatMoney(change, settings.currency, language, { decimals: false, sign: true }), count: points.length })}</span> : undefined}>
        <svg viewBox={`0 0 ${LW} ${LH}`} className="mt-2 h-auto w-full" direction="ltr" role="img" aria-label={s("chartWorth", { from: hidden ? "•••" : money(worthFirst), to: hidden ? "•••" : money(worthLast) })} data-budget-stats-worth>
          <defs><linearGradient id="bk-worth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#818cf8" stopOpacity=".42" /><stop offset="1" stopColor="#818cf8" stopOpacity="0" /></linearGradient></defs>
          <path d={area} fill="url(#bk-worth)" className="bk-fade" />
          <path d={line} pathLength={1} className="bk-line" fill="none" stroke="#818cf8" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
          {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4.5 : 2.6} className={i === pts.length - 1 ? "fill-foreground" : ""} fill={i === pts.length - 1 ? undefined : "#818cf8"} />)}
          {!hidden && <text x={pts[pts.length - 1][0] + 8} y={pts[pts.length - 1][1] + 4} className="fill-foreground text-[12px] font-bold">{k(worthLast).replace(/^\+/, "")}</text>}
          <text x={pts[0][0]} y={LH - 2} className="fill-foreground-muted text-[11px]">{name(points[0].month)}</text>
          <text x={pts[pts.length - 1][0]} y={LH - 2} textAnchor="middle" className="fill-foreground-muted text-[11px]">{name(points[points.length - 1].month)}</text>
        </svg>
      </Section>

      <div className="grid grid-cols-3 gap-2">
        {([["avgIn", summary.received, "bk-in-text"], ["avgOut", summary.spent, "bk-out-text"], ["avgKept", summary.kept, "bk-indigo-text"]] as const).map(([key, value, tone], i) => <div key={key} className="bk-in rounded-[20px] border border-border bg-surface px-2.5 py-3" style={{ ["--i" as string]: 4 + i } as CSSProperties} data-budget-stats-avg={key}>
          <p className="text-[11.5px] leading-tight text-foreground-muted">{s(key)}</p>
          <Amount hidden={hidden} className={`mt-1 block text-[17px] font-bold ${tone}`}>{bare(value)}</Amount>
        </div>)}
      </div>

      {summary.best && <section className="bk-in flex items-center gap-3 rounded-[22px] border border-[#34d399]/30 p-4" style={{ ["--i" as string]: 7, background: "linear-gradient(135deg, rgba(52,211,153,.16), transparent)" } as CSSProperties} data-budget-stats-best>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[#34d399]/20" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" /></svg>
        </span>
        <div><p className="text-sm font-bold">{s("best", { month: label.short(summary.best.month) })}</p>
          <Amount hidden={hidden} className="block text-[12.5px] text-foreground-muted">{s("bestHint", { value: money(summary.best.kept) })}</Amount></div>
      </section>}
    </>;
}

function TrendsPanel({ c }: { c: Ctx }) {
    const { t, s, language, locale, hidden, label, money, bare, settings, accounts, movements, month, today, scope } = c;
    const [day, setDay] = useState<number | null>(null);
    const deltas = categoryDeltas(movements, month, today, scope);
    const prevName = label.short(shiftMonth(month, -1));
    const moving = deltas.filter((item) => item.change !== 0).slice(0, 5);
    const rising = deltas.filter((item) => item.change > 0)[0];
    const falling = deltas.filter((item) => item.change < 0)[0];
    const daily = dailySpending(movements, month, scope);
    const peak = Math.max(0, ...daily);
    const offset = (new Date(`${month}-01T12:00:00`).getDay() + 6) % 7;
    const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    const names = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, 1 + i)));
    const dayName = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", numberingSystem: "latn" });
    const dayLabel = (d: number) => dayName.format(new Date(`${month}-${String(d).padStart(2, "0")}T12:00:00`));
    const big = biggestExpenses(movements, month, scope);
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const shortDay = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", numberingSystem: "latn" });
    const lead = rising ? s("rising", { name: t(`budget.categories.${rising.category}`), value: money(rising.change), month: prevName })
      : falling ? s("falling", { name: t(`budget.categories.${falling.category}`), value: money(-falling.change), month: prevName }) : s("stable", { month: prevName });

    return <>
      <Section index={2} title={s("moved")} className="space-y-2.5">
        <p className="mt-1 text-[13.5px]" data-budget-stats-lead>{hidden ? lead.replace(/[\d\s.,]+\s?(MAD|€|\$)/g, " ••• ") : lead}</p>
        {moving.map((item) => {
          const tone = item.change > 0 ? (item.percent === null || item.percent >= 40 ? "#fb7185" : "#fb923c") : "#10b981";
          return <div key={item.category} className="flex items-center gap-3" data-budget-stats-delta={item.category}>
            <CategoryIcon category={item.category} size={32} />
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{t(`budget.categories.${item.category}`)}</span>
            <Amount hidden={hidden} className="shrink-0 text-[13.5px] font-bold">{bare(item.now)}</Amount>
            <span className="min-w-[62px] shrink-0 rounded-full px-2 py-0.5 text-center text-[11.5px] font-bold" style={{ color: tone, background: `color-mix(in srgb, ${tone} 15%, transparent)` }}>
              {item.percent === null ? s("fresh") : item.now === 0 ? s("gone") : `${item.percent > 0 ? "+" : "−"} ${Math.abs(item.percent)} %`}
            </span>
          </div>;
        })}
      </Section>

      <Section index={3} title={s("daily")} aside={<span className="text-[11.5px] text-foreground-muted">{s("dailyHint")}</span>}>
        <div className="mt-2.5 grid grid-cols-7 gap-[5px]" data-budget-stats-calendar>
          {names.map((name, i) => <span key={i} className="text-center text-[10.5px] text-foreground-muted" aria-hidden>{name}</span>)}
          {daily.map((value, i) => {
            const d = i + 1;
            const iso = `${month}-${String(d).padStart(2, "0")}`;
            const future = iso > today;
            const level = future ? 0 : heatLevel(value, peak);
            const text = value > 0 ? s("dayValue", { day: dayLabel(d), value: hidden ? "•••" : money(value) }) : s("dayNone", { day: dayLabel(d) });
            return <button key={d} type="button" disabled={future} onClick={() => setDay(day === d ? null : d)} aria-label={text} aria-pressed={day === d}
              className={`bk-cell grid h-[30px] place-items-center rounded-lg text-[11px] ${future ? "text-foreground-muted opacity-40" : level >= 3 ? "font-semibold text-white" : ""} ${iso === today ? "outline outline-2 outline-offset-1 outline-foreground" : ""}`}
              style={{ ["--i" as string]: d, gridColumnStart: d === 1 ? offset + 1 : undefined, background: HEAT[level] } as CSSProperties} data-budget-stats-day={d}>{d}</button>;
          })}
        </div>
        <p className="mt-2 min-h-5 text-[12.5px] text-foreground-muted" aria-live="polite">{day ? (daily[day - 1] > 0 ? s("dayValue", { day: dayLabel(day), value: hidden ? "•••" : money(daily[day - 1]) }) : s("dayNone", { day: dayLabel(day) })) : ""}</p>
      </Section>

      <Section index={4} title={s("biggest")} className="space-y-2.5">
        {big.length === 0 ? <p className="mt-1 text-sm text-foreground-muted">{s("noBiggest")}</p>
          : big.map((item) => <div key={item.movement.id} className="flex items-center gap-3" data-budget-stats-big={item.movement.id}>
              <CategoryIcon category={item.category} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold">{item.movement.note || t(`budget.categories.${item.category}`)}</p>
                <p className="truncate text-[11.5px] text-foreground-muted">{[shortDay.format(new Date(`${item.movement.occurred_on}T12:00:00`)), byId.get(item.movement.account_id)?.name].filter(Boolean).join(" · ")}</p>
              </div>
              <Amount hidden={hidden} className="bk-out-text shrink-0 text-sm font-bold">{formatMoney(-item.amount, settings.currency, language, { decimals: false })}</Amount>
            </div>)}
      </Section>
    </>;
}
