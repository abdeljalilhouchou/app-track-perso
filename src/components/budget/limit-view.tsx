"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { MovementRow, useDayLabel } from "@/components/budget/movement-list";
import { EyeButton, Odometer } from "@/components/budget/wallet-view";
import { Bold, CountUp, STATUS_COLOR, useBudgetRows, useMonthLabel } from "@/components/budget/plan-ui";
import { useLocalToday } from "@/lib/offline/outbox";
import { convert, formatMoney, sortMovements, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { daysElapsed, daysInMonth } from "@/lib/budget-plan";
import type { PlanData } from "@/lib/budget-data";

/** Spent day by day (cumulated) against the straight line that would land exactly on the budget. */
function PaceChart({ daily, amount, elapsed, color, current, labels }: {
  daily: number[]; amount: number; elapsed: number; color: string; current: boolean;
  labels: { first: string; today: string; last: string; limit: string; aria: string };
}) {
  const width = 320, height = 96, days = daily.length;
  const cumulative = daily.reduce<number[]>((list, value) => [...list, (list.at(-1) ?? 0) + value], []);
  const shown = Math.max(1, Math.min(days, elapsed));
  const spent = cumulative[shown - 1] ?? 0;
  // Where the month ends at this pace, drawn as a dotted line from today.
  const projected = current && shown < days ? (spent / shown) * days : null;
  // The scale follows the budget and what is spent; a projection far above leaves the frame, as a hint.
  const top = Math.max(amount, spent) * 1.18 || 1;
  const x = (day: number) => (day / days) * width;
  const y = (value: number) => height - 4 - (value / top) * (height - 12);
  const points = cumulative.slice(0, shown).map((value, index) => `L${x(index + 1).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
  const line = `M0 ${y(0).toFixed(1)} ${points}`;
  const end = [x(shown), y(spent)] as const;
  return <div>
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 block h-[96px] w-full overflow-hidden" direction="ltr" role="img" aria-label={labels.aria} data-budget-pace-chart>
      <line x1="0" x2={width} y1={y(amount)} y2={y(amount)} stroke="rgba(251,113,133,.5)" strokeDasharray="3 4" />
      <text x={width - 2} y={y(amount) - 5} textAnchor="end" className="text-[9px]" fill="#fb7185">{labels.limit}</text>
      <line x1="0" y1={y(0)} x2={width} y2={y(amount)} className="bk-fade" stroke="var(--foreground-muted)" strokeOpacity=".6" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d={`${line} L${end[0].toFixed(1)} ${height} L0 ${height} Z`} fill={color} fillOpacity=".12" className="bk-fade" />
      <path d={line} pathLength={1} className="bk-line" fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {projected !== null && <path d={`M${end[0].toFixed(1)} ${end[1].toFixed(1)} L${width} ${y(projected).toFixed(1)}`} fill="none" stroke={projected > amount ? "#fb923c" : color} strokeWidth="1.5" strokeDasharray="2 4" opacity=".75" className="bk-fade" />}
      {current && <circle cx={end[0]} cy={end[1]} r="4.5" fill={color} stroke="var(--surface)" strokeWidth="2" className="bk-pop-in" />}
    </svg>
    <div className="mt-0.5 flex justify-between text-[10.5px] text-foreground-muted"><span>{labels.first}</span>{current && <span>{labels.today}</span>}<span>{labels.last}</span></div>
  </div>;
}

/** The budget's ring: filled in its status colours, with a tick where spending "should" be today. */
function BudgetRing({ share, ideal, status, children }: { share: number; ideal: number | null; status: string; children: React.ReactNode }) {
  const size = 128, r = 51, length = 2 * Math.PI * r;
  const [from, to] = status === "over" ? ["#fb923c", "#f43f5e"] : status === "ok" ? ["#6ee7b7", "#10b981"] : ["#fde68a", "#f59e0b"];
  const id = `bk-ring-${status}`;
  return <div className="relative shrink-0" style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox="0 0 128 128" aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient></defs>
      <circle cx="64" cy="64" r={r} fill="none" stroke="var(--surface-muted)" strokeWidth="11" />
      <circle cx="64" cy="64" r={r} fill="none" stroke={`url(#${id})`} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${Math.min(1, Math.max(0, share)) * length} ${length}`} transform="rotate(-90 64 64)" className="bk-ring-fill" style={{ ["--len" as string]: `${length}` } as CSSProperties} />
      {ideal !== null && <line x1="64" y1="6" x2="64" y2="19" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" opacity=".75" transform={`rotate(${ideal * 360} 64 64)`} />}
    </svg>
    <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
  </div>;
}

export function LimitView({ category, settings, accounts, movements, plan, month: chosen, serverToday }: {
  category: string; settings: BudgetSettings; accounts: Account[]; movements: Movement[]; plan: PlanData; month: string | null; serverToday: string;
}) {
  const { t, language } = useLanguage();
  const d = (key: string, vars?: Record<string, string | number>) => t(`budgetPlan.detail.${key}`, vars);
  const [hidden, toggleHidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const month = chosen ?? today.slice(0, 7);
  const label = useMonthLabel();
  const dayLabel = useDayLabel(today);
  const { rows } = useBudgetRows(plan, movements, accounts, settings, month, today);
  const row = rows.find((item) => item.category === category);
  const name = t(`budget.categories.${category}`);

  if (!row) return <div className="mx-auto max-w-xl space-y-3" data-budget-limit-missing>
    <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
    <Link href={`/budget/budgets/nouveau?c=${category}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">{t("budgetPlan.month.addBudget")}</Link>
  </div>;

  const money = (value: number) => hidden ? "•••" : formatMoney(value, settings.currency, language, { decimals: false });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const spending = sortMovements(movements.filter((movement) => movement.kind === "expense" && (movement.category ?? "other") === category && movement.occurred_on.startsWith(month)));
  const daily = Array.from({ length: daysInMonth(month) }, () => 0);
  for (const movement of spending) {
    const account = byId.get(movement.account_id);
    if (account) daily[Number(movement.occurred_on.slice(8, 10)) - 1] += convert(movement.amount, account.currency, settings.currency, settings.rates);
  }
  const color = STATUS_COLOR[row.status];
  const elapsed = daysElapsed(month, today);
  const current = month === today.slice(0, 7);
  const monthName = label.short(month);
  // Over, heading past it at this pace, or fine: the message (and its colour) says which.
  const message = row.status === "over"
    ? { kind: "over", title: d("overTitle"), text: d("overText", { over: money(row.spent - row.amount), days: row.daysLeft }) }
    : row.projected !== null && (row.status === "fast" || (current && row.projected > row.amount))
      ? { kind: "fast", title: d("fastTitle"), text: d("fastText", { projected: money(row.projected), month: monthName, extra: money(row.projected - row.amount), perDay: money(row.perDay) }) }
      : row.projected !== null && current ? { kind: "calm", title: d("calmTitle"), text: d("calmText", { projected: money(row.projected), month: monthName }) } : null;

  const bare = (value: number) => hidden ? "•••" : formatMoney(value, settings.currency, language, { decimals: false, symbol: false });
  const round = "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-foreground transition hover:bg-surface-muted";
  const shortDay = new Intl.DateTimeFormat(language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR", { day: "numeric", month: "short", numberingSystem: "latn" });
  const dayOf = (day: number) => shortDay.format(new Date(`${month}-${String(day).padStart(2, "0")}T12:00:00`));
  // Warning, over or calm: the card takes the colour of what it says.
  const tone = message?.kind === "over" ? { from: "rgba(251,113,133,.18)", to: "rgba(244,63,94,.06)", border: "rgba(251,113,133,.4)", icon: "#fb7185" }
    : message?.kind === "calm" ? { from: "rgba(52,211,153,.16)", to: "rgba(16,185,129,.05)", border: "rgba(52,211,153,.35)", icon: "#10b981" }
    : { from: "rgba(251,146,60,.16)", to: "rgba(251,113,133,.08)", border: "rgba(251,146,60,.38)", icon: "#f97316" };

  return <div className="budget-page mx-auto max-w-xl space-y-4" data-budget-limit={category}>
    <div className="bk-in flex items-center justify-between gap-2" style={{ ["--i" as string]: 0 } as CSSProperties}>
      <Link href={`/budget/mois${current ? "" : `?m=${month}`}`} aria-label={t("budgetPlan.month.title")} className={round} data-budget-limit-back>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
      </Link>
      <span className="min-w-0 text-center">
        <h1 className="truncate text-[17px] font-bold">{name}</h1>
        <span className="block truncate text-xs text-foreground-muted">{d("of", { month: monthName, amount: money(row.amount) })}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <EyeButton hidden={hidden} onToggle={toggleHidden} />
        <Link href={`/budget/budgets/nouveau?c=${category}`} aria-label={d("edit")} className={round} data-budget-limit-edit>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
        </Link>
      </span>
    </div>

    <section className="bk-in flex items-center gap-[18px] py-1" style={{ ["--i" as string]: 1 } as CSSProperties} aria-label={d("spentOf", { spent: money(row.spent), amount: money(row.amount) })} data-budget-limit-hero>
      <BudgetRing share={row.share} ideal={current ? elapsed / daily.length : null} status={row.status}>
        <span><span className="block text-[24px] font-bold leading-none" style={{ color: row.status === "over" ? color : undefined }}><CountUp value={Number.isFinite(row.share) ? Math.round(row.share * 100) : 100} suffix="%" /></span><span className="mt-1 block text-[10px] text-foreground-muted">{d("used")}</span></span>
      </BudgetRing>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-foreground-muted">{row.left < 0 ? d("over") : d("left")}</p>
        <Amount hidden={hidden} className={`mt-0.5 block whitespace-nowrap text-[32px] font-bold leading-tight tracking-tight ${row.left < 0 ? "bk-out-text" : ""}`}>
          <Odometer text={formatMoney(Math.abs(row.left), settings.currency, language, { decimals: false, symbol: false })} /><span className="text-[15px] font-semibold text-foreground-muted"> {settings.currency}</span>
        </Amount>
        <p className="mt-1 text-[13px]"><Bold text={(spent) => d("spentOf", { spent, amount: bare(row.amount) })} value={bare(row.spent)} /></p>
        {current && row.left > 0 && !hidden && <p className="mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color: row.status === "ok" ? "var(--bk-in)" : "var(--bk-warn)" }} data-budget-limit-perday>{d("perDay", { value: money(row.perDay), days: row.daysLeft })}</p>}
      </div>
    </section>

    {message && <div className="bk-in flex items-start gap-3 rounded-2xl border px-3.5 py-3" style={{ borderColor: tone.border, background: `linear-gradient(135deg, ${tone.from}, ${tone.to})`, ["--i" as string]: 2 } as CSSProperties} role="status" data-budget-pace-message={message.kind}>
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${message.kind === "calm" ? "" : "bk-shake"}`} style={{ background: `color-mix(in srgb, ${tone.icon} 22%, transparent)` }} aria-hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={tone.icon} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">{message.kind === "calm" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></>}</svg>
      </span>
      <span><span className="block text-[14px] font-bold">{message.title}</span><span className="mt-0.5 block text-[12.5px] leading-snug text-foreground-muted">{message.text}</span></span>
    </div>}

    <section className="bk-in rounded-[20px] border border-border bg-surface px-3.5 py-3" style={{ ["--i" as string]: 3 } as CSSProperties} aria-labelledby="budget-pace">
      <div className="flex items-center justify-between gap-2">
        <h2 id="budget-pace" className="text-xs font-bold uppercase tracking-[.08em] text-foreground-muted">{d("pace")}</h2>
        <span className="flex gap-2.5 text-[11px] text-foreground-muted">
          <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-2.5" style={{ background: color }} aria-hidden />{d("real")}</span>
          <span className="flex items-center gap-1"><span className="inline-block w-2.5 border-t-2 border-dashed border-foreground-muted" aria-hidden />{d("ideal")}</span>
        </span>
      </div>
      <div className={hidden ? "opacity-40 blur-[6px]" : ""}>
        <PaceChart daily={daily} amount={row.amount} elapsed={elapsed} color={color} current={current}
          labels={{ first: dayOf(1), today: `${d("today")} · ${Number(today.slice(8, 10))}`, last: String(daily.length), limit: bare(row.amount), aria: d("spentOf", { spent: money(row.spent), amount: money(row.amount) }) }} />
      </div>
    </section>

    <section className="bk-in rounded-[20px] border border-border bg-surface px-3 py-2" style={{ ["--i" as string]: 4 } as CSSProperties} aria-labelledby="budget-limit-expenses">
      <h2 id="budget-limit-expenses" className="px-1 pb-1 pt-2 text-xs font-bold uppercase tracking-[.1em] text-foreground-muted">{d("expenses")}</h2>
      {spending.length
        ? <ul>{spending.map((movement, index) => <MovementRow key={movement.id} movement={movement} accounts={accounts} hidden={hidden} index={index}
            subtitle={[dayLabel(movement.occurred_on), byId.get(movement.account_id)?.name].filter(Boolean).join(" · ")} />)}</ul>
        : <p className="px-1 pb-3 text-sm text-foreground-muted">{d("noExpenses")}</p>}
    </section>
  </div>;
}
