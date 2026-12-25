/**
 * Thirty weeks of made-up training, the same at every run: enough to see the Progress tabs as someone who
 * has trained for months does. The rows are added to the tables of the local mock, never to a database.
 */
export function addLongHistory({ tables, uid, discipline }) {
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return date.toLocaleDateString("sv-SE"); };
  const weekday = (new Date().getDay() + 6) % 7;
  const id = (kind, index) => `${kind}-0000-4000-8000-${String(index).padStart(12, "0")}`;
  const sessionsOf = (week) => ({ 5: 1, 9: 0, 12: 4, 17: 0 })[week] ?? (random() < 0.2 ? 2 : random() < 0.75 ? 3 : 4);
  const workouts = [];
  const sets = [];
  const runs = [];
  let count = 0;
  const strength = [
    ["Squat", "Jambes", 70, 0.9], ["Développé couché barre", "Pectoraux", 55, 0.6], ["Soulevé de terre", "Dos", 85, 1.2], ["Développé militaire", "Épaules", 40, 0], ["Rowing haltère", "Dos", 22.5, 0.4], ["Curl biceps", "Biceps", 10, 0.15],
  ];
  // Oldest week first; nothing after today.
  for (let week = 30; week >= 1; week -= 1) {
    const total = sessionsOf(week);
    for (let session = 0; session < total; session += 1) {
      const offset = weekday + week * 7 - [0, 2, 4, 5][session];
      const key = id("71717171", count);
      const created_at = `${day(offset)}T18:00:00Z`;
      const progress = 30 - week;
      const row = { id: key, user_id: uid, workout_date: day(offset), duration_minutes: 45 + Math.round(random() * 25), intensity: 3, notes: null, muscle_groups: [], template_id: null, calisthenics_program_session_id: null, discipline, created_at };
      if (discipline === "strength") {
        workouts.push({ ...row, activity: ["Jambes & Dos", "Haut du corps", "Full body", "Bras"][session] });
        const chosen = [[0, 2, 4], [1, 3, 5], [0, 1, 4], [3, 5]][session];
        chosen.forEach((index, exercise_position) => {
          const [exercise_name, muscle_group, start, gain] = strength[index];
          for (let set_number = 1; set_number <= 4; set_number += 1) sets.push({ id: id("72727272", sets.length), user_id: uid, workout_id: key, exercise_name, muscle_group, exercise_position, set_number, reps: 8, weight_kg: Math.round((start + gain * progress) / 2.5) * 2.5, created_at });
        });
      } else if (discipline === "calisthenics") {
        workouts.push({ ...row, activity: ["Tirage", "Poussée", "Full body", "Gainage"][session] });
        const [push, pull, core] = tables.calisthenics_exercises;
        const chosen = [[pull, core], [push, core], [push, pull, core], [core]][session];
        chosen.forEach((exercise, exercise_position) => {
          const hold = exercise.measurement_type === "hold";
          for (let set_number = 1; set_number <= 4; set_number += 1) {
            sets.push({ id: id("73737373", sets.length), user_id: uid, workout_id: key, exercise_id: exercise.id, exercise_name: exercise.name_fr, exercise_position, set_number, reps: hold ? null : (exercise === push ? 14 + Math.round(progress * 0.6) : 5 + Math.min(4, Math.round(progress * 0.3))) - (set_number > 2 ? 1 : 0), hold_seconds: hold ? 35 + progress * 2 : null, assistance_kg: null, added_weight_kg: null, variation: "", notes: null, created_at });
          }
        });
      } else {
        const long = session === 2;
        const distance_km = Math.round((long ? 9 + random() * 5 : 4.5 + random() * 3) * 10) / 10;
        const duration_seconds = Math.round(distance_km * (372 - progress * 1.3 + random() * 12));
        const run_type = ["easy", "tempo", "long", "interval"][session];
        workouts.push({ ...row, activity: "Course", duration_minutes: Math.round(duration_seconds / 60) });
        runs.push({ workout_id: key, user_id: uid, name: "Course", run_type, distance_km, duration_seconds, elevation_gain_m: Math.round(random() * 180), average_heart_rate: null, cadence_spm: null, created_at });
      }
      count += 1;
    }
  }
  tables.workouts.push(...workouts);
  tables.workouts.sort((a, b) => b.workout_date.localeCompare(a.workout_date) || b.created_at.localeCompare(a.created_at));
  const target = { strength: "workout_sets", calisthenics: "calisthenics_sets", running: "running_sessions" }[discipline];
  tables[target].push(...(discipline === "running" ? runs : sets));
  tables[target].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const added = new Set(workouts.map((workout) => workout.id));
  /** Takes the rows out again, for the checks that follow. */
  const undo = () => {
    tables.workouts.splice(0, Infinity, ...tables.workouts.filter((row) => !added.has(row.id)));
    tables[target].splice(0, Infinity, ...tables[target].filter((row) => !added.has(row.workout_id)));
  };
  return { sessions: count, undo };
}
