/** Goals of every kind on the fixture tables, and what they are linked to (used by --goals). */
const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
export const GOAL_ID = (n) => `90a10000-0000-4000-8000-00000000000${n}`;

/** `film`: also a goal three camps up, with a logbook begun (used by --goals-film). */
export function addGoals({ tables, uid, created, film = false }) {
  const own = { user_id: uid, created_at: created, updated_at: created };
  tables.budget_settings = [{ user_id: uid, enabled: true, currency: "EUR", rates: {}, updated_at: created }];
  tables.budget_accounts = [{ ...own, id: "abcdef00-0000-4000-8000-000000000000", name: "Épargne", kind: "savings", currency: "EUR", opening_balance: 1240, last4: null, style: "emerald", position: 0, archived: false }];
  tables.budget_goals = [["Japon", 3000, 1240, null], ["Coussin de sécurité", 1000, 1000, null]].map(([name, target, saved, due_on], position) => ({ ...own, id: `3333333${position}-0000-4000-8000-000000000000`, name, target, saved, due_on, account_id: tables.budget_accounts[0].id, position }));
  tables.running_sessions = [];
  for (const [index, offset, km] of [[0, 60, 5.2], [1, 20, 6.8], [2, 6, 6.1]]) {
    const id = `abcdabcd-0000-4000-8000-${String(index).padStart(12, "0")}`;
    tables.workouts.push({ ...own, id, workout_date: day(offset), activity: "Course QA", duration_minutes: 40, intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "running" });
    tables.running_sessions.push({ ...own, workout_id: id, name: "Course QA", run_type: "easy", distance_km: km, duration_seconds: 2400, elevation_gain_m: 0, average_heart_rate: null, cadence_spm: null });
  }
  tables.calisthenics_skills = [{ ...own, id: "abababa0-0000-4000-8000-000000000000", name: "Handstand", skill_key: "handstand", current_step: 1, target_step: 3, progression_steps: ["Tenue contre le mur", "Tenue contrôlée contre le mur", "Essais sans mur", "Tenue sans mur"], step_goals: [], measurement_type: "hold", started_on: day(30), notes: "" }];
  tables.calisthenics_skill_logs = [];
  const goal = (n, peak, color, icon, name, why, kind, more) => ({ ...own, id: GOAL_ID(n), name, icon, color, why, kind, source_id: null, unit: "", start_value: 0, target: null, current_value: 0, start_share: 0, steps: [], started_on: day(100), due_on: day(-260), peak, status: "active", reached_on: null, week_on: null, week_share: null, ...more });
  const steps = (names, done) => names.map((text, i) => ({ id: `n${i}`, text, done: i < done }));
  tables.goals = [
    goal(1, 1, "green", "hand-coins", "Économiser 3 000 €", "Partir au Japon sans crédit.", "savings", { source_id: tables.budget_goals[0].id }),
    goal(2, 2, "rose", "person-simple-run", "Courir 10 km sans m’arrêter", "Finir la course du quartier avec mon frère.", "run", { start_value: 5.2, target: 10, started_on: day(50), due_on: day(-60) }),
    goal(3, 3, "blue", "car", "Avoir mon permis", "Ne plus dépendre du dernier bus.", "steps", { steps: steps(["M’inscrire à l’auto-école", "Réussir le code", "Faire 20 h de conduite", "Passer un examen blanc", "Réussir l’examen"], 2), due_on: day(-130) }),
    goal(4, 0, "violet", "flower-lotus", "Méditer 100 jours", "", "habit", { source_id: tables.habits[0].id, target: 100, started_on: day(60), due_on: day(-90) }),
    goal(5, 1, "violet", "books", "Lire 12 livres", "Lâcher le téléphone le soir.", "count", { unit: "livres", target: 12, current_value: 2, status: "paused" }),
    goal(6, 1, "amber", "barbell", "Faire 10 tractions", "", "count", { unit: "tractions", target: 10, current_value: 10, status: "reached", reached_on: day(29) }),
  ];
  tables.goal_pages = []; tables.storedPhotos = {};
  if (!film) return;
  tables.goals.push(goal(7, 4, "green", "books", "Lire 12 livres", "Lâcher le téléphone le soir.", "count", { unit: "livres", target: 12, current_value: 10, started_on: day(230), due_on: day(-120) }));
  const page = (n, camp, on, note = "") => ({ user_id: uid, goal_id: GOAL_ID(n), camp, reached_on: day(on), note, secret: null, photo: null, created_at: created, updated_at: created });
  tables.goal_pages = [page(7, "3", 170, "Premier camp. Le téléphone dort dans la cuisine."), page(7, "6", 96), page(3, "n0", 90), page(3, "n1", 60), page(3, "n2", 30, "Il pleuvait, j’ai calé deux fois."), page(3, "n3", 8)];
}
