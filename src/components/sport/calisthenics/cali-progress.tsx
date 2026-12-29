"use client";

import type { ReactNode } from "react";
import { format, parseISO, subDays } from "date-fns";
import { RevealBlock } from "@/components/habits/reveal-block";
import { ExerciseTrends, Landmarks, NextTarget, Regularity, SetBars, useRhythmMarks } from "@/components/sport/progress/progress-parts";
import { SportProgress } from "@/components/sport/progress/sport-progress";
import { useProgressText } from "@/components/sport/progress/use-progress-text";
import type { CalisthenicsData, WorkoutDay } from "@/lib/calisthenics/data";
import { activeStep, GOAL_DAYS, readyForNextStep, stepProgress } from "@/lib/calisthenics/skills";
import { closestTarget, missingGroups, type Exercise, type SportSession } from "@/lib/sport-progress";
import { recordDates } from "@/lib/strength-progress";
import type { CalisthenicsSet } from "@/types/database";

/** Best set of each session, per exercise; repetitions and seconds held are two separate stories. */
function toExercises(workouts: WorkoutDay[], setsByWorkout: Map<string, CalisthenicsSet[]>, nameOf: (set: CalisthenicsSet) => string): Exercise[] {
  const found = new Map<string, Exercise>();
  const oldestFirst = [...workouts].sort((a, b) => a.workout_date.localeCompare(b.workout_date));
  for (const workout of oldestFirst) {
    const best = new Map<string, { set: CalisthenicsSet; unit: "reps" | "s"; value: number }>();
    for (const set of setsByWorkout.get(workout.id) ?? []) {
      for (const [unit, value] of [["reps", set.reps], ["s", set.hold_seconds]] as const) {
        const key = `${set.exercise_id ?? set.exercise_name}:${unit}`;
        if (value && value > (best.get(key)?.value ?? 0)) best.set(key, { set, unit, value });
      }
    }
    for (const [key, { set, unit, value }] of best) {
      const exercise = found.get(key) ?? { key, name: nameOf(set), unit, points: [], record: { value: 0, date: "" } };
      exercise.points.push({ date: workout.workout_date, value });
      if (value > exercise.record.value) exercise.record = { value, date: workout.workout_date };
      found.set(key, exercise);
    }
  }
  return [...found.values()];
}

/** The skill step closest to being mastered, or one ready for the next step. */
function nextStep(skills: CalisthenicsData["skills"]) {
  return skills.flatMap((skill) => {
    const index = activeStep(skill) - 1;
    const step = skill.progression_steps[index];
    if (!step) return [];
    const progress = stepProgress(skill, index);
    const ready = readyForNextStep(skill);
    if (progress.mastered && !ready) return [];
    return [{ skill, step, progress, ready, share: ready ? 1 : progress.best >= progress.goal ? 0.9 + progress.days / 100 : (progress.best / progress.goal) * 0.9 }];
  }).sort((a, b) => b.share - a.share)[0] ?? null;
}

/** Calisthenics › Progress. The skills keep their own block, given as `skills`. */
export function CaliProgress({ data, setsByWorkout, history, nameOf, categoryOf, categoryLabel, balance, skills, today }: {
  data: CalisthenicsData;
  setsByWorkout: Map<string, CalisthenicsSet[]>;
  /** With what Strength recorded on the shared exercises: for the curves and the records. */
  history: { workouts: WorkoutDay[]; byWorkout: Map<string, CalisthenicsSet[]> };
  nameOf: (set: CalisthenicsSet) => string;
  categoryOf: (set: CalisthenicsSet) => string | undefined;
  categoryLabel: (category: string) => string;
  balance: { category: string; sets: number; last: number }[];
  skills: ReactNode;
  today: string;
}) {
  const { p, n, noun, counted, signed, duration, held, measure, day } = useProgressText();
  const workouts = data.workouts.filter((workout) => workout.workout_date <= today);
  const logged: SportSession[] = workouts.map((workout) => {
    const session: SportSession = { date: workout.workout_date, name: workout.activity, value: 0, seconds: workout.duration_minutes * 60, sets: 0, hold: 0, groups: {} };
    for (const set of setsByWorkout.get(workout.id) ?? []) {
      session.value += set.reps ?? 0;
      session.hold += set.hold_seconds ?? 0;
      session.sets += 1;
      const category = categoryOf(set);
      if (category) session.groups[category] = (session.groups[category] ?? 0) + 1;
    }
    return session;
  });
  // Only holds, or sessions without their sets: hours are counted instead of repetitions.
  const counting = logged.some((session) => session.value > 0);
  const sessions = counting ? logged : logged.map((session) => ({ ...session, value: session.seconds }));
  const exercises = toExercises(history.workouts.filter((workout) => workout.workout_date <= today), history.byWorkout, nameOf);
  const beaten = exercises.flatMap((exercise) => recordDates(exercise.points.map((point) => ({ date: point.date, topWeight: point.value, est1RM: 0 }))));
  const dates = sessions.map((session) => session.date);
  const rhythm = useRhythmMarks(dates, today, "sessions", null);

  const biggest = sessions.reduce<SportSession | null>((best, session) => (session.value > (best?.value ?? 0) ? session : best), null);
  const longestHold = exercises.filter((exercise) => exercise.unit === "s").sort((a, b) => b.record.value - a.record.value)[0];
  const step = nextStep(data.skills);
  const target = step ? null : closestTarget(exercises, format(subDays(parseISO(today), 42), "yyyy-MM-dd"));

  let next: ReactNode = null;
  if (step) {
    const unit = step.skill.measurement_type === "hold" ? "s" : "reps";
    const { goal, best, days } = step.progress;
    const detail = p("next.stepDetail", { skill: step.skill.name, best: measure(best, unit), goal: measure(goal, unit), done: days, total: GOAL_DAYS });
    const [title, text] = step.ready ? [p("next.ready", { step: step.step }), p("next.readyDetail", { skill: step.skill.name })]
      : best >= goal ? [p("next.step", { left: counted("days", GOAL_DAYS - days), step: step.step }), detail]
        : best > 0 ? [p("next.step", { left: measure(goal - best, unit), step: step.step }), detail]
          : [p("next.stepStart", { goal: measure(goal, unit), step: step.step }), p("next.stepStartDetail", { skill: step.skill.name })];
    next = <NextTarget icon="timer" share={step.ready ? 1 : best >= goal ? days / GOAL_DAYS : best / goal} title={title} detail={text} />;
  } else if (target) {
    const { exercise } = target;
    next = <NextTarget icon="target" share={exercise.record.value / target.target}
      title={p("next.round", { left: measure(target.target - exercise.record.value, exercise.unit), target: measure(target.target, exercise.unit) })}
      detail={p("next.record", { name: exercise.name, record: measure(exercise.record.value, exercise.unit), date: day(exercise.record.date) })} />;
  }

  // A family at less than a third of the busiest one lags behind.
  const most = Math.max(0, ...balance.map((row) => row.sets));
  const rows = [...balance].sort((a, b) => b.sets - a.sets).map((row) => ({ id: row.category, name: categoryLabel(row.category), now: row.sets, last: row.last, low: most > 0 && row.sets < most / 3 }));
  const low = rows.filter((row) => row.low);

  return (
    <SportProgress
      sport="calisthenics" sessions={sessions} records={beaten} today={today} unit={counting ? "reps" : "h"}
      facts={({ total, before }) => {
        const more = before ? total.sessions - before.sessions : 0;
        return [
          { id: "sessions", value: n(total.sessions, 0), label: noun("sessions", total.sessions), change: more ? { text: signed(more, n(Math.abs(more), 0)), good: more > 0 } : null },
          total.hold ? { id: "hold", value: held(total.hold), label: p("hold") } : { id: "time", value: total.sessions ? duration(total.seconds / total.sessions) : "—", label: p("perSession") },
          { id: "records", value: n(total.records, 0), label: noun("records", total.records) },
        ];
      }}
      detail={(bar) => [counted("sessions", bar.sessions), ...(bar.hold ? [`${held(bar.hold)} ${p("hold")}`] : []), duration(bar.seconds)].join(", ")}
      rows={(bar) => [
        { label: p("duel.rows.sessions"), weight: bar.sessions, text: n(bar.sessions, 0) },
        { label: p("duel.rows.hold"), weight: bar.hold, text: bar.hold ? held(bar.hold) : "0" },
        { label: p("duel.rows.time"), weight: bar.seconds, text: duration(bar.seconds) },
        { label: p("duel.rows.records"), weight: bar.records, text: n(bar.records, 0) },
      ]}
      gains={(best, worst) => (best.hold > worst.hold ? [`${held(best.hold - worst.hold)} ${p("hold")}`] : [])}
      reasons={(best, worst) => { const missing = missingGroups(sessions, best, worst); return missing.length ? [p("duel.missing", { list: missing.slice(0, 3).map(categoryLabel).join(", ") })] : []; }}
      next={next}
    >
      {(from) => (
        <>
          {skills}
          <Landmarks marks={[
            { icon: "stack", label: p("marks.biggest"), value: biggest ? (counting ? counted("reps", biggest.value) : duration(biggest.value)) : p("marks.none"), detail: biggest ? p("marks.on", { name: biggest.name, date: day(biggest.date) }) : undefined },
            longestHold ? { icon: "timer", label: p("marks.hold"), value: held(longestHold.record.value), detail: p("marks.on", { name: longestHold.name, date: day(longestHold.record.date) }) } : rhythm.weekday,
            rhythm.streak, rhythm.pause,
          ]} />
          <ExerciseTrends sport="calisthenics" exercises={exercises} from={from} />
          <RevealBlock labelledBy="cali-week-balance" data-cali-week-balance>
            <h2 id="cali-week-balance" className="hd-title">{p("balance.title")}</h2>
            <p className="hd-sub">{low.length ? p("balance.low", { list: low.map((row) => row.name).join(", ") }) : p("balance.hint")}</p>
            <SetBars zone={false} rows={rows} />
          </RevealBlock>
          <Regularity dates={dates} goal={data.weeklyGoal} today={today} />
        </>
      )}
    </SportProgress>
  );
}
