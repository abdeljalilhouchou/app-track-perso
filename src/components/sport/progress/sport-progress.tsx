"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { RevealBlock } from "@/components/habits/reveal-block";
import { Icon } from "@/components/ui/icon";
import { MarkSlider } from "@/components/ui/mark-slider";
import { SPORT_PERIODS, periodReport, type Bar, type PeriodReport, type SportPeriod, type SportSession } from "@/lib/sport-progress";
import { useProgressText, type SportKind } from "./use-progress-text";

const COLORS: Record<SportKind, string> = { strength: "var(--sport)", calisthenics: "var(--habit)", running: "var(--water)" };

export type Fact = { id: string; value: string; label: string; change?: { text: string; good: boolean } | null };
/** One line of the duel; `weight` is what the bar shows, `text` what is written. */
export type DuelRow = { label: string; weight: number; text: string };

/**
 * The Progress tab of a sport, as on the approved mockup: the total and its bars, then the best week against the
 * weakest. What follows depends on the sport and comes as children, with the first day of the chosen period.
 */
export function SportProgress({ sport, sessions, records, today, unit, goal, facts, detail, rows, gains, reasons, next, children }: {
  sport: SportKind;
  sessions: SportSession[];
  /** One date per record beaten. */
  records: string[];
  today: string;
  /** "h" when nothing else was logged: `value` is then in seconds. */
  unit: "kg" | "reps" | "km" | "h";
  /** Weekly goal, in `unit`. */
  goal?: number | null;
  facts: (report: PeriodReport) => Fact[];
  detail: (bar: Bar) => string;
  rows: (bar: Bar) => DuelRow[];
  /** What the best week had more of, besides sessions. */
  gains: (best: Bar, worst: Bar) => string[];
  reasons: (best: Bar, worst: Bar) => string[];
  next: ReactNode;
  children: (from: string, report: PeriodReport) => ReactNode;
}) {
  const { p, n, ltr } = useProgressText();
  const [period, setPeriod] = useState<SportPeriod>(13);
  const report = useMemo(() => periodReport(sessions, records, period, today), [sessions, records, period, today]);

  // One unit for the whole tab: tonnes as soon as a session reaches one.
  const tonnes = unit === "kg" && sessions.some((session) => session.value >= 1000);
  const scale = tonnes ? 1000 : unit === "h" ? 3600 : 1;
  const symbol = tonnes ? "t" : unit === "reps" ? p("noun.reps.many") : unit;
  const digits = unit === "reps" ? 0 : 1;
  const number = (value: number) => n(value / scale, digits);
  const amount = (value: number) => ltr(`${number(value)} ${symbol}`);

  return (
    <div className="spr" style={{ "--c": COLORS[sport] } as CSSProperties} data-progress-view={sport}>
      <div>
        <div role="group" aria-label={p("period")} className="hp-periods">
          {SPORT_PERIODS.map((value) => (
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)} data-progress-period={value}>{p(`periods.p${value}`)}</button>
          ))}
        </div>
        <Overview key={period} sport={sport} report={report} period={period} lead={p(`lead.${unit}`)} symbol={symbol} total={n(report.total.value / scale, report.total.value / scale >= 100 ? 0 : digits)}
          number={number} amount={amount} goal={period < 52 ? goal ?? null : null} facts={facts(report)} detail={detail} />
      </div>
      <Duel sport={sport} report={report} period={period} amount={amount} rows={rows} gains={gains} reasons={reasons} />
      {next}
      {children(report.bars[0].from, report)}
    </div>
  );
}

function Overview({ sport, report, period, lead, symbol, total, number, amount, goal, facts, detail }: {
  sport: SportKind;
  report: PeriodReport;
  period: SportPeriod;
  lead: string;
  symbol: string;
  total: string;
  number: (value: number) => string;
  amount: (value: number) => string;
  goal: number | null;
  facts: Fact[];
  detail: (bar: Bar) => string;
}) {
  const { p, date, span } = useProgressText();
  const [picked, setPicked] = useState<number | null>(null);
  const { bars, change, average, peaks } = report;
  // Room above the tallest bar for its value.
  const top = Math.max(goal ?? 0, ...bars.map((bar) => bar.value), 1) * 1.16;
  const nameOf = (bar: Bar) => (period === 52 ? date(bar.from, { month: "long", year: "numeric" }) : bar.current ? p("thisWeek") : p("weekOf", { span: span(bar.from, bar.to) }));
  const detailOf = (bar: Bar) => (bar.sessions ? detail(bar) : p(`nothing.${sport === "running" ? "runs" : "sessions"}`));
  const bar = picked === null ? null : bars[picked];

  return (
    <div className="mt-4">
      <div className="hp-rate spr-total" data-progress-total>
        <b>{total}<i>{symbol}</i></b>
        <span>
          {change === null ? lead : change === 0 ? p(`same.p${period}`) : (
            <><em style={{ color: change > 0 ? "var(--success)" : "var(--danger)" }}><bdi dir="ltr">{change > 0 ? "+" : "−"}{Math.abs(change)} %</bdi></em>{p(`than.p${period}`)}</>
          )}
        </span>
      </div>

      <MarkSlider count={bars.length} picked={picked} onPick={setPicked} label={p(period === 52 ? "bars.months" : "bars.weeks")} className="spr-bars" style={{ "--gap": period === 4 ? "18px" : period === 13 ? "5px" : "6px" } as CSSProperties}
        describe={(i) => `${p("barValue", { name: nameOf(bars[i]), value: amount(bars[i].value) })}. ${detailOf(bars[i])}`} data-progress-bars>
        {bars.map((item, i) => {
          const kind = item === peaks?.best ? "best" : item === peaks?.worst ? "worst" : undefined;
          return (
            <span key={item.from} data-on={picked === i || undefined} data-kind={kind} data-empty={!item.value || undefined} data-now={item.current || undefined} style={{ "--h": `${(item.value / top) * 100}%` } as CSSProperties}>
              {kind && <em>{number(item.value)}</em>}
              <i style={{ animationDelay: `${i * 28}ms` }} />
            </span>
          );
        })}
        {goal ? <u style={{ bottom: `${(goal / top) * 100}%` }} /> : null}
      </MarkSlider>
      <div className="hp-ends" aria-hidden>
        <span className="first-letter:uppercase">{date(bars[0].from, period === 52 ? { month: "long" } : { day: "numeric", month: "short" })}</span>
        {goal ? <span className="hp-before">{p("goal", { value: amount(goal) })}</span> : null}
        <span className="first-letter:uppercase">{period === 52 ? date(bars[bars.length - 1].from, { month: "long" }) : p("thisWeek")}</span>
      </div>
      <div className="hp-say" data-progress-say>
        <p className="font-semibold first-letter:uppercase">{bar ? p("barValue", { name: nameOf(bar), value: amount(bar.value) }) : average !== null ? p("average", { value: amount(average) }) : p(report.total.sessions ? "firstWeek" : `nothing.${sport === "running" ? "runs" : "sessions"}`)}</p>
        <p className="text-foreground-muted">{bar ? detailOf(bar) : p("tapBar")}</p>
      </div>

      <dl className="hd-facts hp-facts" data-progress-facts>
        {facts.map((fact) => (
          <div key={fact.id} data-fact={fact.id}>
            <dd>{fact.value}</dd>
            <dt>{fact.label}{fact.change && <small className="block font-semibold" style={{ color: fact.change.good ? "var(--success)" : undefined }}>{fact.change.text}</small>}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Duel({ sport, report, period, amount, rows, gains, reasons }: {
  sport: SportKind;
  report: PeriodReport;
  period: SportPeriod;
  amount: (value: number) => string;
  rows: (bar: Bar) => DuelRow[];
  gains: (best: Bar, worst: Bar) => string[];
  reasons: (best: Bar, worst: Bar) => string[];
}) {
  const { p, span, counted, ordinal, list, date } = useProgressText();
  const kind = sport === "running" ? "runs" : "sessions";
  const { duel, emptyWeeks, rank } = report;
  const year = report.bars[report.bars.length - 1].to.slice(0, 4);
  const when = (bar: Bar) => `${span(bar.from, bar.to)}${bar.from.slice(0, 4) === year ? "" : ` ${date(bar.from, { year: "numeric" })}`}`;

  let why: string[] = [];
  let pairs: { best: DuelRow; worst: DuelRow; max: number }[] = [];
  if (duel) {
    const { best, worst } = duel;
    const more = best.sessions - worst.sessions;
    why = [
      more > 0 ? p("duel.more", { list: list([counted(kind, more), ...gains(best, worst)]) }) : p(`duel.heavier.${kind}`, { best: amount(best.value / best.sessions), worst: amount(worst.value / worst.sessions) }),
      ...reasons(best, worst),
    ];
    const other = rows(worst);
    // A line where both weeks have nothing says nothing.
    pairs = rows(best).map((row, i) => ({ best: row, worst: other[i], max: Math.max(row.weight, other[i].weight) })).filter((row) => row.max > 0);
  }
  if (emptyWeeks) why.push(p(`duel.without.${kind}`, { weeks: counted("weeks", emptyWeeks) }));

  return (
    <RevealBlock labelledBy={`${sport}-duel`} data-progress-duel>
      <h2 id={`${sport}-duel`} className="hd-title">{p("duel.title")}</h2>
      <p className="hd-sub">{p(duel ? `duel.hint.p${period}` : "duel.empty")}</p>
      {duel && (
        <div className="spr-duel">
          <div className="spr-vs">
            <div data-side="best"><p><Icon name="trophy" size={17} />{p("duel.best")}</p><b>{amount(duel.best.value)}</b><span>{when(duel.best)}</span></div>
            <div data-side="worst"><p><Icon name="arrow-down-right" size={17} />{p("duel.worst")}</p><b>{amount(duel.worst.value)}</b><span>{when(duel.worst)}</span></div>
          </div>
          <ul className="spr-fly">
            {pairs.map(({ best, worst, max }) => (
              <li key={best.label}>
                <div>{best.text}<i style={{ flexBasis: `${(best.weight / max) * 64}%` }} /></div>
                <span>{best.label}</span>
                <div><i style={{ flexBasis: `${(worst.weight / max) * 64}%` }} />{worst.text}</div>
              </li>
            ))}
          </ul>
          <div className="spr-why">
            <p>{why.join(" ")}</p>
            {rank && <p className="mt-1 font-semibold">{p("duel.rank", { place: ordinal(rank.place), of: rank.of })}</p>}
          </div>
        </div>
      )}
    </RevealBlock>
  );
}
