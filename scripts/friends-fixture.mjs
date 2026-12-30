/** Three friends, what they share and our challenges, on the fixture tables (used by --friends). */
const day = (offset) => { const date = new Date(); date.setDate(date.getDate() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
export const PERSON = (n) => `5a5a5a5a-0000-4000-8000-00000000000${n}`;
export const CHALLENGE = "c4c4c4c4-0000-4000-8000-000000000001";
export const TOKEN = "0123456789abcdef0123456789abcdef";

export function addFriends({ tables, uid, created }) {
  const [sara, mehdi, lina, karim] = [1, 2, 3, 4].map(PERSON), habit = "e1e1e1e1-0000-4000-8000-000000000001";
  for (const [id, display_name] of [[sara, "Sara"], [mehdi, "Mehdi"], [lina, null], [karim, "Karim"]]) tables.profiles.push({ id, display_name, avatar_url: null, language: "fr", theme: "dark", modules_off: [], email: "secret@example.invalid", weight_kg: 61.7 });
  tables.friends = [[uid, sara, ["running", `habit:${tables.habits[4].id}`]], [sara, uid, ["running", `habit:${habit}`]], [uid, mehdi, []], [mehdi, uid, ["strength"]], [uid, lina, []], [lina, uid, []]]
    .map(([user_id, friend_id, shares], i) => ({ user_id, friend_id, shares, created_at: `2026-12-0${1 + Math.floor(i / 2)}T08:00:00Z` }));
  tables.friend_invites = []; tables.friend_cheers = [{ from_id: mehdi, to_id: uid, cheered_on: day(0), created_at: new Date().toISOString() }];
  tables.friend_challenges = [{ id: CHALLENGE, created_by: sara, other_id: uid, kind: "run", target: 100, started_on: day(30), due_on: day(-30), status: "proposed", created_at: created }];
  tables.running_sessions = [];
  let n = 0;
  const run = (user_id, offset, km) => { const id = `f0f0f0f0-0000-4000-8000-${String(++n).padStart(12, "0")}`; tables.workouts.push({ id, user_id, workout_date: day(offset), activity: "SECRET-PARCOURS", duration_minutes: Math.round(km * 6), intensity: 3, notes: "SECRET-NOTE", muscle_groups: [], template_id: null, discipline: "running", created_at: `${day(offset)}T07:40:00Z` }); tables.running_sessions.push({ workout_id: id, user_id, name: "SECRET-PARCOURS", run_type: "easy", distance_km: km, duration_seconds: km * 360, created_at: created }); };
  for (const [offset, km] of [[0, 8.2], [2, 6], [9, 7], [16, 5], [23, 4], [29, 4]]) run(sara, offset, km);
  for (const [offset, km] of [[1, 6], [8, 7], [15, 8], [22, 5]]) run(uid, offset, km);
  // Not shared by Sara: must never be seen.
  tables.workouts.push({ id: "f0f0f0f0-0000-4000-8000-0000000000aa", user_id: sara, workout_date: day(0), activity: "SECRET-MUSCU", duration_minutes: 300, intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "strength", created_at: created });
  tables.workouts.push({ id: "f0f0f0f0-0000-4000-8000-0000000000bb", user_id: mehdi, workout_date: day(0), activity: "SECRET-SEANCE", duration_minutes: 65, intensity: 3, notes: null, muscle_groups: [], template_id: null, discipline: "strength", created_at: `${day(0)}T09:15:00Z` });
  const own = { ...tables.habits[0], user_id: sara, kind: "check", auto_source: null, created_at: `${day(60)}T08:00:00Z` };
  tables.habits.push({ ...own, id: habit, name: "Méditation" }, { ...own, id: "e1e1e1e1-0000-4000-8000-000000000002", name: "SECRET-HABITUDE" });
  for (let i = 1; i <= 9; i++) tables.habit_logs.push({ id: `e2e2e2e2-0000-4000-8000-00000000000${i}`, habit_id: habit, user_id: sara, log_date: day(i), note: "SECRET", source: null, value: null, is_joker: false, created_at: `${day(i)}T20:00:00Z` });
}

/** The database's own functions, as migration 0048 writes them. */
export function friendsRpc(name, args, tables, uid) {
  const invite = tables.friend_invites.find((row) => row.token === args.p_token), are = (id) => tables.friends.some((row) => row.user_id === uid && row.friend_id === id);
  if (name === "remove_friend") { const pair = (a, b) => (a === uid && b === args.p_friend) || (a === args.p_friend && b === uid); tables.friends = tables.friends.filter((row) => !pair(row.user_id, row.friend_id)); tables.friend_challenges = tables.friend_challenges.filter((row) => !pair(row.created_by, row.other_id)); return null; }
  if (!invite) return { status: "unknown" };
  if (invite.user_id === uid) return { status: "self" };
  if (are(invite.user_id)) return { status: "already", friend: invite.user_id };
  if (invite.used_at) return { status: "used" };
  if (name === "friend_invite_info") return { status: "open", name: tables.profiles.find((row) => row.id === invite.user_id).display_name, avatar: null };
  const at = new Date().toISOString();
  tables.friends.push({ user_id: uid, friend_id: invite.user_id, shares: [], created_at: at }, { user_id: invite.user_id, friend_id: uid, shares: [], created_at: at }); invite.used_at = at;
  return { status: "ok", friend: invite.user_id };
}
