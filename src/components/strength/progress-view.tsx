"use client";

import { useMemo } from "react";
import { format, parseISO, subDays } from "date-fns";
import { RevealBlock } from "@/components/habits/reveal-block";
import { ExerciseGuideButton } from "@/components/sport/exercises/exercise-guide-button";
import { ExerciseTrends, Landmarks, NextTarget, RecordList, Regularity, SetBars, useRhythmMarks } from "@/components/sport/progress/progress-parts";
import { SportProgress } from "@/components/sport/progress/sport-progress";
import { useProgressText } from "@/components/sport/progress/use-progress-text";
import { closestTarget, missingGroups, recordGain, type Exercise, type SportSession } from "@/lib/sport-progress";
import { muscleGroupI18nPath } from "@/lib/strength";
import { recordDates } from "@/lib/strength-progress";
import type { ExerciseSummary, MuscleWeek } from "@/lib/strength-stats";

/** An exercise is followed by its top load, or by its repetitions when it was never loaded. */
function toExercise({ key, name, sessions, records }: ExerciseSummary): Exercise | null {
  if (records.maxWeight) {
    const { weight, reps, date } = records.maxWeight;
    return {
      key, name, unit: "kg",
      points: sessions.filter((session) => session.topWeight > 0).map((session) => ({ date: session.date, value: session.topWeight, score: session.est1RM })),
      record: { value: weight, reps, date }, est1RM: records.best1RM?.value,
    };
  }
  const points = sessions.filter((session) => session.topReps > 0).map((session) => ({ date: session.date, value: session.topReps }));
  if (!points.length) return null;
  const best = points.reduce((a, b) => (b.value > a.value ? b : a));
  return { key, name, unit: "reps", points, record: { value: best.value, date: best.date } };
}

/** Under this many sets in a week, a muscle has little reason to grow. */
const ENOUGH_SETS = 10;

export function ProgressView({ sessions: logged, exercises: summaries, weeklyMuscles, weeklyGoal, today }: { sessions: SportSession[]; exercises: ExerciseSummary[]; weeklyMuscles: MuscleWeek[]; weeklyGoal: number; today: string }) {
  const { t, p, n, noun, counted, signed, duration, measure, day, ltr } = useProgressText();
  // Without a single load logged, the tab counts hours instead of kilos.
  const loaded = logged.some((session) => session.value > 0);
  const sessions = useMemo(() => logged.filter((session) => session.date <= today).map((session) => (loaded ? session : { ...session, value: session.seconds })), [logged, loaded, today]);
  const exercises = useMemo(() => summaries.flatMap((summary) => toExercise(summary) ?? []), [summaries]);
  const beaten = useMemo(() => summaries.flatMap((summary) => recordDates(summary.sessions)), [summaries]);
  const dates = sessions.map((session) => session.date);
  const rhythm = useRhythmMarks(dates, today, "sessions", weeklyGoal);

  const muscleLabel = (group: string) => {
    const path = muscleGroupI18nPath(group);
    return path ? t(path) : group;
  };
  const weight = (kg: number) => ltr(kg >= 1000 ? `${n(kg / 1000)} t` : `${n(kg, 0)} kg`);
  const biggest = sessions.reduce<SportSession | null>((best, session) => (session.value > (best?.value ?? 0) ? session : best), null);
  const target = closestTarget(exercises, format(subDays(parseISO(today), 42), "yyyy-MM-dd"));
  const lastRecords = exercises.filter((exercise) => exercise.unit === "kg").sort((a, b) => b.record.date.localeCompare(a.record.date)).slice(0, 5);

  const trained = weeklyMuscles.filter((muscle) => muscle.thisWeekSets > 0).sort((a, b) => b.thisWeekSets - a.thisWeekSets);
  const resting = weeklyMuscles.filter((muscle) => muscle.thisWeekSets === 0 && muscle.lastWeekSets > 0);
  const setsNow = weeklyMuscles.reduce((sum, muscle) => sum + muscle.thisWeekSets, 0);
  const setsBefore = weeklyMuscles.reduce((sum, muscle) => sum + muscle.lastWeekSets, 0);

  return (
    <div className="mx-auto max-w-2xl">
      <SportProgress
        sport="strength" sessions={sessions} records={beaten} today={today} unit={loaded ? "kg" : "h"}
        facts={({ total, before }) => {
          const more = before ? total.sessions - before.sessions : 0;
          return [
            { id: "sessions", value: n(total.sessions, 0), label: noun("sessions", total.sessions), change: more ? { text: signed(more, n(Math.abs(more), 0)), good: more > 0 } : null },
            { id: "time", value: total.sessions ? duration(total.seconds / total.sessions) : "—", label: p("perSession") },
            { id: "records", value: n(total.records, 0), label: noun("records", total.records) },
          ];
        }}
        detail={(bar) => [counted("sessions", bar.sessions), ...(bar.sets ? [counted("sets", bar.sets)] : []), duration(bar.seconds)].join(", ")}
        rows={(bar) => [
          { label: p("duel.rows.sessions"), weight: bar.sessions, text: n(bar.sessions, 0) },
          { label: p("duel.rows.sets"), weight: bar.sets, text: n(bar.sets, 0) },
          { label: p("duel.rows.time"), weight: bar.seconds, text: duration(bar.seconds) },
          { label: p("duel.rows.records"), weight: bar.records, text: n(bar.records, 0) },
        ]}
        gains={(best, worst) => (best.sets > worst.sets ? [counted("sets", best.sets - worst.sets)] : [])}
        reasons={(best, worst) => { const missing = missingGroups(sessions, best, worst); return missing.length ? [p("duel.missing", { list: missing.slice(0, 3).map(muscleLabel).join(", ") })] : []; }}
        next={target && (
          <NextTarget icon="barbell" share={target.exercise.record.value / target.target}
            title={p("next.round", { left: measure(target.target - target.exercise.record.value, target.exercise.unit), target: measure(target.target, target.exercise.unit) })}
            detail={p("next.record", { name: target.exercise.name, record: target.exercise.record.reps ? ltr(`${measure(target.exercise.record.value, "kg")} × ${target.exercise.record.reps}`) : measure(target.exercise.record.value, target.exercise.unit), date: day(target.exercise.record.date) })} />
        )}
      >
        {(from) => (
          <>
            <Landmarks marks={[
              { icon: "stack", label: p("marks.biggest"), value: biggest ? (loaded ? weight(biggest.value) : duration(biggest.value)) : p("marks.none"), detail: biggest ? p("marks.on", { name: biggest.name, date: day(biggest.date) }) : undefined },
              rhythm.weekday, rhythm.streak, rhythm.pause,
            ]} />
            <ExerciseTrends sport="strength" exercises={exercises} from={from} action={(exercise) => <ExerciseGuideButton name={exercise.name} />} />

            <RevealBlock labelledBy="progress-muscles" data-progress-muscles>
              <h2 id="progress-muscles" className="hd-title">{p("muscles.title")}</h2>
              <p className="hd-sub">{weeklyMuscles.length ? p("muscles.total", { sets: counted("sets", setsNow), last: setsBefore }) : p("muscles.empty")}</p>
              {trained.length > 0 && <SetBars zone rows={trained.map((muscle) => ({ id: muscle.muscle, name: muscleLabel(muscle.muscle), now: muscle.thisWeekSets, last: muscle.lastWeekSets, low: muscle.thisWeekSets < ENOUGH_SETS }))} />}
              {resting.length > 0 && (
                <div className="mt-4" data-progress-untrained>
                  <p className="text-[13px] text-foreground-muted">{p("muscles.rest")}</p>
                  <ul className="spr-chips">
                    {resting.map((muscle) => <li key={muscle.muscle}><b>{muscleLabel(muscle.muscle)}</b> {p("muscles.restCount", { sets: counted("sets", muscle.lastWeekSets) })}</li>)}
                  </ul>
                </div>
              )}
            </RevealBlock>

            <Regularity dates={dates} goal={weeklyGoal} today={today} />
            <RecordList title={p("records.last")} icon="barbell" empty={p("records.empty")} rows={lastRecords.map(({ key, name, points, record }) => {
              const gain = recordGain(points, record);
              return { id: key, name, detail: day(record.date), value: ltr(`${measure(record.value, "kg")} × ${record.reps}`), gain: gain ? signed(1, measure(gain, "kg")) : null };
            })} />
          </>
        )}
      </SportProgress>
    </div>
  );
}
