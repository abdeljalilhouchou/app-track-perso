"use client";

import { useMemo, type CSSProperties } from "react";
import { RevealBlock } from "@/components/habits/reveal-block";
import { Curve, Landmarks, NextTarget, RecordList, Regularity, useRhythmMarks, type RecordRow } from "@/components/sport/progress/progress-parts";
import { SportProgress } from "@/components/sport/progress/sport-progress";
import { useProgressText } from "@/components/sport/progress/use-progress-text";
import { RUN_TYPE_COLORS } from "@/lib/running/colors";
import { formatPace, previousBest, RUN_TYPES, type computeRunningStats, type RunningGoals, type RunningRun } from "@/lib/running/stats";
import { bestMonth, nextRound, type Bar, type SportSession, type Totals } from "@/lib/sport-progress";
import { formatClock } from "./format";

/** Under this many seconds per km, a change of pace is only noise. */
const STEADY = 3;
const NO_RECORDS: string[] = [];
const paceOf = (total: Totals | Bar) => (total.value > 0 ? total.seconds / total.value : null);

/** Running › Progress: distance and its weeks, the next time or distance to reach, pace, records and kinds of runs. */
export function RunningProgress({ runs, stats, goals }: { runs: RunningRun[]; stats: ReturnType<typeof computeRunningStats>; goals: RunningGoals | null }) {
  const { t, p, n, ltr, noun, counted, signed, duration, day, monthName } = useProgressText();
  const w = (name: string) => t(`sport.runningUi.v3.${name}`);
  const { today } = stats;
  const sessions = useMemo<SportSession[]>(() => runs.filter((run) => run.workout_date <= today)
    .map((run) => ({ date: run.workout_date, name: run.name, value: run.distance_km, seconds: run.duration_seconds, sets: 0, hold: 0, groups: {} })), [runs, today]);
  const dates = sessions.map((session) => session.date);
  const rhythm = useRhythmMarks(dates, today, "runs", null);
  const km = (value: number, digits = 1) => ltr(`${n(value, digits)} km`);
  const clock = (seconds: number) => ltr(formatClock(seconds));
  /** "18 s", then "1:12". */
  const gap = (seconds: number) => (seconds < 60 ? ltr(`${Math.round(seconds)} s`) : clock(seconds));

  const distances = [
    { id: "1k", km: 1, run: stats.comparable1k, target: null },
    { id: "5k", km: 5, run: stats.comparable5k, target: goals?.target_5k_seconds ?? null },
    { id: "10k", km: 10, run: stats.comparable10k, target: goals?.target_10k_seconds ?? null },
  ];
  const records = useMemo<{ id: string; km: number; run: RunningRun; before: number | null }[]>(() => ([["1k", 1, stats.comparable1k], ["5k", 5, stats.comparable5k], ["10k", 10, stats.comparable10k]] as const)
    .flatMap(([id, distance, run]) => (run ? [{ id, km: distance, run, before: previousBest(runs, distance, run) }] : [])), [runs, stats]);
  const recordRows: RecordRow[] = records.map(({ id, km: distance, run, before }) => ({
    id, name: km(distance, 0), value: clock(run.duration_seconds),
    detail: distance > 1 ? `${day(run.workout_date)} · ${clock(run.duration_seconds / run.distance_km)} ${p("perKm")}` : day(run.workout_date),
    gain: before ? signed(-1, gap(before - run.duration_seconds)) : null,
  }));

  // The closest time still to beat, else the next round distance.
  const time = distances.flatMap(({ km: distance, run, target }) => (run && target && run.duration_seconds > target ? [{ distance, run, target, left: run.duration_seconds - target }] : []))
    .sort((a, b) => b.target / b.run.duration_seconds - a.target / a.run.duration_seconds)[0];
  const longest = stats.longestDistance;
  const further = longest ? nextRound(longest.distance_km, "km") : null;
  const next = time ? (
    <NextTarget icon="person-simple-run" share={time.target / time.run.duration_seconds}
      title={p("next.time", { left: gap(time.left), distance: km(time.distance, 0), time: clock(time.target) })}
      detail={p("next.timeDetail", { record: clock(time.run.duration_seconds), date: day(time.run.workout_date) })} />
  ) : longest && further ? (
    <NextTarget icon="person-simple-run" share={longest.distance_km / further}
      title={p("next.distance", { left: km(further - longest.distance_km), target: km(further) })}
      detail={p("next.distanceDetail", { record: km(longest.distance_km), date: day(longest.workout_date) })} />
  ) : null;

  const month = bestMonth(sessions);
  const climb = runs.reduce<RunningRun | null>((best, run) => ((run.elevation_gain_m ?? 0) > (best?.elevation_gain_m ?? 0) ? run : best), null);
  const longestIn = (bar: Bar) => Math.max(0, ...sessions.filter((session) => session.date >= bar.from && session.date <= bar.to).map((session) => session.value));

  return (
    <SportProgress
      sport="running" sessions={sessions} records={NO_RECORDS} today={today} unit="km" goal={goals?.weekly_distance_km}
      facts={({ total, before }) => {
        const more = before ? total.sessions - before.sessions : 0;
        const [now, then] = [paceOf(total), before && paceOf(before)];
        const faster = now && then ? Math.round(then - now) : 0;
        return [
          { id: "runs", value: n(total.sessions, 0), label: noun("runs", total.sessions), change: more ? { text: signed(more, n(Math.abs(more), 0)), good: more > 0 } : null },
          { id: "pace", value: now ? ltr(formatPace(now)) : "—", label: p("perKm"), change: faster ? { text: signed(-faster, `${Math.abs(faster)} s`), good: faster > 0 } : null },
          { id: "time", value: duration(total.seconds), label: p("runTime") },
        ];
      }}
      detail={(bar) => [counted("runs", bar.sessions), duration(bar.seconds), `${ltr(formatPace(paceOf(bar)))} ${p("perKm")}`].join(", ")}
      rows={(bar) => [
        { label: p("duel.rows.runs"), weight: bar.sessions, text: n(bar.sessions, 0) },
        { label: p("duel.rows.time"), weight: bar.seconds, text: duration(bar.seconds) },
        // The longer bar is the faster week.
        { label: p("duel.rows.pace"), weight: bar.value / bar.seconds, text: ltr(formatPace(paceOf(bar))) },
        { label: p("duel.rows.perRun"), weight: bar.value / bar.sessions, text: km(bar.value / bar.sessions) },
      ]}
      gains={() => []}
      reasons={(best, worst) => { const [far, near] = [longestIn(best), longestIn(worst)]; return best.sessions > worst.sessions && far > near * 1.2 ? [p("duel.longest", { value: km(far) })] : []; }}
      next={next}
    >
      {(from, report) => {
        const paces = report.bars.filter((bar) => bar.value > 0).map((bar) => ({ date: bar.from, value: paceOf(bar)! }));
        const gain = paces.length > 1 ? Math.round(paces[0].value - paces[paces.length - 1].value) : 0;
        const trend = gain >= STEADY ? "faster" : gain <= -STEADY ? "slower" : "steady";
        const shown = runs.filter((run) => run.workout_date >= from && run.workout_date <= today);
        const types = RUN_TYPES.map((type) => ({ type, count: shown.filter((run) => run.run_type === type).length })).filter((item) => item.count > 0).sort((a, b) => b.count - a.count);
        return (
          <>
            <Landmarks marks={[
              { icon: "road-horizon", label: p("marks.longest"), value: longest ? km(longest.distance_km) : p("marks.none"), detail: longest ? p("marks.on", { name: duration(longest.duration_seconds), date: day(longest.workout_date) }) : undefined },
              { icon: "calendar-check", label: p("marks.month"), value: month ? km(month.value, month.value >= 100 ? 0 : 1) : p("marks.none"), detail: month ? `${monthName(`${month.month}-15`)}, ${counted("runs", month.sessions)}` : undefined },
              rhythm.streak,
              climb ? { icon: "mountains", label: p("marks.climb"), value: ltr(`${n(climb.elevation_gain_m!, 0)} m`), detail: p("marks.on", { name: km(climb.distance_km), date: day(climb.workout_date) }) } : rhythm.pause,
            ]} />

            <RevealBlock labelledBy="run-progress-pace" data-run-pace={trend}>
              <h2 id="run-progress-pace" className="hd-title">{paces.length > 1 ? p(`pace.title.${trend}`) : t("sport.runningUi.pace")}</h2>
              <p className="hd-sub">{paces.length > 1 ? `${p(`pace.${trend}`, { seconds: Math.abs(gain) })} ${p("pace.hint")}` : p("pace.few")}</p>
              {paces.length > 1 && <Curve invert points={paces} format={(value) => ltr(formatPace(value))} label={p("pace.curve", { from: formatPace(paces[0].value), to: formatPace(paces[paces.length - 1].value) })} />}
            </RevealBlock>

            <RecordList title={p("records.all")} icon="timer" rows={recordRows} empty={w("noRecord")} note={t("sport.runningUi.toleranceNote")} />

            <RevealBlock labelledBy="run-progress-types" data-run-types-split>
              <h2 id="run-progress-types" className="hd-title">{p("types.title")}</h2>
              {types.length ? (
                <>
                  <div className="spr-split" aria-hidden>{types.map((item) => <i key={item.type} style={{ flexGrow: item.count, background: RUN_TYPE_COLORS[item.type] }} />)}</div>
                  <ul className="spr-legend">{types.map((item) => <li key={item.type} style={{ "--dot": RUN_TYPE_COLORS[item.type] } as CSSProperties}>{t(`sport.runningUi.runTypes.${item.type}`)}<b>{item.count}</b></li>)}</ul>
                </>
              ) : <p className="hd-sub">{p("types.empty")}</p>}
            </RevealBlock>

            <Regularity dates={dates} goal={goals?.weekly_runs ?? null} today={today} />
          </>
        );
      }}
    </SportProgress>
  );
}
