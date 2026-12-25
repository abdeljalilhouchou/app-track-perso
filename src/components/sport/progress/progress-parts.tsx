"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { parseISO } from "date-fns";
import { RevealBlock } from "@/components/habits/reveal-block";
import { Icon } from "@/components/ui/icon";
import { Ring } from "@/components/ui/ring";
import type { IconName } from "@/lib/icon-names";
import { exerciseTrend, favouriteWeekday, longestPause, longestStreak, type Exercise } from "@/lib/sport-progress";
import { regularity } from "@/lib/strength-progress";
import { useProgressText } from "./use-progress-text";

/** What is left before the next goal. */
export function NextTarget({ icon, share, title, detail }: { icon: IconName; share: number; title: string; detail: string }) {
  return (
    <div className="hp-next spr-next" data-progress-next>
      <span className="hp-medal" aria-hidden><Ring share={Math.min(1, Math.max(0, share))} width={3} /><Icon name={icon} size={27} /></span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="text-sm">{detail}</p>
      </div>
    </div>
  );
}

export type Landmark = { icon: IconName; label: string; value: string; detail?: string };

export function Landmarks({ marks }: { marks: Landmark[] }) {
  const { p } = useProgressText();
  return (
    <RevealBlock labelledBy="progress-marks" data-progress-marks>
      <h2 id="progress-marks" className="hd-title">{p("marks.title")}</h2>
      <dl className="spr-marks">
        {marks.map((mark) => (
          <div key={mark.label}>
            <dt><Icon name={mark.icon} size={16} />{mark.label}</dt>
            <dd>{mark.value}{mark.detail && <small>{mark.detail}</small>}</dd>
          </div>
        ))}
      </dl>
    </RevealBlock>
  );
}

/** The landmarks every sport has: favourite weekday, longest streak of weeks, longest pause. */
export function useRhythmMarks(dates: string[], today: string, kind: "sessions" | "runs", streakGoal: number | null) {
  const { p, counted, weekday, inMonth, monthName } = useProgressText();
  const favourite = favouriteWeekday(dates);
  const streak = longestStreak(dates, streakGoal ?? 1, today);
  const pause = longestPause(dates, today);
  const what = p(`marks.streakKind.${streakGoal ? "goal" : kind}`);
  return {
    weekday: { icon: "calendar-check", label: p("marks.weekday"), value: favourite ? weekday(favourite.day) : p("marks.none"), detail: favourite ? p(`marks.weekdayDetail.${kind}`, { count: favourite.count, total: favourite.total }) : undefined },
    streak: { icon: "flame", label: p("marks.streak"), value: streak ? counted("weeks", streak.weeks) : p("marks.none"), detail: streak ? p(streak.current ? "marks.ongoing" : "marks.until", { what, month: monthName(streak.to) }) : what },
    pause: { icon: "pause", label: p("marks.pause"), value: pause ? counted("days", pause.days) : p("marks.noPause"), detail: pause ? (pause.current ? p("marks.now") : inMonth(pause.from)) : undefined },
  } satisfies Record<string, Landmark>;
}

const ROWS_SHOWN = 5;

/** Each exercise with its curve; the ones that stopped rising say so and get advice. */
export function ExerciseTrends({ sport, exercises, from, action }: { sport: "strength" | "calisthenics"; exercises: Exercise[]; from: string; action?: (exercise: Exercise) => ReactNode }) {
  const { p, measure, counted, signed, day, ltr } = useProgressText();
  const rows = exercises.flatMap((exercise) => { const trend = exerciseTrend(exercise.points, from); return trend ? [{ exercise, trend }] : []; })
    .sort((a, b) => b.trend.points.length - a.trend.points.length);
  // The first one is open until another is chosen.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [all, setAll] = useState(false);
  const open = chosen === undefined ? rows[0]?.exercise.key : chosen;
  // One more row takes no more room than the button that would hide it.
  const foldable = rows.length > ROWS_SHOWN + 1;

  return (
    <RevealBlock labelledBy="progress-trends" data-progress-exercises>
      <h2 id="progress-trends" className="hd-title">{p("trends.title")}</h2>
      <p className="hd-sub">{rows.length ? p(`trends.hint.${sport}`) : p("trends.empty")}</p>
      <ul className="spr-exercises">
        {(all || !foldable ? rows : rows.slice(0, ROWS_SHOWN)).map(({ exercise, trend }) => {
          const { key, name, unit, record } = exercise;
          const weak = trend.stalled > 0;
          const single = trend.points.length < 2;
          const last = trend.points[trend.points.length - 1].value;
          const expanded = open === key;
          return (
            <li key={key} data-exercise={name} data-weak={weak || undefined}>
              <button type="button" aria-expanded={expanded} onClick={() => setChosen(expanded ? null : key)}>
                <span className="min-w-0"><b>{name}</b><small>{weak ? p("trends.stalled", { sessions: counted("sessions", trend.stalled) }) : single ? p("trends.once") : p("trends.from", { value: measure(trend.first, unit) })}</small></span>
                {single ? <span /> : <Sparkline values={trend.points.map((point) => point.value)} />}
                <strong>{measure(trend.best, unit)}{trend.gain > 0 && <small>{signed(1, measure(trend.gain, unit))}</small>}</strong>
              </button>
              {expanded && (
                <div className="spr-detail" data-progress-curve>
                  {single ? <p className="text-sm text-foreground-muted">{p("trends.needMore")}</p>
                    : <Curve points={trend.points} format={(value) => measure(value, unit)} label={p("trends.curve", { name, from: measure(trend.first, unit), to: measure(last, unit) })} />}
                  <div className="spr-numbers">
                    <dl>
                      <div><dt>{p("trends.record")}</dt><dd>{record.reps ? ltr(`${measure(record.value, unit)} × ${record.reps}`) : measure(record.value, unit)}<small>{day(record.date)}</small></dd></div>
                      {exercise.est1RM ? <div><dt>{p("trends.est1RM")}</dt><dd>{measure(exercise.est1RM, unit)}</dd></div> : null}
                      {!single && <div><dt>{p("trends.gain")}</dt><dd>{trend.gain > 0 ? signed(1, measure(trend.gain, unit)) : "="}</dd></div>}
                    </dl>
                    {action?.(exercise)}
                  </div>
                  {weak && <p className="mt-2.5 text-sm">{p(unit === "kg" ? "trends.adviceLoad" : "trends.adviceReps")}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {foldable && <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="spr-more">{all ? p("trends.less") : p("trends.more", { count: rows.length - ROWS_SHOWN })}</button>}
    </RevealBlock>
  );
}

/** Points in a 100 × 100 box, oldest first; a flat line sits in the middle. */
function plot(values: number[]) {
  const low = Math.min(...values), high = Math.max(...values);
  return values.map((value, i) => [(i / Math.max(1, values.length - 1)) * 100, high === low ? 50 : 100 - ((value - low) / (high - low)) * 100] as const);
}
const path = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}`;

function Sparkline({ values }: { values: number[] }) {
  const points = plot(values);
  return (
    <span className="spr-spark" aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={path(points)} /></svg>
      <i style={{ top: `${points[points.length - 1][1]}%` }} />
    </span>
  );
}

/** Many points would hide the line under their dots. */
const MAX_DOTS = 20;

/** A curve that keeps its line and its text the same size at any width. `invert` draws lower values higher, for a pace. */
export function Curve({ points, format, label, invert = false }: { points: { date: string; value: number }[]; format: (value: number) => string; label: string; invert?: boolean }) {
  const { day } = useProgressText();
  const dots = plot(points.map((point) => (invert ? -point.value : point.value)));
  const last = dots.length - 1;
  const line = path(dots);
  // An end label goes under its point when the line passes just above it.
  const under = (end: readonly [number, number]) => dots.some(([x, y]) => Math.abs(x - end[0]) < 20 && y < end[1] - 4);
  const place = (end: readonly [number, number]): CSSProperties => (under(end) ? { top: `calc(${end[1]}% + 10px)` } : { bottom: `calc(${100 - end[1]}% + 10px)` });
  return (
    <div role="img" aria-label={label}>
      <div className="spr-curve" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={`${line}L100 118L0 118Z`} data-area /><path d={line} /></svg>
        {dots.map(([x, y], i) => (i === last || dots.length <= MAX_DOTS) && <i key={i} style={{ insetInlineStart: `${x}%`, top: `${y}%` }} data-last={i === last || undefined} />)}
        <b style={{ insetInlineStart: 0, ...place(dots[0]) }}>{format(points[0].value)}</b>
        <b style={{ insetInlineEnd: 0, ...place(dots[last]) }}>{format(points[last].value)}</b>
      </div>
      <div className="hp-ends" aria-hidden><span>{day(points[0].date)}</span><span>{day(points[last].date)}</span></div>
    </div>
  );
}

export type SetRow = { id: string; name: string; now: number; last: number; low: boolean };

/** Sets of the week, with a mark for the week before; `zone` shows the advised 10 to 20 sets. */
export function SetBars({ rows, zone }: { rows: SetRow[]; zone: boolean }) {
  const { p } = useProgressText();
  const axis = Math.max(zone ? 24 : 4, ...rows.flatMap((row) => [row.now + 1, row.last + 1]));
  const at = (sets: number) => `${(sets / axis) * 100}%`;
  return (
    <>
      <ul className="spr-sets">
        {rows.map((row) => (
          <li key={row.id} data-low={row.low || undefined}>
            <span className="truncate">{row.name}</span>
            <div role="img" aria-label={p("muscles.row", { name: row.name, now: row.now, last: row.last })}>
              {zone && <u style={{ insetInlineStart: at(10), width: at(10) }} />}
              <i style={{ width: at(row.now) }} />
              {row.last > 0 && <s style={{ insetInlineStart: at(row.last) }} />}
            </div>
            <strong>{row.now}</strong>
          </li>
        ))}
      </ul>
      <p className="spr-key" aria-hidden>
        {zone && <span><i data-zone />{p("muscles.zone")}</span>}
        <span><i />{p("muscles.before")}</span>
      </p>
    </>
  );
}

/** One square per session over twelve weeks, in full colour when the week reached the goal. */
export function Regularity({ dates, goal, today }: { dates: string[]; goal: number | null; today: string }) {
  const { p, date } = useProgressText();
  const { weeks } = regularity(dates.filter((item) => item <= today), goal ?? 1, parseISO(today));
  const started = weeks.findIndex((week) => week.total > 0);
  const counted = started < 0 ? [] : weeks.slice(started);
  // Weeks before the first ever session are not missed weeks.
  const earlier = dates.some((item) => item < weeks[0].start);
  const total = earlier ? weeks.length : Math.max(1, counted.length);
  const done = weeks.filter((week) => week.total >= (goal ?? 1)).length;
  const summary = goal ? p("regularity.goal", { goal, done, total }) : p("regularity.runs", { done, total });
  const rows = Math.max(4, ...weeks.map((week) => week.total));
  return (
    <RevealBlock labelledBy="progress-regularity" data-progress-regularity>
      <h2 id="progress-regularity" className="hd-title">{p("regularity.title")}</h2>
      <p className="hd-sub">{summary}</p>
      <ol className="spr-regularity" style={{ "--rows": rows } as CSSProperties} aria-hidden>
        {weeks.map((week) => <li key={week.start} data-goal={week.total >= (goal ?? 1) || undefined}>{week.total ? Array.from({ length: week.total }, (_, i) => <i key={i} />) : <i data-empty />}</li>)}
      </ol>
      <div className="hp-ends" aria-hidden><span>{date(weeks[0].start, { day: "numeric", month: "short" })}</span><span>{p("thisWeek")}</span></div>
    </RevealBlock>
  );
}

export type RecordRow = { id: string; name: string; detail: string; value: string; gain?: string | null };

export function RecordList({ title, icon, rows, empty, note }: { title: string; icon: IconName; rows: RecordRow[]; empty: string; note?: string }) {
  return (
    <RevealBlock labelledBy="progress-records" data-progress-records>
      <h2 id="progress-records" className="hd-title">{title}</h2>
      {rows.length ? (
        <ul className="spr-records">
          {rows.map((row) => (
            <li key={row.id} data-record={row.id}>
              <span className="hp-tile" aria-hidden><Icon name={icon} size={20} /></span>
              <span className="min-w-0 flex-1"><b className="block truncate">{row.name}</b><small>{row.detail}</small></span>
              <strong>{row.value}{row.gain && <small>{row.gain}</small>}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="hd-sub">{empty}</p>}
      {note && <p className="mt-2 text-[13px] text-foreground-muted">{note}</p>}
    </RevealBlock>
  );
}
