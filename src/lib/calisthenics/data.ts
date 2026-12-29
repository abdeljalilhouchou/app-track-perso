import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getProfilePreferences } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { isLanguage, type Language } from "@/lib/language";
import { isCalisthenicsSchemaReady } from "@/lib/calisthenics/config";
import { asCaliSets, caliKeyOf } from "@/lib/exercises/shared";
import type {
  CalisthenicsExercise,
  CalisthenicsProgram,
  CalisthenicsProgramExercise,
  CalisthenicsProgramSession,
  CalisthenicsSet,
  CalisthenicsSkill,
  CalisthenicsSkillLog,
  Workout,
} from "@/types/database";

export type WorkoutDay = Pick<Workout, "id" | "workout_date" | "created_at">;

export type CalisthenicsData = {
  language: Language;
  /** Sessions a week the user aims for, shared with the Sport hub. */
  weeklyGoal: number;
  exercises: CalisthenicsExercise[];
  programs: (CalisthenicsProgram & {
    sessions: (CalisthenicsProgramSession & { exercises: CalisthenicsProgramExercise[] })[];
  })[];
  workouts: Workout[];
  sets: CalisthenicsSet[];
  /** What Strength recorded on the exercises both modules share: for the last time, the records and the curves only. */
  shared: { workouts: WorkoutDay[]; sets: CalisthenicsSet[] };
  skills: (CalisthenicsSkill & { logs: CalisthenicsSkillLog[] })[];
};

export async function loadCalisthenicsData(): Promise<CalisthenicsData | null> {
  if (!isCalisthenicsSchemaReady()) return null;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [profile, exercises, programs, sessions, programExercises, workouts, sets, skills, logs, otherWorkouts, strengthSets] = await Promise.all([
    getProfilePreferences(),
    fetchAllRows((from, to) => supabase.from("calisthenics_exercises").select("*")
      .order("category").order("exercise_key").range(from, to)),
    fetchAllRows((from, to) => supabase.from("calisthenics_programs").select("*")
      .eq("user_id", user.id).order("created_at", { ascending: false }).order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("calisthenics_program_sessions").select("*")
      .eq("user_id", user.id).order("position").order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("calisthenics_program_exercises").select("*")
      .eq("user_id", user.id).order("position").order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("workouts").select("*")
      .eq("user_id", user.id).eq("discipline", "calisthenics")
      .order("workout_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => supabase.from("calisthenics_sets").select("*")
      .eq("user_id", user.id).order("workout_id").order("exercise_position").order("set_number").range(from, to)),
    fetchAllRows((from, to) => supabase.from("calisthenics_skills").select("*")
      .eq("user_id", user.id).order("updated_at", { ascending: false }).order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("calisthenics_skill_logs").select("*")
      .eq("user_id", user.id).order("logged_on", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => supabase.from("workouts").select("id, workout_date, created_at, discipline")
      .eq("user_id", user.id).order("workout_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to)),
    fetchAllRows((from, to) => supabase.from("workout_sets").select("workout_id, exercise_name, exercise_position, set_number, reps, weight_kg")
      .eq("user_id", user.id).order("workout_id").order("exercise_position").order("set_number").order("id").range(from, to)),
  ]);
  if (profile.error) throw new Error("Impossible de charger les préférences de langue.");

  const strengthDays = new Map(otherWorkouts.filter((workout) => workout.discipline !== "calisthenics" && workout.discipline !== "running").map((workout) => [workout.id, workout]));
  const shared = asCaliSets(strengthSets.filter((set) => strengthDays.has(set.workout_id) && caliKeyOf(set.exercise_name)), exercises);
  const sharedDays = new Set(shared.map((set) => set.workout_id));

  return {
    language: isLanguage(profile.data?.language) ? profile.data.language : "fr",
    weeklyGoal: profile.data?.sport_weekly_goal ?? 3,
    exercises,
    programs: programs.map((program) => ({
      ...program,
      sessions: sessions.filter((session) => session.program_id === program.id).map((session) => ({
        ...session,
        exercises: programExercises.filter((exercise) => exercise.program_session_id === session.id),
      })),
    })),
    workouts: workouts as Workout[],
    sets,
    shared: { sets: shared, workouts: [...strengthDays.values()].filter((workout) => sharedDays.has(workout.id)).map(({ id, workout_date, created_at }) => ({ id, workout_date, created_at })) },
    skills: skills.map((skill) => ({ ...skill, logs: logs.filter((log) => log.skill_id === skill.id) })),
  };
}
