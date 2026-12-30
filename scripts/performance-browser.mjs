import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, writeFile, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { sourceLoader } from "./test-source-loader.mjs";

// Offline application QA: all auth/data use this local fixture server. Never
// reads .env files or connects to Supabase. Requires local Microsoft Edge.
const require = createRequire(import.meta.url);
const exercisePremiumV4 = process.argv.includes("--exercise-premium-v4");
const sportModules = process.argv.includes("--sport-modules");
const authIntro = process.argv.includes("--auth-intro");
const sessionCards = process.argv.includes("--session-cards");
const accountMenu = process.argv.includes("--account-menu");
const mood = process.argv.includes("--mood");
const reviewMode = process.argv.includes("--review");
const notificationsMode = process.argv.includes("--notifications");
const guideMode = process.argv.includes("--guide");
const toastsMode = process.argv.includes("--toasts");
const offlineMode = process.argv.includes("--offline");
const analyticsMode = process.argv.includes("--analytics");
const exercise3dMode = process.argv.includes("--exercise-3d");
const budgetMode = process.argv.includes("--budget");
const notesMode = process.argv.includes("--notes");
const eveningMode = process.argv.includes("--evening");
const modulesMode = process.argv.includes("--modules");
const goalFilmMode = process.argv.includes("--goals-film");
const goalsMode = process.argv.includes("--goals") || goalFilmMode;
const friendsMode = process.argv.includes("--friends");
// The New Year campaign runs on 2 January: the clock of this script, of the app and of the page move together.
const newYearMode = process.argv.includes("--new-year");
if (newYearMode) {
  const now = new Date();
  process.env.QA_CLOCK_SHIFT_MS = String(new Date(now.getFullYear() + 1, 0, 2, 12).getTime() - now.getTime());
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${new URL("./qa-clock.mjs", import.meta.url).href}`.trim();
  await import("./qa-clock.mjs");
}
/** What the app sent to the (mock) analytics service: path and body. */
const analyticsRequests = [];
const nutrition = process.argv.includes("--nutrition") || process.argv.includes("--home") || process.argv.includes("--review") || modulesMode || newYearMode;
const home = process.argv.includes("--home");
const musculation = process.argv.includes("--musculation");
// These campaigns drove the old card-based strength session, replaced by the focus mode (--musculation covers it).
const retired = ["--session-cards", "--exercise-premium-v4", "--exercise-media-v2", "--exercise-media-v3", "--exercise-experience-v3"].filter((flag) => process.argv.includes(flag));
if (retired.length) {
  console.error(`Retired campaign(s): ${retired.join(", ")}. The strength session is now checked by --musculation.`);
  process.exit(2);
}
const daysOffMode = process.argv.includes("--days-off");
const habitsMode = process.argv.includes("--habits") || daysOffMode || home || reviewMode || notificationsMode || offlineMode || analyticsMode || guideMode || modulesMode || newYearMode || toastsMode || goalsMode || friendsMode;
// The habits campaign ticks days for real: check-ins and habits are kept on the fixture tables.
const habitWrites = process.argv.includes("--habits") || toastsMode || daysOffMode;
const isHabitWrite = (method, resource) => habitWrites && ["POST", "PATCH", "DELETE"].includes(method) && /^\/rest\/v1\/habit(s|_logs)$/.test(resource);
const isHomeWrite = (method, resource) => ["POST", "PATCH", "DELETE"].includes(method) && ((process.argv.includes("--home") && /^\/rest\/v1\/(habit_logs|mood_entries|water_logs|meal_entries)$/.test(resource)) || (process.argv.includes("--exercise-library") && /^\/rest\/v1\/(exercises|workout_sets|workout_template_exercises)$/.test(resource)) || (goalsMode && /^\/rest\/v1\/(goals|goal_pages|budget_goals|habit_logs)$/.test(resource)) || (friendsMode && /^\/rest\/v1\/(friends|friend_invites|friend_cheers|friend_challenges)$/.test(resource)));
const exerciseExperienceV3 = process.argv.includes("--exercise-experience-v3");
const exerciseMediaV3 = process.argv.includes("--exercise-media-v3") || exerciseExperienceV3;
const exerciseMediaV2 = process.argv.includes("--exercise-media-v2") || exerciseMediaV3;
const exerciseMedia = process.argv.includes("--exercise-media") || exerciseMediaV2;
const anatomyV3Only = process.argv.includes("--anatomy-v3-only");
const anatomyOnly = process.argv.includes("--anatomy-only") || anatomyV3Only;
const anatomy = process.argv.includes("--anatomy") || anatomyOnly;
const hub = process.argv.includes("--hub") || anatomy || exerciseMedia;
const exerciseLibrary = process.argv.includes("--exercise-library") || anatomy || exerciseMedia;
const edge = process.env.QA_EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const uid = "11111111-1111-4111-8111-111111111111";
const today = new Date().toLocaleDateString("sv-SE");
const user = { id: uid, aud: "authenticated", role: "authenticated", email: "qa@example.invalid", created_at: "2026-01-01T12:00:00Z", app_metadata: {}, user_metadata: {} };
const profile = { id: uid, display_name: "QA local", language: "fr", theme: "light", avatar_url: null, sport_weekly_goal: 3, water_goal_ml: 2000, caffeine_limit_mg: 400, sugar_limit_g: 50, goal_protein: 100, modules_off: [], modules_order: [], created_at: user.created_at };
const SEEN_GUIDE = { welcome: "2026-01-01", tours: Object.fromEntries(["dashboard", "habits", "sport", "nutrition", "humeur", "sommeil", "bilan", "budget", "profil", "objectifs"].map((key) => [key, "2026-01-01"])) };
profile.onboarding = SEEN_GUIDE;
// Already answered, so the message stays out of the other campaigns in January.
profile.new_year_seen = newYearMode ? null : 2200;
profile.fresh_start_on = null;
profile.fresh_start_kept = {};
const workouts = [{ id: "22222222-2222-4222-8222-222222222222", user_id: uid, workout_date: today, activity: "QA Dos & Biceps", duration_minutes: 28, intensity: 3, notes: null, muscle_groups: ["Dos"], template_id: null, discipline: "strength", created_at: `${today}T12:00:00Z` }];
const sets = [{ id: "33333333-3333-4333-8333-333333333333", user_id: uid, workout_id: workouts[0].id, exercise_name: "Rowing haltère", muscle_group: "Dos", exercise_position: 0, set_number: 1, reps: 12, weight_kg: 25, created_at: workouts[0].created_at }];
const requests = [];
const templates = hub ? [{ id: "44444444-4444-4444-8444-444444444444", user_id: uid, name: "QA Programme", muscle_groups: ["Dos"], position: 0, created_at: user.created_at }] : [];
const tables = { profiles: [profile], workouts, workout_sets: sets, workout_templates: templates, workout_template_exercises: [], exercises: [] };
if (exerciseLibrary) {
  sets[0].exercise_name = "Rowing haltère unilatéral";
  tables.exercises.push({ id: "55555555-5555-4555-8555-555555555555", user_id: uid, name: sets[0].exercise_name, muscle_group: "Dos" });
  tables.exercises.push({ id: "55555555-5555-4555-8555-555555555556", user_id: uid, name: "QA tirage élastique", muscle_group: "Dos", created_at: "2026-11-02T10:00:00Z" });
  if (templates.length) tables.workout_template_exercises.push({ id: "66666666-6666-4666-8666-666666666666", template_id: templates[0].id, user_id: uid, exercise_name: sets[0].exercise_name, muscle_group: "Dos", position: 0, target_sets: 3, target_reps: 12 });
}
if (exerciseMedia) for (let index = 0; index < 10; index++) tables.exercises.push({ id: `77777777-7777-4777-8777-${String(index).padStart(12, "0")}`, user_id: uid, name: `QA personal ${index + 1}`, muscle_group: "Biceps" });
if (exerciseMediaV2) for (const [index, name, muscle_group] of [[1,"Développé incliné haltères","Pectoraux"],[2,"Squat","Quadriceps"],[3,"Curl incliné","Biceps"],[4,"Tirage horizontal poulie","Dos"]]) tables.exercises.push({ id: `88888888-8888-4888-8888-${String(index).padStart(12,"0")}`, user_id: uid, name, muscle_group });
if (exerciseMediaV3) {
  const load=sourceLoader();
  const {DEFAULT_PROGRAM}=load("src/lib/strength.ts");
  const {baseCatalog}=load("src/lib/exercises/catalog.ts");
  const {EXERCISE_V3_IDS}=load("src/lib/exercises/media-v3-index.ts");
  templates.splice(0,templates.length,...DEFAULT_PROGRAM.map((program,index)=>({id:`44444444-4444-4444-8444-${String(index).padStart(12,"0")}`,user_id:uid,name:program.name,muscle_groups:program.muscleGroups,position:index,created_at:user.created_at})));
  tables.workout_template_exercises=DEFAULT_PROGRAM.flatMap((program,index)=>program.exercises.map((item,position)=>({id:`66666666-6666-4666-8666-${String(index*100+position).padStart(12,"0")}`,template_id:templates[index].id,user_id:uid,exercise_name:item.name,muscle_group:item.muscle,position,target_sets:item.sets,target_reps:item.reps})));
  for(const [index,item] of baseCatalog("fr").filter(item=>EXERCISE_V3_IDS.includes(item.key)).entries())tables.exercises.push({id:`99999999-9999-4999-8999-${String(index).padStart(12,"0")}`,user_id:uid,name:item.storedName,muscle_group:item.primary[0]});
}
if (musculation) {
  const load = sourceLoader();
  const { DEFAULT_PROGRAM } = load("src/lib/strength.ts");
  templates.splice(0, templates.length, ...DEFAULT_PROGRAM.slice(0, 3).map((program, index) => ({ id: `44444444-4444-4444-8444-${String(index).padStart(12, "0")}`, user_id: uid, name: program.name, muscle_groups: program.muscleGroups, position: index, created_at: user.created_at })));
  tables.workout_template_exercises = DEFAULT_PROGRAM.slice(0, 3).flatMap((program, index) => program.exercises.map((item, position) => ({ id: `66666666-6666-4666-8666-${String(index * 100 + position).padStart(12, "0")}`, template_id: templates[index].id, user_id: uid, exercise_name: item.name, muscle_group: item.muscle, position, target_sets: item.sets, target_reps: item.reps })));
  const past = new Date(); past.setDate(past.getDate() - 7);
  const pastDay = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, "0")}-${String(past.getDate()).padStart(2, "0")}`;
  const pastId = "22222222-2222-4222-8222-000000000007";
  workouts.push({ id: pastId, user_id: uid, workout_date: pastDay, activity: templates[0].name, duration_minutes: 52, intensity: 3, notes: null, muscle_groups: templates[0].muscle_groups, template_id: templates[0].id, discipline: "strength", calisthenics_program_session_id: null, created_at: `${pastDay}T08:00:00Z` });
  for (let set = 1; set <= 4; set += 1) sets.push({ id: `33333333-3333-4333-8333-00000000000${set}`, user_id: uid, workout_id: pastId, exercise_name: "Développé couché barre", muscle_group: "Pectoraux", exercise_position: 0, set_number: set, reps: 8, weight_kg: 60, created_at: `${pastDay}T08:00:00Z` });
  const older = new Date(); older.setDate(older.getDate() - 14);
  const olderDay = `${older.getFullYear()}-${String(older.getMonth() + 1).padStart(2, "0")}-${String(older.getDate()).padStart(2, "0")}`;
  const olderId = "22222222-2222-4222-8222-000000000014";
  workouts.push({ id: olderId, user_id: uid, workout_date: olderDay, activity: templates[0].name, duration_minutes: 48, intensity: 4, notes: "QA note épaule", muscle_groups: templates[0].muscle_groups, template_id: templates[0].id, discipline: "strength", calisthenics_program_session_id: null, created_at: `${olderDay}T08:00:00Z` });
  for (let set = 1; set <= 4; set += 1) sets.push({ id: `33333333-3333-4333-8333-00000000001${set}`, user_id: uid, workout_id: olderId, exercise_name: "Développé couché barre", muscle_group: "Pectoraux", exercise_position: 0, set_number: set, reps: 8, weight_kg: 57.5, created_at: `${olderDay}T08:00:00Z` });
  workouts.sort((a, b) => b.workout_date.localeCompare(a.workout_date));
  sets.sort((a, b) => a.created_at.localeCompare(b.created_at));
  globalThis.qaMusculationDays = { pastDay, olderDay };
}
if (habitsMode) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  const created = `${day(60)}T08:00:00Z`;
  const base = { user_id: uid, archived: false, created_at: created, joker_enabled: true, paused_at: null, goal_value: null, goal_unit: null, reminder_time: null, auto_source: null, scheduled_days: [1, 2, 3, 4, 5, 6, 7], target_per_week: 7 };
  tables.habits = [
    { ...base, id: "a1a1a1a1-0000-4000-8000-000000000001", name: "Méditer 10 min", icon: "🧘", color: "#a78bfa", category: "Bien-être", kind: "check", moment: "morning", reminder_time: "07:00:00", position: 0 },
    { ...base, id: "a1a1a1a1-0000-4000-8000-000000000002", name: "Boire de l'eau", icon: "💧", color: "#38bdf8", category: "Santé", kind: "count", goal_value: 8, goal_unit: "verres", moment: "any", auto_source: "water", position: 1 },
    { ...base, id: "a1a1a1a1-0000-4000-8000-000000000003", name: "Pas de cigarette", icon: "🚭", color: "#f472b6", category: "Santé", kind: "avoid", moment: "any", position: 2 },
    { ...base, id: "a1a1a1a1-0000-4000-8000-000000000004", name: "Courir 30 min", icon: "🏃", color: "#34d399", category: "Sport", kind: "check", moment: "afternoon", auto_source: "sport", target_per_week: 3, position: 3 },
    { ...base, id: "a1a1a1a1-0000-4000-8000-000000000005", name: "Lire 20 pages", icon: "📚", color: "#a78bfa", category: "Général", kind: "check", moment: "evening", scheduled_days: [1, 2, 3, 4, 5], target_per_week: 5, position: 4 },
    { ...base, id: "a1a1a1a1-0000-4000-8000-000000000006", name: "Douche froide", icon: "🚿", color: "#38bdf8", category: "Santé", kind: "check", moment: "morning", archived: true, paused_at: `${day(9)}T08:00:00Z`, position: 5 },
  ];
  const logs = [];
  const add = (habit, offset, extra = {}) => logs.push({ id: `b2b2b2b2-0000-4000-8000-${String(logs.length).padStart(12, "0")}`, habit_id: tables.habits[habit].id, user_id: uid, log_date: day(offset), note: null, source: null, value: null, is_joker: false, created_at: `${day(offset)}T20:00:00Z`, ...extra });
  // Meditation: every day for 3 weeks but yesterday, with last week's joker on day 9.
  for (let i = 2; i <= 21; i++) add(0, i, i === 9 ? { is_joker: true } : {});
  // Water: 5 of 8 glasses today, the goal on most days.
  add(1, 0, { value: 5 }); for (let i = 1; i <= 14; i++) add(1, i, { value: i % 4 === 0 ? 3 : 8, source: i % 4 === 0 ? null : "water" });
  // No cigarette: one slip 10 days ago.
  add(2, 10);
  // Running, 3 times a week.
  for (const i of [1, 3, 5, 8, 10, 12, 15, 17]) add(3, i, { source: "sport" });
  // Reading on weekdays, now and then.
  for (const i of [1, 2, 4, 7, 8, 9, 11, 14]) { const d = new Date(); d.setDate(d.getDate() - i); if (d.getDay() >= 1 && d.getDay() <= 5) add(4, i); }
  tables.habit_logs = logs;
  tables.mood_entries = Array.from({ length: 21 }, (_, i) => ({ id: `c3c3c3c3-0000-4000-8000-${String(i).padStart(12, "0")}`, user_id: uid, entry_date: day(i + 1), mood_score: i === 0 || i > 20 ? 2 : (i + 1) % 9 === 0 ? 2 : 4, energy_level: 3, notes: null, created_at: `${day(i + 1)}T21:00:00Z` }));
  tables.moments = [];
  // Ten nights: longer ones before good-mood days, a late screen on the short ones.
  tables.sleep_logs = [[1, "23:40", "07:05", 445, 4, []], [2, "00:50", "06:40", 350, 2, ["lateScreen"]], [3, "23:10", "07:20", 490, 5, []], [4, "23:55", "07:00", 425, 4, []], [5, "01:20", "06:50", 330, 2, ["lateScreen", "lateCoffee"]], [6, "23:30", "07:15", 465, 4, []], [7, "00:40", "06:30", 350, 3, ["lateScreen"]], [8, "23:20", "07:10", 470, 4, []], [9, "00:30", "06:45", 375, 3, []], [10, "23:45", "07:30", 465, 4, []]]
    .map(([offset, bedtime, wake_time, duration_minutes, quality, tags], index) => ({ id: `d4d4d4d4-0000-4000-8000-${String(index).padStart(12, "0")}`, user_id: uid, wake_date: day(offset - 1), bedtime: `${bedtime}:00`, wake_time: `${wake_time}:00`, duration_minutes, quality, tags, created_at: `${day(offset - 1)}T07:30:00Z`, updated_at: `${day(offset - 1)}T07:30:00Z` }));
}
if (nutrition) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  Object.assign(profile, { goal_calories: 2200, goal_carbs: 250, goal_fat: 70 });
  // The last one is the user's own, with calories that do not match its macros.
  tables.foods = [["Riz basmati", "🍚", 350, 7, 78, 1, "Féculents"], ["Poulet", "🍗", 165, 31, 0, 4, "Viandes & volailles"], ["Flocons d’avoine", "🥣", 370, 13, 60, 7, "Féculents"], ["Pomme", "🍎", 52, 0.3, 14, 0.2, "Fruits"], ["Msemen QA", "🫓", 100, 25, 0, 21, "Autres"]]
    .map(([name, icon, calories, protein, carbs, fat, category], index) => ({ id: `edededed-0000-4000-8000-${String(index).padStart(12, "0")}`, user_id: uid, name, icon, category, calories, protein, carbs, fat, fiber: 1, sugar: 2, sodium: 10, caffeine: 0, unit: "g", portion_label: null, portion_grams: null, created_at: user.created_at }));
  // Six logged days out of the last seven, then two in the week before.
  const rows = [[0, "petit-dejeuner", 2, 80], [0, "dejeuner", 0, 150], [0, "dejeuner", 1, 180], [1, "dejeuner", 0, 200], [1, "diner", 1, 250], [1, "collation", 3, 150], [2, "petit-dejeuner", 2, 90], [2, "diner", 1, 300], [3, "dejeuner", 0, 250], [4, "diner", 1, 200], [5, "dejeuner", 0, 300], [5, "diner", 1, 300], [8, "diner", 0, 400], [9, "dejeuner", 1, 300]];
  tables.meal_entries = rows.map(([offset, meal_type, foodIndex, grams], index) => { const food = tables.foods[foodIndex]; const k = grams / 100; return { id: `efefefef-0000-4000-8000-${String(index).padStart(12, "0")}`, user_id: uid, entry_date: day(offset), occurred_at: `${day(offset)}T12:00:00Z`, meal_type, food_name: food.name, icon: food.icon, quantity_grams: grams, unit: "g", calories: Math.round(food.calories * k), protein: Math.round(food.protein * k * 10) / 10, carbs: Math.round(food.carbs * k * 10) / 10, fat: Math.round(food.fat * k * 10) / 10, fiber: 1, sugar: 2, sodium: 10, caffeine: 0, created_at: `${day(offset)}T12:00:00Z` }; });
}
if (mood) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  // Twelve mood check-ins over two weeks: sport on the good days, stress on the hard ones; none today.
  tables.mood_entries = [[1, 4, 4, "Bonne séance #sport #friends"], [2, 5, 4, "#sport #nature"], [3, 2, 2, "Journée chargée #work #stress"], [4, 3, 3, null], [5, 4, 3, "#sport"], [6, 2, 2, "#stress #sleep"], [8, 3, 3, "#work"], [9, 5, 5, "Week-end au grand air #sport #nature"], [10, 2, 3, "#stress"], [11, 3, 3, null], [12, 4, 4, "#friends"], [13, 3, 2, "#sleep"]]
    .map(([offset, mood_score, energy_level, notes], index) => ({ id: `cdcdcdc0-0000-4000-8000-${String(index).padStart(12, "0")}`, user_id: uid, entry_date: day(offset), mood_score, energy_level, notes, created_at: `${day(offset)}T21:00:00Z` }));
}
if (reviewMode) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  // Last week's Monday, as the review opens on it, and three runs that week.
  const now = new Date(); const iso = now.getDay() === 0 ? 7 : now.getDay();
  const monday = iso + 6;
  tables.running_sessions = [];
  for (const [index, offset, km, seconds] of [[0, monday - 1, 6.2, 2232], [1, monday - 3, 8.4, 2900], [2, monday - 5, 5.1, 1750]]) {
    const id = `abcdabcd-0000-4000-8000-${String(index).padStart(12, "0")}`;
    workouts.push({ id, user_id: uid, workout_date: day(offset), activity: "Course QA", duration_minutes: Math.round(seconds / 60), intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "running", created_at: `${day(offset)}T08:00:00Z` });
    tables.running_sessions.push({ workout_id: id, user_id: uid, name: "Course QA", run_type: "easy", distance_km: km, duration_seconds: seconds, elevation_gain_m: 0, average_heart_rate: null, cadence_spm: null, created_at: `${day(offset)}T08:00:00Z` });
  }
  tables.weekly_goals = [{ user_id: uid, week_start: day(monday), goal_key: "sport", target: 3, created_at: user.created_at, updated_at: user.created_at }];
  globalThis.qaReviewMonday = day(monday);
}
if (sportModules || exercise3dMode) {
  const texts = { fr: "Garde le corps gainé du début à la fin.", en: "Keep the body braced throughout.", ar: "حافظ على شد الجسم طوال التمرين." };
  tables.calisthenics_exercises = [["push-up", "push", "Pectoraux", "beginner", "reps", "Pompes", "Push-ups", "تمارين الضغط"], ["pull-up", "pull", "Dos", "intermediate", "reps", "Tractions", "Pull-ups", "العقلة"], ["plank", "core", "Abdominaux", "beginner", "hold", "Gainage", "Plank", "البلانك"], ["tuck-planche", "skills", "shoulders", "advanced", "hold", "Planche groupée", "Tuck planche", "بلانش مضمومة"], ["archer-push-up", "push", "chest", "advanced", "reps", "Pompe archer", "Archer push-up", "ضغط الرامي"]]
    .map(([exercise_key, category, primary_muscle, level, measurement_type, name_fr, name_en, name_ar], index) => ({ id: `bbbbbbb0-0000-4000-8000-${String(index).padStart(12, "0")}`, user_id: null, exercise_key, category, primary_muscle, level, measurement_type, name_fr, name_en, name_ar, description_fr: texts.fr, description_en: texts.en, description_ar: texts.ar, instructions_fr: texts.fr, instructions_en: texts.en, instructions_ar: texts.ar, created_at: user.created_at }));
}
if (sportModules) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  const runRows = [
    [1, "Sortie du matin", "easy", 6.2, 2232, 40], [3, "Fractionné court", "interval", 5, 1450, 10],
    [8, "Sortie longue", "long", 14.1, 5340, 160], [10, "Footing", "easy", 7.4, 2700, 55],
    [12, "Test 1 km", "race", 1, 232, 0], [17, "Tempo", "tempo", 8, 2688, 60],
    [24, "Course 10 km", "race", 10.05, 3178, 90], [38, "Endurance", "endurance", 9.3, 3450, 80], [52, "Footing", "easy", 5.5, 2061, 30],
  ];
  tables.running_sessions = [];
  for (const [index, [offset, name, run_type, km, seconds, elevation]] of runRows.entries()) {
    const id = `aaaaaaa0-0000-4000-8000-${String(index).padStart(12, "0")}`;
    workouts.push({ id, user_id: uid, workout_date: day(offset), activity: name, duration_minutes: Math.round(seconds / 60), intensity: 3, notes: index === 0 ? "Bonnes sensations." : null, muscle_groups: [], template_id: null, discipline: "running", created_at: `${day(offset)}T08:00:00Z` });
    tables.running_sessions.push({ workout_id: id, user_id: uid, name, run_type, distance_km: km, duration_seconds: seconds, elevation_gain_m: elevation, average_heart_rate: 152, cadence_spm: null, created_at: `${day(offset)}T08:00:00Z` });
  }
  // The latest run was tracked with the GPS: a loop of about 6.2 km and its splits.
  const loop = Array.from({ length: 241 }, (_, i) => { const angle = (i / 240) * 2 * Math.PI; return [Math.round((48.85 + 0.00888 * Math.sin(angle)) * 1e5) / 1e5, Math.round((2.35 + 0.0135 * Math.cos(angle) * (1 + 0.15 * Math.sin(3 * angle))) * 1e5) / 1e5, Math.round((i / 240) * 2232)]; });
  Object.assign(tables.running_sessions[0], { gps_route: loop, km_splits: [372, 360, 365, 351, 370, 375], pause_seconds: 40 });
  tables.running_goals = [{ user_id: uid, weekly_distance_km: 20, weekly_runs: 3, monthly_distance_km: 80, target_5k_seconds: 1500, target_10k_seconds: 3300, created_at: user.created_at, updated_at: user.created_at }];
  const calWorkoutDays = [2, 6, 9];
  tables.calisthenics_sets = [];
  for (const [index, offset] of calWorkoutDays.entries()) {
    const id = `ccccccc0-0000-4000-8000-${String(index).padStart(12, "0")}`;
    workouts.push({ id, user_id: uid, workout_date: day(offset), activity: `Full body ${index + 1}`, duration_minutes: 40 + index * 5, intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "calisthenics", created_at: `${day(offset)}T18:00:00Z` });
    tables.calisthenics_sets.push(
      { id: `ddddddd0-0000-4000-8000-${String(index * 2).padStart(12, "0")}`, user_id: uid, workout_id: id, exercise_id: tables.calisthenics_exercises[0].id, exercise_name: "Pompes", exercise_position: 0, set_number: 1, reps: 15 + index, hold_seconds: null, assistance_kg: null, added_weight_kg: null, variation: "", notes: null, created_at: `${day(offset)}T18:05:00Z` },
      { id: `ddddddd0-0000-4000-8000-${String(index * 2 + 1).padStart(12, "0")}`, user_id: uid, workout_id: id, exercise_id: tables.calisthenics_exercises[2].id, exercise_name: "Gainage", exercise_position: 1, set_number: 1, reps: null, hold_seconds: 40 + index * 5, assistance_kg: null, added_weight_kg: null, variation: "", notes: null, created_at: `${day(offset)}T18:10:00Z` },
    );
  }
  tables.calisthenics_programs = [{ id: "eeeeeee0-0000-4000-8000-000000000000", user_id: uid, name: "Programme Full body", notes: "", created_at: user.created_at }];
  tables.calisthenics_program_sessions = [0, 1].map((position) => ({ id: `eeeeeee0-0000-4000-8000-00000000000${position + 1}`, program_id: tables.calisthenics_programs[0].id, user_id: uid, name: position === 0 ? "Séance A" : "Séance B", position, created_at: user.created_at }));
  tables.calisthenics_program_exercises = tables.calisthenics_program_sessions.flatMap((session, sessionIndex) => [0, 1].map((position) => ({ id: `fffffff0-0000-4000-8000-${String(sessionIndex * 2 + position).padStart(12, "0")}`, program_session_id: session.id, user_id: uid, exercise_id: tables.calisthenics_exercises[position].id, target_sets: 3, target_reps: 10, target_hold_seconds: null, assistance_kg: null, added_weight_kg: null, notes: "", position, created_at: user.created_at })));
  tables.calisthenics_skills = [{ id: "abababa0-0000-4000-8000-000000000000", user_id: uid, name: "Handstand", skill_key: "handstand", current_step: 1, target_step: 3, progression_steps: ["Tenue contre le mur", "Tenue contrôlée contre le mur", "Essais sans mur", "Tenue sans mur"], step_goals: [], measurement_type: "hold", started_on: day(30), notes: "", created_at: user.created_at, updated_at: user.created_at }];
  // Three results on the current step, so the skill offers its next one.
  tables.calisthenics_skill_logs = [[6, 30], [4, 32], [2, 35]].map(([offset, hold], index) => ({ id: `acacaca0-0000-4000-8000-00000000000${index}`, user_id: uid, skill_id: tables.calisthenics_skills[0].id, logged_on: day(offset), step_index: 0, reps: null, hold_seconds: hold, notes: "", created_at: `${day(offset)}T19:00:00Z` }));
}
if (budgetMode) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  tables.budget_settings = [{ user_id: uid, enabled: true, currency: "MAD", rates: { EUR: 10.8, USD: 9.9 }, updated_at: user.created_at }];
  // The current account is last, so it sits in front of the pile.
  tables.budget_accounts = [["Épargne", "savings", "MAD", 22000, null, "emerald"], ["Compte en euros", "other", "EUR", 340, "0937", "graphite"], ["Espèces", "cash", "MAD", 1500, null, "sand"], ["Compte courant", "current", "MAD", 15000, "4821", "indigo"]]
    .map(([name, kind, currency, opening_balance, last4, style], position) => ({ id: `abcdef0${position}-0000-4000-8000-000000000000`, user_id: uid, name, kind, currency, opening_balance, last4, style, position, archived: false, created_at: user.created_at, updated_at: user.created_at }));
  const [savings, euros, cash, current] = tables.budget_accounts.map((account) => account.id);
  tables.budget_transactions = [
    ["income", current, null, 12500, null, "salary", "Salaire", 3], ["expense", current, null, 180, null, "restaurant", "Dîner", 1], ["expense", cash, null, 15, null, "groceries", "Café", 1],
    ["expense", current, null, 420.5, null, "groceries", null, 2], ["transfer", current, savings, 3000, 3000, null, null, 3], ["expense", euros, null, 12, null, "shopping", null, 2], ["expense", current, null, 250, null, "transport", null, 6],
    // Older cash movements for the statistics (the new categories); they add up to zero, so balances stay the same.
    ["expense", cash, null, 640, null, "family", "Aide à maman", 4], ["income", cash, null, 3000, null, "gift", null, 40], ["expense", cash, null, 1800, null, "purchases", "Machine à laver", 38],
    ["expense", cash, null, 1200, null, "education", "Cours d’anglais", 70], ["income", cash, null, 640, null, "refund", null, 72],
  ].map(([kind, account_id, to_account_id, amount, to_amount, category, note, offset], index) => ({ id: `fedcba${String(index).padStart(2, "0")}-0000-4000-8000-000000000000`, user_id: uid, kind, account_id, to_account_id, amount, to_amount, fee: 0, category, note, occurred_on: day(offset), created_at: `${day(offset)}T${10 + index}:00:00Z` }));
  // Step 2: three budgets (one over, one that asks first, one with room), two income templates,
  // a monthly savings plan and a goal on the savings account.
  tables.budget_limits = [["restaurant", 150, "warn"], ["groceries", 500, "ask"], ["transport", 1500, "warn"]]
    .map(([category, amount, on_exceed], index) => ({ id: `11111110-0000-4000-8000-00000000000${index}`, user_id: uid, category, amount, on_exceed, alert_at: [80, 100], pace_alert: true, carry_over: false, created_at: user.created_at, updated_at: user.created_at }));
  tables.budget_limit_moves = [];
  tables.budget_income_templates = [["Salaire", "salary", 12500, current, 1, "remind"], ["Loyer reçu", "rent", null, current, null, "keep"]]
    .map(([name, category, amount, account_id, day_of_month, mode], position) => ({ id: `22222220-0000-4000-8000-00000000000${position}`, user_id: uid, name, icon: category, category, amount, account_id, day_of_month, mode, position, created_at: user.created_at, updated_at: user.created_at }));
  tables.budget_savings_plans = [{ account_id: savings, user_id: uid, amount: 1000, day_of_month: 5, start_on: day(120), end_on: null, created_at: user.created_at, updated_at: user.created_at }];
  tables.budget_goals = [{ id: "33333330-0000-4000-8000-000000000000", user_id: uid, name: "Voyage", target: 10000, saved: 4000, due_on: null, account_id: savings, position: 0, created_at: user.created_at, updated_at: user.created_at }];

  // Fixed expenses: the internet bill due today (reminder), the gym late, the rent to come and
  // a streaming subscription already paid today by the server.
  const td = new Date().getDate();
  tables.budget_income_templates.push(...[
    ["Internet", "bills", 349, current, td, "remind"], ["Salle de sport", "sport", 300, cash, Math.max(1, td - 3), "remind"],
    ["Loyer", "housing", 4500, current, Math.min(28, td + 8), "remind"], ["Streaming", "entertainment", 65, current, td, "auto"],
  ].map(([name, category, amount, account_id, day_of_month, mode], index) => ({ id: `22222221-0000-4000-8000-00000000000${index}`, user_id: uid, kind: "expense", name, icon: category, category, amount, account_id, day_of_month, mode, position: index, created_at: user.created_at, updated_at: user.created_at })));
  // Loans: Karim owes 2 000 (half paid back), a debt to Sara due in 9 days, a settled one with Yassine.
  tables.budget_loans = [["Karim", "lent", 2000, day(40), day(5), null, "Dépannage voiture"], ["Sara", "borrowed", 1200, day(20), day(-9), null, null], ["Yassine", "lent", 500, day(80), null, day(30), "Concert"]]
    .map(([person, direction, amount, started_on, due_on, settled_on, note], index) => ({ id: `44444440-0000-4000-8000-00000000000${index}`, user_id: uid, person, direction, amount, currency: "MAD", note, started_on, due_on, settled_on, created_at: `${started_on}T12:00:00Z`, updated_at: `${started_on}T12:00:00Z` }));
  tables.budget_loan_payments = [[0, 1000, 15], [2, 500, 30]]
    .map(([loan, amount, offset], index) => ({ id: `55555550-0000-4000-8000-00000000000${index}`, user_id: uid, loan_id: tables.budget_loans[loan].id, amount, paid_on: day(offset), account_id: null, created_at: `${day(offset)}T12:00:00Z` }));
  // Budget links: 50 days of moods, with outings on the low days, meals noted and habits done on
  // the good ones, sport three times a week every other week. The cash spending is balanced by an
  // older refund, so the wallet total stays the same.
  tables.mood_entries = []; tables.meal_entries = []; tables.habit_logs = []; tables.workouts = [...tables.workouts];
  const linked = [];
  for (let offset = 8; offset < 58; offset++) {
    const score = offset % 5 === 0 ? 2 : offset % 3 === 0 ? 3 : offset % 2 ? 4 : 5;
    tables.mood_entries.push({ id: `c4c4c4c4-0000-4000-8000-${String(offset).padStart(12, "0")}`, user_id: uid, entry_date: day(offset), mood_score: score, energy_level: 3, notes: null, created_at: `${day(offset)}T21:00:00Z` });
    if (score === 2) linked.push(["restaurant", 240, offset, "Livraison"], ["shopping", 160, offset, null]);
    else if (score === 3) linked.push(["restaurant", 90, offset, null]);
    else if (offset % 4 === 0) linked.push(["leisure", 40, offset, "Cinéma"]);
    if (score >= 4) {
      tables.meal_entries.push({ id: `e4e4e4e4-0000-4000-8000-${String(offset).padStart(12, "0")}`, user_id: uid, entry_date: day(offset), occurred_at: `${day(offset)}T12:00:00Z`, meal_type: "lunch", food_name: "Riz", icon: null, quantity_grams: 200, unit: "g", calories: 260, protein: 5, carbs: 56, fat: 1, fiber: 1, sugar: 0, sodium: 1, caffeine: 0, created_at: `${day(offset)}T12:00:00Z` });
      tables.habit_logs.push({ id: `d4d4d4d4-0000-4000-8000-${String(offset).padStart(12, "0")}`, user_id: uid, habit_id: "d4d4d4d4-0000-4000-8000-ffffffffffff", log_date: day(offset), is_joker: false, created_at: `${day(offset)}T20:00:00Z` });
    }
    if (Math.floor(offset / 7) % 2 === 0 && offset % 2 === 0) tables.workouts.push({ id: `b4b4b4b4-0000-4000-8000-${String(offset).padStart(12, "0")}`, user_id: uid, workout_date: day(offset), activity: "Full body", duration_minutes: 40, intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "strength", created_at: `${day(offset)}T18:00:00Z` });
  }
  const linkedTotal = linked.reduce((sum, [, amount]) => sum + amount, 0) + 65;
  const base = tables.budget_transactions.length;
  tables.budget_transactions.push(...[...linked.map(([category, amount, offset, note]) => ["expense", cash, category, amount, offset, note, null]), ["expense", current, "entertainment", 65, 0, "Streaming", "22222221-0000-4000-8000-000000000003"], ["income", cash, "refund", linkedTotal, 88, "Remboursement assurance", null]]
    .map(([kind, account_id, category, amount, offset, note, template_id], index) => ({ id: `fedcbb${String(index).padStart(2, "0")}-0000-4000-8000-000000000000`, user_id: uid, kind, account_id, to_account_id: null, amount, to_amount: null, fee: 0, category, note, template_id, occurred_on: day(offset), created_at: `${day(offset)}T${String(8 + ((base + index) % 12)).padStart(2, "0")}:00:00Z` })));
}
if (notesMode) {
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  tables.notes_settings = [{ user_id: uid, enabled: true, updated_at: user.created_at }];
  tables.notes = [
    ["Objectifs 2027", "Courir un 10 km, lire 12 livres, épargner pour le Japon.", "yellow", ["perso"], true, [], 4],
    ["Courses", "", "green", ["a-faire"], true, [["Lait", true], ["Œufs", true], ["Pain", false]], 1],
    ["Réunion client", "Envoyer le devis avant vendredi.\nDemander le planning de janvier.", "sky", ["travail"], false, [], 0],
    ["", "Un mode focus de 25 min dans Habitudes.", "violet", ["idee"], false, [], 0],
    ["Cadeau maman", "Le foulard vu au souk, couleur bleu nuit.", "pink", ["perso"], false, [], 0],
    ["Voiture", "Vidange au garage tous les 10 000 km.", "none", ["perso"], false, [], 23],
    ["Valise Japon", "", "none", [], false, [["Passeport", false], ["Adaptateur prise", false], ["Yens en liquide", false]], 2],
  ].map(([title, body, color, tags, pinned, items, offset], index) => ({ id: `abcabc0${index}-0000-4000-8000-000000000000`, user_id: uid, title, body, color, tags, pinned, items: items.map(([text, done], i) => ({ id: `i${i}`, text, done })), note_date: day(offset), created_at: `${day(offset)}T0${index + 1}:00:00Z`, updated_at: `${day(offset)}T0${index + 1}:00:00Z` }));
  // Two of them already encrypted, the others written before encryption: both must read the same.
  const { sourceLoader } = await import("./test-source-loader.mjs");
  const { sealNote } = sourceLoader()("src/lib/notes-crypto.ts");
  for (const index of [2, 6]) Object.assign(tables.notes[index], sealNote(tables.notes[index], uid, tables.notes[index].id, Buffer.alloc(32, 7)));
}
if (eveningMode) {
  // The journal: today's figures in every module, then evenings written newest first (the mock
  // keeps the order), one forgotten three days ago and one exactly a year ago.
  const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4) === "-02-29" ? "-02-28" : today.slice(4)}`;
  tables.evening_settings = [{ user_id: uid, enabled: true, updated_at: user.created_at }];
  tables.water_logs = [{ user_id: uid, entry_date: today, ml: 1600, created_at: `${today}T08:10:00Z` }];
  tables.mood_entries = [{ id: "c5c5c5c5-0000-4000-8000-000000000000", user_id: uid, entry_date: today, mood_score: 4, energy_level: 3, notes: null, created_at: `${today}T12:05:00Z` }];
  tables.meal_entries = [["dejeuner", "Tajine", 12], ["diner", "Soupe", 19]].map(([meal_type, food_name, hour], index) => ({ id: `e5e5e5e5-0000-4000-8000-00000000000${index}`, user_id: uid, entry_date: today, occurred_at: `${today}T${hour}:30:00Z`, meal_type, food_name, icon: "", quantity_grams: 300, calories: 500, protein: 25, carbs: 50, fat: 15, fiber: 4, sugar: 6, sodium: 0, caffeine: 0, unit: "g", created_at: `${today}T${hour}:30:00Z` }));
  tables.habits = ["Lire 20 pages", "Méditer", "Marcher"].map((name, position) => ({ id: `d5d5d5d5-0000-4000-8000-00000000000${position}`, user_id: uid, name, icon: "📚", color: "#8b5cf6", category: "mind", target_per_week: 7, scheduled_days: [1, 2, 3, 4, 5, 6, 7], position, archived: false, created_at: user.created_at, kind: "check", goal_value: null, goal_unit: null, moment: "any", reminder_time: null, auto_source: null, joker_enabled: false, paused_at: null }));
  tables.habit_logs = [0, 1].map((index) => ({ id: `d6d6d6d6-0000-4000-8000-00000000000${index}`, user_id: uid, habit_id: tables.habits[index].id, log_date: today, value: null, is_joker: false, note: null, source: null, created_at: `${today}T09:00:00Z` }));
  tables.budget_settings = [{ user_id: uid, enabled: true, currency: "MAD", rates: { MAD: 1, EUR: 10.8, USD: 9.9 }, updated_at: user.created_at }];
  tables.budget_accounts = [{ id: "fafafafa-0000-4000-8000-000000000000", user_id: uid, name: "Compte courant", kind: "current", currency: "MAD", opening_balance: 5000, last4: null, style: "indigo", position: 0, archived: false, created_at: user.created_at, updated_at: user.created_at }];
  tables.budget_transactions = [["restaurant", 140, "20:15"], ["groceries", 40, "18:40"]].map(([category, amount, time], index) => ({ id: `fbfbfbfb-0000-4000-8000-00000000000${index}`, user_id: uid, kind: "expense", account_id: tables.budget_accounts[0].id, to_account_id: null, amount, to_amount: null, fee: 0, category, note: null, template_id: null, loan_id: null, occurred_on: today, created_at: `${today}T${time}:00Z` }));
  const sport = { sport: { name: "Course", minutes: 30, count: 1, at: null } };
  const bodies = ["Déjeuner avec les collègues, on a bien ri.", "Séance de sport au top, fier de moi.", "Appel avec maman, ça m’a fait du bien.", "Projet bouclé avec les collègues.", "Longue marche au bord de la mer.", "Séance difficile mais terminée."];
  tables.evening_entries = [
    { entry_date: day(1), rating: 5, prompt: "win", body: "Présentation validée par le client du premier coup.", intention: "Aller courir avant le travail", intention_done: false, facts: { ...sport, water: { ml: 2100, goal: 2000 }, habits: { done: 3, total: 3 } } },
    { entry_date: day(2), rating: 3, prompt: "good", body: "Journée longue, mais j’ai appelé ma mère.", intention: "", intention_done: false, facts: { spent: { amount: 420, currency: "MAD", categories: ["groceries"], at: null }, water: { ml: 1200, goal: 2000 } } },
    ...Array.from({ length: 36 }, (_, i) => i + 4).map((offset) => ({ entry_date: day(offset), rating: [4, 5, 3, 4, 2, 4, 5, 3, 4][offset % 9], prompt: "good", body: offset % 4 === 0 ? "" : bodies[offset % bodies.length], intention: "", intention_done: true, facts: offset % 3 === 0 ? sport : {} })),
    { entry_date: yearAgo, rating: 5, prompt: "good", body: "Première séance à la salle. J’avais peur d’y aller, finalement j’ai adoré.", intention: "", intention_done: true, facts: sport },
  ].map((entry, index) => ({ user_id: uid, created_at: `${entry.entry_date}T21:30:00Z`, updated_at: `${entry.entry_date}T21:30:00Z`, moments: [], starred: index === 1, closed: true, secret: null, ...entry }));
  tables.evening_entries[0].moments = [{ id: "m-1", at: `${day(1)}T10:10:00Z`, text: "Café avec les collègues avant la réunion" }, { id: "m-2", at: `${day(1)}T16:35:00Z`, text: "5 km sous la pluie" }];
  tables.sleep_logs = Array.from({ length: 20 }, (_, i) => ({ id: `c7c7c7c7-0000-4000-8000-${String(i).padStart(12, "0")}`, user_id: uid, wake_date: day(i + 1), bedtime: "23:30", wake_time: "07:00", duration_minutes: i % 3 ? 450 : 350, quality: 4, tags: [], created_at: user.created_at, updated_at: user.created_at }));
  // Encrypted as in production, except one page from before migration 0044, still readable.
  const { sealPage } = sourceLoader()("src/lib/evening-crypto.ts");
  tables.evening_entries.forEach((entry, index) => { if (index !== 2) Object.assign(entry, sealPage(entry, uid, entry.entry_date, Buffer.alloc(32, 7))); });
}
if (goalsMode) (await import("./goals-fixture.mjs")).addGoals({ tables, uid, created: user.created_at, film: goalFilmMode });
const friendsFixture = friendsMode ? await import("./friends-fixture.mjs") : null;
friendsFixture?.addFriends({ tables, uid, created: user.created_at });
let fixtureState = "normal";
const mock = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  response.setHeader("Content-Type", "application/json");
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Headers", "*");
  if (request.method === "OPTIONS") { response.end(); return; }
  requests.push({ method: request.method, resource: url.pathname, params: Object.fromEntries(url.searchParams) });
  if (url.pathname === "/auth/v1/user") { response.end(JSON.stringify(user)); return; }
  // The analytics service (PostHog's routes), answered and recorded so a check can read what was sent.
  if (analyticsMode && /^\/(e|i|batch|flags|decide|array|s)(\/|$)/.test(url.pathname)) {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      analyticsRequests.push({ method: request.method, path: url.pathname, body: Buffer.concat(chunks).toString("utf8") });
      if (url.pathname.startsWith("/array/")) { response.setHeader("Content-Type", url.pathname.endsWith(".js") ? "application/javascript" : "application/json"); response.end(url.pathname.endsWith(".js") ? "" : "{}"); return; }
      response.end(url.pathname.startsWith("/flags") || url.pathname.startsWith("/decide") ? JSON.stringify({ featureFlags: {}, errorsWhileComputingFlags: false }) : JSON.stringify({ status: 1 }));
    });
    return;
  }
  // Profile photos in Storage: a real 1×1 PNG, as Supabase serves an image.
  if (url.pathname.startsWith("/storage/v1/object/public/avatars/")) { response.setHeader("Content-Type", "image/png"); response.end(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")); return; }
  // The private photos of the goals: kept in memory, given back through a signed link.
  if (goalsMode && url.pathname.startsWith("/storage/v1/object/")) {
    const place = url.pathname.slice("/storage/v1/object/".length), chunks = [], photos = tables.storedPhotos;
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks), done = (value) => response.end(JSON.stringify(value));
      if (request.method === "GET" && place.startsWith("sign/goal-photos/")) { const file = photos[place.slice(17)]; response.setHeader("Content-Type", "image/jpeg"); if (!file || url.searchParams.get("token") !== "qa") response.writeHead(400); response.end(file); return; }
      if (place === "sign/goal-photos") return done(JSON.parse(body).paths.map((name) => ({ path: name, error: photos[name] ? null : "not found", signedURL: photos[name] ? `/object/sign/goal-photos/${name}?token=qa` : null })));
      if (request.method === "DELETE") { for (const name of JSON.parse(body).prefixes) delete photos[name]; return done([]); }
      // A form with the file in it, or the file alone.
      const start = body.indexOf(Buffer.from([0xff, 0xd8, 0xff])), end = body.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2;
      photos[place.slice("goal-photos/".length)] = body.subarray(start, end); done({ Key: place, Id: "qa" });
    });
    return;
  }
  if (url.pathname === "/cgi/search.pl") { response.end(JSON.stringify({ products: [{ code: "3017620422003", product_name: "Pâte à tartiner QA", brands: "QA Foods", nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sugars_100g: 56.3, fiber_100g: 0, sodium_100g: 0.04 } }] })); return; }
  if (url.pathname.startsWith("/api/v2/product/")) { const known = url.pathname.includes("3017620422003"); response.end(JSON.stringify(known ? { status: 1, product: { code: "3017620422003", product_name: "Pâte à tartiner QA", brands: "QA Foods", serving_quantity: 15, nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sugars_100g: 56.3, fiber_100g: 0, sodium_100g: 0.04 } } } : { status: 0 })); return; }
  // The reset-email request succeeds so the confirmation screen can be checked; nothing is stored.
  if (url.pathname === "/auth/v1/recover" && request.method === "POST") { response.end("{}"); return; }
  // The journal's pages are stored for real: a page is read again after each save.
  if (eveningMode && url.pathname === "/rest/v1/evening_entries" && ["POST", "PATCH"].includes(request.method)) {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (request.method === "POST") {
        tables.evening_entries.unshift({ intention_done: false, facts: {}, starred: false, closed: true, secret: null, created_at: new Date().toISOString(), ...body });
        response.writeHead(201); response.end(); return;
      }
      const found = tables.evening_entries.filter((row) => [...url.searchParams].every(([key, filter]) => !filter.startsWith("eq.") || String(row[key]) === filter.slice(3)));
      found.forEach((row) => Object.assign(row, body));
      response.end(JSON.stringify(found.map(({ entry_date }) => ({ entry_date }))));
    });
    return;
  }
  if (friendsMode && url.pathname.startsWith("/rest/v1/rpc/")) {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => response.end(JSON.stringify(friendsFixture.friendsRpc(url.pathname.split("/").pop(), JSON.parse(Buffer.concat(chunks).toString("utf8")), tables, uid))));
    return;
  }
  // The home campaign ticks, drinks, eats and notes a mood for real: kept on the fixture tables.
  if (isHomeWrite(request.method, url.pathname)) {
    const name = url.pathname.split("/").pop();
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : null;
      const matches = (row) => [...url.searchParams].every(([key, filter]) => filter.startsWith("eq.") ? String(row[key]) === filter.slice(3) : filter === "is.null" ? row[key] == null : !filter.startsWith("in.(") || filter.slice(4, -1).split(",").includes(String(row[key])));
      const table = tables[name] ??= [];
      let changed = [];
      if (request.method === "POST") changed = [body].flat().map((values, index) => {
        const keys = url.searchParams.get("on_conflict")?.split(",");
        const same = keys && table.find((row) => keys.every((key) => row[key] === values[key]));
        if (same) return Object.assign(same, values);
        const row = { id: `abababab-0000-4000-8000-${String(requests.length * 10 + index).padStart(12, "0")}`, value: null, is_joker: false, note: null, created_at: new Date().toISOString(), ...(name === "friend_invites" ? { token: String(requests.length).padStart(32, "a"), expires_at: "2999-01-01T00:00:00Z", used_at: null } : name === "friend_challenges" ? { status: "proposed" } : {}), ...values };
        table.push(row);
        return row;
      });
      else { changed = table.filter(matches); if (request.method === "PATCH") changed.forEach((row) => Object.assign(row, body)); else tables[name] = table.filter((row) => !changed.includes(row)); }
      response.writeHead(request.method === "POST" ? 201 : 200); response.end(JSON.stringify(request.headers.accept?.includes("application/vnd.pgrst.object+json") ? changed[0] ?? null : changed));
    });
    return;
  }
  // The Budget campaign saves movements and settings: answered with a new id, nothing is stored.
  if ((budgetMode && request.method === "POST" && /^\/rest\/v1\/budget_[a-z_]+$/.test(url.pathname)) || (notesMode && request.method === "POST" && /^\/rest\/v1\/notes(_settings)?$/.test(url.pathname)) || (eveningMode && request.method === "POST" && /^\/rest\/v1\/evening_settings$/.test(url.pathname))) {
    if (notesMode && url.pathname === "/rest/v1/notes") {
      const chunks = [];
      request.on("data", (chunk) => chunks.push(chunk));
      request.on("end", () => (tables.sentNotes ??= []).push(JSON.parse(Buffer.concat(chunks).toString("utf8"))));
    } else request.resume();
    response.writeHead(201);
    const row = { id: `99999999-0000-4000-8000-${String(requests.length).padStart(12, "0")}` };
    response.end(JSON.stringify(request.headers.accept?.includes("application/vnd.pgrst.object+json") ? row : [row]));
    return;
  }
  // Editing or deleting a movement and reordering cards: answered with the row asked for, nothing is stored.
  if (((budgetMode && /^\/rest\/v1\/budget_[a-z_]+$/.test(url.pathname)) || (notesMode && /^\/rest\/v1\/notes(_settings)?$/.test(url.pathname)) || (eveningMode && /^\/rest\/v1\/evening_settings$/.test(url.pathname))) && (request.method === "PATCH" || request.method === "DELETE")) {
    request.resume();
    const id = url.searchParams.get("id")?.replace(/^eq\./, "") ?? null;
    response.end(JSON.stringify(id ? [{ id }] : []));
    return;
  }
  // The modules campaign turns modules off for real: the list is kept on the fixture profile.
  if ((modulesMode || newYearMode || daysOffMode) && request.method === "PATCH" && url.pathname === "/rest/v1/profiles") {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const patch = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      // Like the real one before migration 0042: an unknown column is refused and nothing is written.
      if ("fresh_start_kept" in patch && !("fresh_start_kept" in profile)) { response.writeHead(400); response.end(JSON.stringify({ code: "PGRST204", message: "Could not find the 'fresh_start_kept' column of 'profiles' in the schema cache" })); return; }
      Object.assign(profile, patch); response.end("[]");
    });
    return;
  }
  if (isHabitWrite(request.method, url.pathname)) {
    const name = url.pathname.split("/").pop();
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : null;
      const matches = (row) => [...url.searchParams].every(([key, filter]) => !filter.startsWith("eq.") || String(row[key]) === filter.slice(3));
      if (request.method === "DELETE") tables[name] = tables[name].filter((row) => !matches(row));
      else if (request.method === "PATCH") tables[name] = tables[name].map((row) => (matches(row) ? { ...row, ...body } : row));
      else {
        const same = tables[name].find((row) => row.habit_id === body.habit_id && row.log_date === body.log_date);
        if (same) Object.assign(same, body);
        else tables[name].push({ id: `b2b2b2b2-0000-4000-9000-${String(requests.length).padStart(12, "0")}`, value: null, is_joker: false, note: null, source: null, created_at: new Date().toISOString(), ...body });
      }
      response.writeHead(request.method === "POST" ? 201 : 200); response.end("[]");
    });
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") { response.writeHead(405); response.end("{}"); return; }
  const table = url.pathname.split("/")[3];
  if (fixtureState === "failure" && table === "workouts") { response.writeHead(503); response.end(JSON.stringify({ message: "QA_LOCAL_READ_FAILURE" })); return; }
  if (tables[table] === "missing") { response.writeHead(404); response.end(JSON.stringify({ code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` })); return; }
  let rows = tables[table] || [];
  if (fixtureState === "empty" && table !== "profiles") rows = [];
  if (fixtureState === "no-sets" && table === "workout_sets") rows = [];
  for (const [key, filter] of url.searchParams) {
    if (filter.startsWith("eq.")) rows = rows.filter((row) => String(row[key]) === filter.slice(3));
    if (filter.startsWith("gte.")) rows = rows.filter((row) => row[key] >= filter.slice(4));
    if (friendsMode && filter === "is.null") rows = rows.filter((row) => row[key] == null);
    if (filter.startsWith("lte.")) rows = rows.filter((row) => row[key] <= filter.slice(4));
    if (filter.startsWith("in.(")) { const values = filter.slice(4, -1).split(","); rows = rows.filter((row) => values.includes(String(row[key]))); }
  }
  // Accounts come back with the columns asked for only, like the real database: a forgotten column shows.
  const asked = url.searchParams.get("select");
  if (table === "budget_accounts" && asked && asked !== "*") rows = rows.map((row) => Object.fromEntries(asked.split(",").map((key) => [key.trim(), row[key.trim()] ?? null])));
  response.setHeader("Content-Range", `0-${Math.max(0, rows.length - 1)}/${rows.length}`);
  response.end(JSON.stringify(request.headers.accept?.includes("application/vnd.pgrst.object+json") ? rows[0] ?? null : rows));
});
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const reservePort = async () => { const server = http.createServer(); const port = await listen(server); await new Promise((resolve) => server.close(resolve)); return port; };
const mockPort = await listen(mock);
const appPort = await reservePort();
const debugPort = await reservePort();
const output = path.resolve(".next/qa");
const designSystem = process.argv.includes("--design-system");
await mkdir(output, { recursive: true });
const browserProfile = await mkdtemp(path.join(output, "edge-"));
const env = { ...process.env, NOTES_ENCRYPTION_KEY: notesMode || eveningMode || goalFilmMode ? Buffer.alloc(32, 7).toString("base64") : "", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${mockPort}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-fixture-key", ...(friendsMode ? { SUPABASE_SECRET_KEY: "local-fixture-key" } : {}), CALISTHENICS_SCHEMA_READY: sportModules || exercise3dMode ? "true" : "false", RUNNING_SCHEMA_READY: sportModules ? "true" : "false", NEXT_PUBLIC_PERFORMANCE_DEBUG: "true", PERFORMANCE_DEBUG: "true", OPENFOODFACTS_BASE_URL: `http://127.0.0.1:${mockPort}`, ...(analyticsMode ? { NEXT_PUBLIC_POSTHOG_KEY: "phc_qa_fixture", NEXT_PUBLIC_POSTHOG_HOST: `http://127.0.0.1:${mockPort}` } : { NEXT_PUBLIC_POSTHOG_KEY: "" }) };
if (designSystem) env.SPORT_UI_PREVIEW = "true";
let appLog = "";
const log = (data) => { appLog = (appLog + data).slice(-150000); };
const production = process.argv.includes("--production");
if (production) {
  // next dev generates .next/dev/types included by this repo's tsconfig. Do not
  // reuse a development output while building a fixture production bundle.
  const { rm } = await import("node:fs/promises");
  for (const file of ["routes.d.ts", "validator.ts"]) await rm(path.resolve(".next/dev/types", file), { force: true });
  console.log("Building a local fixture-only production bundle; rebuild normally after QA.");
  const build = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "build"], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  build.stdout.on("data", log); build.stderr.on("data", log);
  const code = await new Promise((resolve) => build.on("exit", resolve));
  if (code !== 0) { console.error(appLog); mock.close(); process.exit(1); }
}
const app = spawn(process.execPath, [require.resolve("next/dist/bin/next"), production ? "start" : "dev", "--hostname", "127.0.0.1", "--port", String(appPort)], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
app.stdout.on("data", log); app.stderr.on("data", log);
// The Meals campaign gives Edge a fake camera filming an EAN-13, so the scanner reads a real code.
// Written outside .next, which the production build clears.
const fakeCamera = nutrition ? await (await import("./qa-barcode.mjs")).writeBarcodeVideo("4006381333931", path.join(await mkdtemp(path.join((await import("node:os")).tmpdir(), "qa-camera-")), "barcode.mjpeg")) : null;
const browser = spawn(edge, ["--headless=new", "--disable-gpu", ...(fakeCamera ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${fakeCamera}`] : []), ...(anatomy || exerciseMedia || exercisePremiumV4 || authIntro || exercise3dMode || mood || goalsMode ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : []), "--disable-extensions", "--disable-background-networking", "--no-first-run", "--no-default-browser-check", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${browserProfile}`, "about:blank"], { windowsHide: true, stdio: "ignore" });
let socket;
let inspectPage;
let capturePage;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, label, timeout = 120000) {
  const started = Date.now();
  while (Date.now() - started < timeout) { try { const value = await check(); if (value) return value; } catch { /* server/DOM not ready */ } await pause(150); }
  throw new Error(`Timed out: ${label}`);
}
const results = { mode: `Edge headless + next ${production ? "start" : "dev"} + local auth/REST fixtures; not real-device or deployed-environment measurements`, viewports: [], navigation: [], consoleErrors: [], writes: [] };
const networkRequests = [];
try {
  await until(async () => (await fetch(`http://127.0.0.1:${appPort}/login`)).ok, "Next dev ready");
  const tabs = await until(async () => (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json(), "Edge CDP ready");
  const target = tabs.find((tab) => tab.type === "page" && tab.url === "about:blank") ?? tabs.find((tab) => tab.type === "page" && !tab.url.startsWith("chrome-extension:"));
  assert.ok(target, "No application page target in Edge");
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let serial = 0;
  const pending = new Map();
  const send = (method, params = {}, limit = 15000) => new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, limit);
    pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const task = pending.get(message.id); pending.delete(message.id);
      if (!task) return;
      if (message.error) task.reject(new Error(JSON.stringify(message.error))); else task.resolve(message.result);
    } else if (message.method === "Network.requestWillBeSent") networkRequests.push(message.params.request.url);
    else if (message.method === "Runtime.exceptionThrown") results.consoleErrors.push([message.params.exceptionDetails.text, message.params.exceptionDetails.exception?.description].filter(Boolean).join(" "));
    else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") results.consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(" "));
  };
  if (newYearMode) await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${(await import("./qa-clock.mjs")).moveClock})(${process.env.QA_CLOCK_SHIFT_MS})` });
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["https://*"] });
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  inspectPage = () => evaluate("({url:location.href, heading:document.querySelector('main h1')?.textContent, loading:!!document.querySelector('[data-route-loading]'), anatomy:document.querySelector('.anatomy-stage:has(canvas)')?{...document.querySelector('.anatomy-stage:has(canvas)').dataset}:null, active:document.activeElement?.outerHTML.slice(0,700),focusLog:window.__experienceFocusLog??null, text:document.body.innerText.slice(0,2500)})");
  capturePage = () => send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }).then(({ data }) => writeFile(path.join(output, "failure.png"), Buffer.from(data, "base64")));
  const tokenPart = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const accessToken = `${tokenPart({ alg: "HS256", typ: "JWT" })}.${tokenPart({ sub: uid, exp: expires, aud: "authenticated", role: "authenticated" })}.fixture`;
  const session = { access_token: accessToken, refresh_token: "fixture", expires_at: expires, expires_in: 3600, token_type: "bearer", user };
  await send("Network.setCookie", { name: "sb-127-auth-token", value: `base64-${tokenPart(session)}`, url: `http://127.0.0.1:${appPort}`, path: "/", httpOnly: false, secure: false });
  const ready = (route) => until(() => evaluate(`location.pathname === ${JSON.stringify(route)} && !!document.querySelector('main h1') && !document.querySelector('[data-route-loading]')`), route, 45000);
  const navigatePage = async (url) => {
    const previousDocument = await evaluate("performance.timeOrigin");
    await send("Page.navigate", { url }, 45000); // the dev server can take this long on a busy computer, like the wait below
    await until(() => evaluate(`performance.timeOrigin !== ${previousDocument} && document.readyState === 'complete'`), "new page loaded", 45000);
  };
  const navigateLink = async (href) => evaluate(`(() => {
    const href = ${JSON.stringify(href)};
    const matches = Array.from(document.querySelectorAll('a')).filter(link => link.getAttribute('href') === href);
    let target = matches.find(link => link.getClientRects().length);
    if (!target && matches.length) { matches[0].closest('details')?.querySelector('summary')?.click(); target = matches.find(link => link.getClientRects().length); }
    if (!target) throw new Error('No visible destination: ' + href);
    target.click();
  })()`);
  await navigatePage(`http://127.0.0.1:${appPort}/sport`);
  await ready("/sport");
  console.log("Sport Hub loaded with local fixtures.");
  if (!anatomyOnly && !exerciseMedia && !exercisePremiumV4 && !sportModules && !accountMenu && !authIntro && !sessionCards && !mood && !nutrition && !habitsMode && !home && !musculation && !reviewMode && !notificationsMode && !offlineMode && !analyticsMode && !exercise3dMode && !guideMode && !notesMode && !eveningMode && !budgetMode) {
  assert.ok(await evaluate("document.body.innerText.includes('QA Dos & Biceps')"));
  for (const width of [320, 360, 375, 390, 430, 768, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
    await pause(250);
    const dimensions = await evaluate("({ viewport: innerWidth, content: document.documentElement.scrollWidth })");
    assert.ok(dimensions.content <= dimensions.viewport + 1, `Overflow at ${width}px: ${JSON.stringify(dimensions)}`);
    results.viewports.push({ width, ...dimensions });
  }
  console.log("Seven viewport widths passed.");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  for (const route of ["/sport/musculation", "/sport/calendar", "/sport/stats", "/sport/calisthenics", "/sport/running", "/sport"]) {
    // Musculation's compact header has no section menu: leave it through the hub.
    if (route === "/sport/calendar") { await navigateLink("/sport"); await ready("/sport"); }
    await navigateLink(route);
    await ready(route);
    results.navigation.push(route);
    console.log(`Navigation passed: ${route}`);
    if (route === "/sport/calendar" && hub) {
      await evaluate("(() => { const summary = document.querySelector('.sport-context-picker summary'); summary.click(); summary.focus(); })()");
      await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      assert.ok(await evaluate("!document.querySelector('.sport-context-picker').open && document.activeElement === document.querySelector('.sport-context-picker summary')"));
    }
    if (route === "/sport/musculation") {
      await until(() => evaluate("(() => { const button = Array.from(document.querySelectorAll('button')).find(button => button.textContent.includes('Séance libre')); if (!button) return false; const key = Object.keys(button).find(key => key.startsWith('__reactProps$')); return !!key && typeof button[key].onClick === 'function'; })()"), "workout controls hydrated", 30000);
      await evaluate("Array.from(document.querySelectorAll('button')).find(button => button.textContent.includes('Séance libre')).click()");
      await until(() => evaluate("!!document.querySelector('input[aria-label=\"Nom de la séance\"]')"), "workout input", 15000);
      await evaluate("(() => { const input = document.querySelector('input[aria-label=\"Nom de la séance\"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'QA draft'); input.dispatchEvent(new Event('input', {bubbles:true})); window.qaDraftInput = input; })()");
      await until(() => evaluate("JSON.parse(localStorage.getItem('strength-draft-v1') || '{}').name === 'QA draft'"), "draft persisted");
      await evaluate("document.getElementById('sport-tab-program').click()");
      await evaluate("document.getElementById('sport-tab-session').click()");
      assert.ok(await evaluate("document.getElementById('sport-panel-session').hidden === false && document.getElementById('sport-panel-program').hidden === true"));
      await evaluate("document.getElementById('sport-tab-progress').click()");
      await evaluate("document.getElementById('sport-tab-session').click()");
      assert.ok(await evaluate("window.qaDraftInput === document.querySelector('input[aria-label=\"Nom de la séance\"]') && window.qaDraftInput.value === 'QA draft'"));
      results.draftPreservedAcrossTabs = true;
      if (hub) {
        // Musculation has its own compact header instead of the section picker.
        assert.ok(await evaluate("!!document.querySelector('[data-strength-header]') && getComputedStyle(document.querySelector('[data-sport-context-navigation]')).display === 'none'"));
        await evaluate("document.getElementById('sport-tab-history').click()");
        await evaluate("document.getElementById('sport-tab-session').click()");
        assert.ok(await evaluate("window.qaDraftInput === document.querySelector('input[aria-label=\"Nom de la séance\"]') && window.qaDraftInput.value === 'QA draft'"));
        results.queryNavigationPreservesDraft = true;
        results.contextMenuEscape = true;
      }
    }
    if (route === "/sport/stats") {
      await evaluate("document.querySelector('[role=status]')?.scrollIntoView({block:'center'})");
      await until(() => evaluate("!!document.querySelector('.recharts-wrapper svg')"), "deferred stats chart");
      results.deferredChartRendered = true;
    }
    const dimensions = await evaluate("({ viewport: innerWidth, content: document.documentElement.scrollWidth })");
    assert.ok(dimensions.content <= dimensions.viewport + 1, `Overflow on ${route}`);
  }
  for (const [language, theme] of [["fr", "light"], ["en", "dark"], ["ar", "system"]]) {
    profile.language = language; profile.theme = theme;
    await navigatePage(`http://127.0.0.1:${appPort}/sport`);
    await ready("/sport");
    await until(() => evaluate(`document.documentElement.lang === '${language}'`), `${language} hydration`);
    assert.equal(await evaluate("document.documentElement.dir"), language === "ar" ? "rtl" : "ltr");
    await until(() => evaluate(`document.documentElement.getAttribute('data-theme') === ${JSON.stringify(theme === "system" ? null : theme)}`), `${theme} hydration`);
    results.navigation.push(`${language}/${theme}`);
  }
  if (hub) {
    results.hubCases = [];
    for (const language of ["fr", "en", "ar"]) {
      for (const theme of ["light", "dark"]) {
        profile.language = language; profile.theme = theme;
        await navigatePage(`http://127.0.0.1:${appPort}/sport`); await ready("/sport");
        await until(() => evaluate(`document.documentElement.lang === '${language}' && document.documentElement.getAttribute('data-theme') === '${theme}'`), "hub locale/theme");
        assert.ok(await evaluate("!document.querySelector('[data-sport-context-navigation]')"));
        assert.ok(await evaluate("!document.body.innerText.includes('sport.hubDashboard.')"));
        assert.ok(await evaluate("document.querySelector('.sport-hub-week-stats').textContent.includes(new Intl.NumberFormat(document.documentElement.lang).format(300) + ' kg')"));
        assert.equal(await evaluate("document.querySelectorAll('[data-sport-plan] > li').length"), 7);
        assert.ok(await evaluate("!!document.querySelector('[data-sport-plan] > li[data-state=today], [data-sport-plan] > li[data-state=done]')"));
        assert.ok(await evaluate("!!document.querySelector('[data-sport-challenge] [role=progressbar]')"));
        assert.ok(await evaluate("[...document.querySelectorAll('[data-sport-trend]')].length >= 1"));
        assert.ok(await evaluate("[...document.querySelectorAll('img')].filter((img) => img.src.includes('images%2Fsport') || img.src.includes('/images/sport/')).length >= 4"));
        assert.equal(await evaluate("document.querySelectorAll('.sport-hub-disciplines > a').length"), 3);
        assert.ok(await evaluate("document.getElementById('sport-next-session').textContent.includes('QA Programme')"));
        for (const width of [320, 360, 375, 390, 430, 768, 1440]) {
          await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 }); await pause(100);
          const dimensions = await evaluate("({ viewport: innerWidth, content: document.documentElement.scrollWidth })");
          assert.ok(dimensions.content <= dimensions.viewport + 1, `Hub overflow ${language}/${theme}/${width}`);
          results.hubCases.push({ language, theme, width, ...dimensions });
        }
        await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await evaluate("scrollTo(0,0)"); await pause(300);
        await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }).then(({ data }) => writeFile(path.join(output, `hub-${language}-${theme}.png`), Buffer.from(data, "base64")));
      }
    }
    profile.theme = "system";
    results.systemThemes = [];
    for (const scheme of ["light", "dark"]) {
      await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
      await navigatePage(`http://127.0.0.1:${appPort}/sport`); await ready("/sport");
      await until(() => evaluate("!document.documentElement.hasAttribute('data-theme')"), "system theme");
      results.systemThemes.push({ scheme, background: await evaluate("getComputedStyle(document.body).backgroundColor") });
    }
    assert.notEqual(results.systemThemes[0].background, results.systemThemes[1].background);
    profile.language = "fr"; profile.theme = "light";
    fixtureState = "no-sets";
    await navigatePage(`http://127.0.0.1:${appPort}/sport`); await ready("/sport");
    assert.ok(await evaluate("document.querySelector('.sport-hub-week-stats').textContent.includes('—')"));
    fixtureState = "empty";
    await navigatePage(`http://127.0.0.1:${appPort}/sport`); await ready("/sport");
    assert.ok(await evaluate("!document.body.innerText.includes('QA Dos & Biceps') && !document.body.innerText.includes('QA Programme')"));
    assert.ok(await evaluate("!!document.querySelector('[data-sport-empty]') && !document.getElementById('sport-next-session')"));
    assert.equal(await evaluate("document.querySelectorAll('[data-sport-start]').length"), 3);
    assert.ok(await evaluate("document.querySelector('[data-sport-ring]').textContent.trim().startsWith('0')"));
    await pause(200);
    await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }).then(({ data }) => writeFile(path.join(output, "hub-empty.png"), Buffer.from(data, "base64")));
    results.hubEmptyState = true; results.hubUnknownVolume = true;
    fixtureState = "normal";
    await navigatePage(`http://127.0.0.1:${appPort}/sport`); await ready("/sport");
    await navigateLink("/sport/musculation?tab=program"); await ready("/sport/musculation");
    await until(() => evaluate("document.getElementById('sport-tab-program').getAttribute('aria-selected') === 'true'"), "hub programs shortcut");
    await navigateLink("/sport"); await ready("/sport");
    await navigateLink("/sport/calendar#sport-calendar-activities"); await ready("/sport/calendar");
    assert.ok(await evaluate("location.hash === '#sport-calendar-activities' && !!document.getElementById('sport-calendar-activities')"));
    await navigatePage(`http://127.0.0.1:${appPort}/sport?date=${today}`); await ready("/sport/musculation");
    await until(() => evaluate("document.getElementById('sport-tab-history').getAttribute('aria-selected') === 'true'"), "legacy sport date redirect");
    results.legacyDateRedirect = true;
    const beforeFailureErrors = results.consoleErrors.length;
    fixtureState = "failure";
    await navigatePage(`http://127.0.0.1:${appPort}/sport`);
    await until(() => evaluate("!!document.querySelector('.sport-error-state button')"), "read error state", 30000);
    await until(() => evaluate("(() => { const button=document.querySelector('.sport-error-state button'); const key=Object.keys(button).find(key=>key.startsWith('__reactProps$')); return !!key && typeof button[key].onClick === 'function'; })()"), "retry control hydrated", 30000);
    fixtureState = "normal";
    await evaluate("document.querySelector('.sport-error-state button').click()");
    await ready("/sport");
    assert.ok(await evaluate("document.body.innerText.includes('QA Dos & Biceps') && !document.querySelector('.sport-error-state')"));
    results.intentionalReadFailure = { recovered: true, reportedErrors: results.consoleErrors.splice(beforeFailureErrors) };
    console.log("Sport Hub: 42 locale/theme/width combinations, System, empty states, shortcuts, legacy redirect and read-error retry passed.");
  }
  if (designSystem) {
    results.designSystem = [];
    for (const language of ["fr", "en", "ar"]) {
      for (const theme of ["light", "dark"]) {
        profile.language = language; profile.theme = theme;
        await navigatePage(`http://127.0.0.1:${appPort}/sport/design-system`);
        await ready("/sport/design-system");
        await until(() => evaluate(`document.documentElement.lang === '${language}' && document.documentElement.getAttribute('data-theme') === '${theme}'`), "preview hydration");
        assert.ok(await evaluate("!document.body.innerText.includes('sport.ui.')"), "Missing UI translation");
        for (const width of [320, 360, 390, 430, 768, 1440]) {
          await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
          await pause(120);
          const dimensions = await evaluate("({ viewport: innerWidth, content: document.documentElement.scrollWidth })");
          assert.ok(dimensions.content <= dimensions.viewport + 1, `Preview overflow at ${language}/${theme}/${width}`);
          results.designSystem.push({ language, theme, width, ...dimensions });
        }
        const contrast = await evaluate(`(() => {
          const button = document.querySelector('[data-sport-design-preview] .sport-button-primary');
          const style = getComputedStyle(button);
          const context = document.createElement('canvas').getContext('2d');
          const luminance = color => { context.fillStyle = color; context.fillRect(0,0,1,1); const rgb = context.getImageData(0,0,1,1).data; const linear = [rgb[0],rgb[1],rgb[2]].map(value => { value /= 255; return value <= .04045 ? value / 12.92 : ((value+.055)/1.055)**2.4; }); return linear[0]*.2126+linear[1]*.7152+linear[2]*.0722; };
          const a=luminance(style.color), b=luminance(style.backgroundColor);
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        })()`);
        assert.ok(contrast >= 4.5, `Primary button contrast ${contrast} at ${theme}`);
        results.designSystem.at(-1).primaryButtonContrast = contrast;
        await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await evaluate("scrollTo(0,0)"); await pause(250);
        await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }).then(({ data }) => writeFile(path.join(output, `design-${language}-${theme}.png`), Buffer.from(data, "base64")));
      }
    }
    await evaluate("document.querySelectorAll('.sport-segment')[1].click()");
    assert.ok(await evaluate("document.querySelectorAll('.sport-segment')[1].getAttribute('aria-pressed') === 'true'"));
    await evaluate("document.querySelector('.sport-error-state button').click()");
    assert.ok(await evaluate("!document.querySelector('.sport-error-state')"));
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.sport-spinner')).animationName"), "none");
    results.reducedMotionRespected = true;
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await evaluate("document.querySelector('.sport-button-primary').focus()");
    assert.ok(await evaluate("parseFloat(getComputedStyle(document.activeElement).outlineWidth) >= 2"));
    const targets = await evaluate("Array.from(document.querySelectorAll('[data-sport-design-preview] .sport-button, [data-sport-design-preview] .sport-segment')).map(element => ({width:element.getBoundingClientRect().width,height:element.getBoundingClientRect().height})).filter(size => size.width && size.height)");
    assert.ok(targets.every(size => size.width >= 44 && size.height >= 44));
    results.touchTargets44px = true;
    await send("Network.setCacheDisabled", { cacheDisabled: true });
    await send("Network.setBlockedURLs", { urls: ["https://*", "*strength.webp*"] });
    await send("Page.reload", { ignoreCache: true }); await ready("/sport/design-system");
    await evaluate("document.querySelector('.sport-discipline-card').scrollIntoView({block:'center'})");
    await until(() => evaluate("!document.querySelector('.sport-discipline-card').querySelector('.sport-media img')"), "image error fallback", 15000);
    assert.ok(await evaluate("document.querySelector('.sport-discipline-card .sport-media').getBoundingClientRect().height > 100"));
    results.imageFallbackStable = true;
    await send("Network.setBlockedURLs", { urls: ["https://*"] });
    console.log("Design system: 36 language/theme/viewport combinations, contrast, controls, motion and image fallback passed.");
  }
  if (exerciseLibrary) {
    const { checkExerciseLibrary } = await import("./exercise-browser-checks.mjs");
    await checkExerciseLibrary({ send, evaluate, navigatePage, navigateLink, ready, until, pause, results, profile, requests, output, appPort, tables, setFixture: (value) => { fixtureState = value; } });
  }
  }
  if (anatomy) {
    const { checkAnatomy } = anatomyV3Only ? await import("./anatomy-v3-browser-checks.mjs") : await import("./anatomy-browser-checks.mjs");
    await checkAnatomy({ send, evaluate, navigatePage, ready, until, pause, results, profile, requests, networkRequests, output, appPort });
  }
  if (exerciseMedia && !process.argv.includes("--experience-only")) {
    const { checkExerciseMedia } = await import(exerciseMediaV3 ? "./exercise-media-v3-browser-checks.mjs" : exerciseMediaV2 ? "./exercise-media-v2-browser-checks.mjs" : "./exercise-media-browser-checks.mjs");
    await checkExerciseMedia({ send, evaluate, navigatePage, ready, until, pause, results, profile, requests, networkRequests, output, appPort });
  }
  if (sessionCards) {
    const { checkSessionCards } = await import("./session-cards-browser-checks.mjs");
    await checkSessionCards({ send, evaluate, navigatePage, ready, until, pause, results, profile, requests, output, appPort });
  }
  if (authIntro) {
    const { checkAuthIntro } = await import("./auth-intro-browser-checks.mjs");
    await checkAuthIntro({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort });
  }
  if (sportModules) {
    const { checkSportModules } = await import("./sport-modules-browser-checks.mjs");
    await checkSportModules({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, uid, requests, output, appPort, setFixture: (value) => { fixtureState = value; } });
  }
  if (accountMenu) {
    const { checkMobileAccountMenu } = await import("./mobile-account-menu-browser-checks.mjs");
    await checkMobileAccountMenu({ send, evaluate, navigatePage, ready, until, pause, results, profile, requests, output, appPort });
  }
  if (home) {
    const { checkHome } = await import("./home-browser-checks.mjs");
    await checkHome({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, today, output, appPort, setFixture: (value) => { fixtureState = value; } });
  } else if (daysOffMode) {
    const { checkDaysOff } = await import("./days-off-browser-checks.mjs");
    await checkDaysOff({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort });
  } else if (habitsMode && !modulesMode && !newYearMode && !reviewMode && !notificationsMode && !offlineMode && !analyticsMode && !guideMode && !toastsMode && !goalsMode && !friendsMode) {
    const { checkHabits } = await import("./habits-browser-checks.mjs");
    await checkHabits({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort, setFixture: (value) => { fixtureState = value; } });
  }
  if (nutrition && !home && !reviewMode && !modulesMode && !newYearMode) {
    const { checkNutrition } = await import("./nutrition-browser-checks.mjs");
    await checkNutrition({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort, setFixture: (value) => { fixtureState = value; } });
  }
  if (friendsMode) {
    const { checkFriends } = await import("./friends-browser-checks.mjs");
    await checkFriends({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort, uid });
  } else if (goalFilmMode) {
    const { checkGoalFilm } = await import("./goals-film-browser-checks.mjs");
    await checkGoalFilm({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort });
  } else if (goalsMode) {
    const { checkGoals } = await import("./goals-browser-checks.mjs");
    await checkGoals({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort });
  }
  if (exercise3dMode) {
    const { checkExercise3D } = await import("./exercise-3d-browser-checks.mjs");
    await checkExercise3D({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort });
  }
  if (analyticsMode) {
    const { checkAnalytics } = await import("./analytics-browser-checks.mjs");
    await checkAnalytics({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort, analyticsRequests });
  }
  if (offlineMode) {
    const { checkOffline } = await import("./offline-browser-checks.mjs");
    await checkOffline({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort, mockPort });
  }
  if (notesMode) {
    const { checkNotes } = await import("./notes-browser-checks.mjs");
    await checkNotes({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, requests, output, appPort });
  }
  if (newYearMode) {
    const { checkNewYear } = await import("./new-year-browser-checks.mjs");
    await checkNewYear({ evaluate, send, navigatePage, ready, until, pause, results, profile, tables, output, appPort });
  }
  if (modulesMode) {
    const { checkModules } = await import("./modules-browser-checks.mjs");
    await checkModules({ evaluate, send, navigatePage, ready, until, pause, results, profile, output, appPort });
  }
  if (eveningMode) {
    const { checkEvening } = await import("./evening-browser-checks.mjs");
    await checkEvening({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, requests, output, appPort });
  }
  if (budgetMode) {
    const { checkBudget } = await import("./budget-browser-checks.mjs");
    await checkBudget({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, requests, output, appPort });
  }
  if (toastsMode) {
    const { checkToasts } = await import("./toast-browser-checks.mjs");
    await checkToasts({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, output, appPort });
  }
  if (guideMode) {
    const { checkGuide } = await import("./guide-browser-checks.mjs");
    await checkGuide({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort });
  }
  if (notificationsMode) {
    const { checkNotifications } = await import("./notifications-browser-checks.mjs");
    await checkNotifications({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort });
  }
  if (reviewMode) {
    const { checkReview } = await import("./review-browser-checks.mjs");
    await checkReview({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort });
  }
  if (mood) {
    const { checkMood } = await import("./mood-browser-checks.mjs");
    await checkMood({ send, evaluate, navigatePage, ready, until, pause, results, profile, output, appPort, setFixture: (value) => { fixtureState = value; } });
  }
  if (exercisePremiumV4) {
    const { checkExercisePremiumV4 } = await import("./exercise-premium-v4-browser-checks.mjs");
    await checkExercisePremiumV4({ send, evaluate, navigatePage, ready, until, pause, results, profile, requests, output, appPort });
  }
  if (musculation) {
    const { checkMusculation } = await import("./musculation-browser-checks.mjs");
    await checkMusculation({ send, evaluate, navigatePage, ready, until, pause, results, profile, tables, uid, requests, output, appPort });
  }
  if (exerciseExperienceV3) {
    const { checkExerciseExperience } = await import("./exercise-experience-v3-browser-checks.mjs");
    await checkExerciseExperience({ send, evaluate, navigatePage, ready, until, pause, results, profile, requests, networkRequests, output, appPort });
  }
  results.writes = requests.filter((request) => !["GET", "HEAD"].includes(request.method) && !(friendsMode && request.resource.startsWith("/rest/v1/rpc/")) && !isHabitWrite(request.method, request.resource) && !isHomeWrite(request.method, request.resource) && !(goalFilmMode && /^\/storage\/v1\/object\/(sign\/)?goal-photos(\/|$)/.test(request.resource)) && !(analyticsMode && /^\/(e|i|batch|flags|decide|s)(\/|$)/.test(request.resource)) && !(authIntro && ["/auth/v1/logout", "/auth/v1/token", "/auth/v1/recover"].includes(request.resource)) && !((guideMode || budgetMode || modulesMode || newYearMode || daysOffMode) && request.method === "PATCH" && request.resource === "/rest/v1/profiles") && !(budgetMode && ["POST", "PATCH", "DELETE"].includes(request.method) && /^\/rest\/v1\/budget_/.test(request.resource)) && !(notesMode && ["POST", "PATCH", "DELETE"].includes(request.method) && /^\/rest\/v1\/notes(_settings)?$/.test(request.resource)) && !(eveningMode && ["POST", "PATCH"].includes(request.method) && /^\/rest\/v1\/evening_(entries|settings)$/.test(request.resource)));
  assert.deepEqual(results.writes, []);
  if (!sportModules && !reviewMode && !goalsMode && !friendsMode) assert.ok(!requests.some((request) => (exercise3dMode ? /running_/ : /calisthenics_|running_/).test(request.resource)), "Disabled disciplines queried their schema");
  assert.deepEqual(results.consoleErrors, []);
  await pause(500);
  await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }).then(({ data }) => writeFile(path.join(output, "sport-ar-system.png"), Buffer.from(data, "base64")));
  results.requestCount = requests.length;
  await writeFile(path.join(output, "browser-results.json"), `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify({ ...results, designSystem: undefined, hubCases: undefined, exerciseLibraryCases: undefined, exerciseMediaV2: results.exerciseMediaV2 ? { ...results.exerciseMediaV2, cases: results.exerciseMediaV2.cases.length, sheetCases: results.exerciseMediaV2.sheetCases.length } : undefined, anatomy: results.anatomy ? { ...results.anatomy, cases: results.anatomy.cases.length } : undefined, ...(designSystem ? { designSystemCases: results.designSystem?.length ?? 0 } : {}), ...(hub ? { hubCases: results.hubCases?.length ?? 0 } : {}), ...(exerciseLibrary ? { exerciseLibraryCases: results.exerciseLibraryCases?.length ?? 0 } : {}) }, null, 2));
} catch (error) {
  if (inspectPage) console.error(JSON.stringify(await inspectPage().catch(() => null)));
  if (capturePage) await capturePage().catch(() => {});
  console.error(JSON.stringify({ requestCount: requests.length, recentRequests: requests.slice(-12), exceptions: results.consoleErrors }));
  await writeFile(path.join(output, "failure.log"), `${error.stack}\n${appLog}`);
  console.error(error.message);
  console.error(`Local diagnostic: ${path.join(output, "failure.log")}`);
  process.exitCode = 1;
} finally {
  socket?.close();
  browser.kill(); app.kill();
  await new Promise((resolve) => mock.close(resolve));
}
