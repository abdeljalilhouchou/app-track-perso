import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { fillGoals } from "@/lib/goals-data";
import { progress } from "@/lib/goals";
import { addDays, weekStart, withCountsFrom, type LogLite } from "@/lib/habits-v2";
import { readDaysOff, withDaysOff, type DaysOff } from "@/lib/days-off";
import { readFreshStart } from "@/lib/new-year";
import { parseModulesOff } from "@/lib/modules";
import { challengeSums, colorOf, idsOf, isSport, readShares, SPORTS, weekOf, type Challenge, type ChallengeKind, type PersonRows, type Share, type Week, type WorkoutLite } from "@/lib/friends";

type Client = Awaited<ReturnType<typeof createClient>>;
/** Goals that can be shown: savings stay in Budget, which is never shared. */
export const SHAREABLE_GOALS = ["habit", "run", "skill", "count", "steps"];
/** As far back as the streaks of the home page. */
const LOG_DAYS = 400;

const CHUNK = 80;
async function inChunks<T>(ids: string[], read: (part: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await read(ids.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
  }
  return rows;
}
const kilometres = async (client: Client, workouts: { id: string; discipline: string | null }[]) => new Map((await inChunks(
  workouts.filter((workout) => workout.discipline === "running").map((workout) => workout.id),
  (part) => client.from("running_sessions").select("workout_id, distance_km").in("workout_id", part),
)).map((run) => [run.workout_id, Number(run.distance_km) || 0]));

type ProfileRow = { id: string } & Record<string, unknown>;
type Asked = { id: string; profile: ProfileRow | null; shares: readonly Share[] };

/**
 * The rows behind what these people share, and nothing more: their sports, and the very habits and
 * goals of the list. Read all together, then given back person by person.
 */
async function readPeople(client: Client, people: Asked[], today: string): Promise<Map<string, PersonRows>> {
  const since = addDays(weekStart(today), -7), sporty = people.filter((person) => person.shares.some(isSport)).map((person) => person.id);
  const habitIds = [...new Set(people.flatMap((person) => idsOf(person.shares, "habit")))], goalIds = [...new Set(people.flatMap((person) => idsOf(person.shares, "goal")))];
  const [workouts, habits, goals] = await Promise.all([
    sporty.length ? fetchAllRows((from, to) => client.from("workouts").select("id, user_id, workout_date, duration_minutes, discipline, created_at").in("user_id", sporty)
      .gte("workout_date", since).lte("workout_date", today).order("workout_date").order("id").range(from, to)) : [],
    inChunks(habitIds, (part) => client.from("habits").select("*").in("id", part).eq("archived", false)),
    inChunks(goalIds, (part) => client.from("goals").select("*").in("id", part).in("kind", SHAREABLE_GOALS)),
  ]);
  const logsOf = async () => {
    const rows: (LogLite & { user_id: string; created_at: string })[] = [];
    for (let i = 0; i < habits.length; i += CHUNK) rows.push(...await fetchAllRows((from, to) => client.from("habit_logs").select("habit_id, user_id, log_date, value, is_joker, created_at").in("habit_id", habits.slice(i, i + CHUNK).map((habit) => habit.id))
      .gte("log_date", addDays(today, -LOG_DAYS)).lte("log_date", today).order("log_date").order("habit_id").range(from, to)));
    return rows;
  };
  const [km, logs] = await Promise.all([kilometres(client, workouts), logsOf()]);
  const entries = await Promise.all(people.map(async ({ id, profile, shares }): Promise<[string, PersonRows]> => {
    const daysOff: DaysOff | null = readDaysOff(profile), shared = new Set<string>(shares);
    // A row counts only for its owner, even if its id were in someone else's list.
    const ownGoals = goals.filter((goal) => goal.user_id === id && shared.has(`goal:${goal.id}`));
    const filled = ownGoals.length ? (await fillGoals(client, id, ownGoals, today, daysOff)).goals : [];
    return [id, {
      workouts: workouts.filter((workout) => workout.user_id === id) as WorkoutLite[], km,
      habits: withDaysOff(withCountsFrom(habits.filter((habit) => habit.user_id === id && shared.has(`habit:${habit.id}`)), readFreshStart(profile as { fresh_start_on?: unknown } | null)), daysOff, today),
      logs: logs.filter((log) => log.user_id === id),
      goals: filled.filter((goal) => !goal.broken).map((goal) => ({ id: goal.id, name: goal.name, share: goal.status === "reached" ? 1 : progress(goal) })),
    }];
  }));
  return new Map(entries);
}

export type Friend = {
  id: string;
  /** Null when the person has not written a name: never their e-mail instead. */
  name: string | null;
  avatar: string | null;
  color: string;
  /** What I show this friend. */
  shares: Share[];
  /** This friend turned the module off: nothing of theirs is shown. */
  off: boolean;
};

export type Circle = { friends: Friend[]; theirs: Map<string, readonly Share[]>; profiles: Map<string, ProfileRow> };

/**
 * My friends, in the order we became friends, with what each of them shows me; null before
 * migration 0048. The list comes from my own session: two-factor and row level security apply
 * before anything of someone else is read.
 */
export const loadCircle = cache(async (): Promise<Circle | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("friends").select("friend_id, shares, created_at").eq("user_id", user.id).order("created_at").order("friend_id");
  if (error) return null;
  if (!data?.length) return { friends: [], theirs: new Map(), profiles: new Map() };
  const ids = data.map((row) => row.friend_id), admin = createAdminClient();
  const [back, people] = await Promise.all([
    admin.from("friends").select("user_id, shares").eq("friend_id", user.id).in("user_id", ids),
    // Every column: naming one that a migration has not added yet would fail. Only the name and the photo leave the server.
    admin.from("profiles").select("*").in("id", ids),
  ]);
  if (back.error || people.error) throw new Error((back.error ?? people.error)!.message);
  const profiles = new Map((people.data ?? []).map((row) => [row.id, row as ProfileRow]));
  const isOff = (id: string) => parseModulesOff(profiles.get(id)?.modules_off).includes("amis");
  return {
    profiles,
    theirs: new Map((back.data ?? []).map((row) => [row.user_id, isOff(row.user_id) ? [] : readShares(row.shares)])),
    friends: data.map((row, index) => {
      const profile = profiles.get(row.friend_id), name = typeof profile?.display_name === "string" ? profile.display_name.trim() : "";
      return { id: row.friend_id, name: name || null, avatar: typeof profile?.avatar_url === "string" ? profile.avatar_url : null, color: colorOf(index), shares: readShares(row.shares), off: isOff(row.friend_id) };
    }),
  };
});

const ownProfile = async (client: Client, id: string) => ((await client.from("profiles").select("*").eq("id", id).maybeSingle()).data as ProfileRow | null) ?? null;

/** The challenges between me and my friends, with what each one brought. */
export async function loadChallenges(circle: Circle, today: string): Promise<Challenge[]> {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("friend_challenges").select("*").order("created_at");
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((row) => circle.friends.some((friend) => friend.id === (row.created_by === user.id ? row.other_id : row.created_by)));
  const active = rows.filter((row) => row.status === "active"), admin = active.length ? createAdminClient() : null;
  return Promise.all(rows.map(async (row): Promise<Challenge> => {
    const friendId = row.created_by === user.id ? row.other_id : row.created_by, kind: ChallengeKind = row.kind === "run" ? "run" : "workouts";
    const base = { id: row.id, friendId, kind, target: Number(row.target), startedOn: row.started_on, dueOn: row.due_on, byMe: row.created_by === user.id };
    // Before it is accepted nothing is counted: accepting is what shows the figures.
    if (!admin || row.status !== "active") return { ...base, status: "proposed", mine: 0, theirs: 0, weeks: [] };
    const paused = circle.friends.find((friend) => friend.id === friendId)!.off;
    const workouts = await fetchAllRows((from, to) => {
      const query = admin.from("workouts").select("id, user_id, workout_date, discipline").in("user_id", paused ? [user.id] : [user.id, friendId]).gte("workout_date", row.started_on).lte("workout_date", row.due_on);
      return (kind === "run" ? query.eq("discipline", "running") : query).order("workout_date").order("id").range(from, to);
    });
    const km = kind === "run" ? await kilometres(admin, workouts) : null;
    const of = (id: string) => workouts.filter((workout) => workout.user_id === id).map((workout) => ({ date: workout.workout_date, value: km ? km.get(workout.id) ?? 0 : 1 }));
    return { ...base, status: "active", ...challengeSums(of(user.id), of(friendId), row.started_on, row.due_on, today) };
  }));
}

export type FriendsPage = {
  me: { name: string; avatar: string | null; week: Week };
  friends: (Friend & { week: Week; cheered: boolean })[];
  challenges: Challenge[];
  /** Friends who encouraged me today, and when. */
  cheers: { from: string; at: string }[];
};

/** The first page: my week, my friends' weeks as they share them, our challenges and today. */
export async function loadFriendsPage(circle: Circle, fallbackName: string, today: string): Promise<FriendsPage | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient(), profile = await ownProfile(supabase, user.id);
  // My own week: every sport, and whatever I show to someone.
  const mine = [...new Set<Share>([...SPORTS, ...circle.friends.flatMap((friend) => friend.shares)])];
  const sharing = circle.friends.map((friend) => ({ id: friend.id, profile: circle.profiles.get(friend.id) ?? null, shares: circle.theirs.get(friend.id) ?? [] }));
  const [me, others, challenges, cheers] = await Promise.all([
    readPeople(supabase, [{ id: user.id, profile, shares: mine }], today),
    sharing.some((person) => person.shares.length) ? readPeople(createAdminClient(), sharing, today) : new Map<string, PersonRows>(),
    loadChallenges(circle, today),
    supabase.from("friend_cheers").select("from_id, to_id, created_at").eq("cheered_on", today),
  ]);
  const nothing: PersonRows = { workouts: [], km: new Map(), habits: [], logs: [], goals: [] };
  const known = new Set(circle.friends.map((friend) => friend.id)), sent = new Set((cheers.data ?? []).filter((row) => row.from_id === user.id).map((row) => row.to_id));
  const name = typeof profile?.display_name === "string" ? profile.display_name.trim() : "", week = weekOf(me.get(user.id)!, mine, today);
  return {
    me: { name: name || fallbackName, avatar: typeof profile?.avatar_url === "string" ? profile.avatar_url : null, week: { ...week, lines: week.lines.filter((line) => !(SPORTS as readonly string[]).includes(line.share) || ("n" in line && line.n > 0)) } },
    friends: sharing.map(({ id, shares }, index) => ({ ...circle.friends[index], week: weekOf(others.get(id) ?? nothing, shares, today), cheered: sent.has(id) })),
    challenges,
    cheers: (cheers.data ?? []).filter((row) => row.to_id === user.id && known.has(row.from_id)).map((row) => ({ from: row.from_id, at: row.created_at })),
  };
}

export type Shareable = { share: Share; name: string | null };
/** Everything that can be shown to a friend, and what each thing would look like to them. */
export async function loadShareables(today: string): Promise<{ items: Shareable[]; week: Week } | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const [profile, habits, goals] = await Promise.all([
    ownProfile(supabase, user.id),
    supabase.from("habits").select("id, name").eq("user_id", user.id).eq("archived", false).order("position").order("id"),
    supabase.from("goals").select("id, name").eq("user_id", user.id).in("kind", SHAREABLE_GOALS).order("created_at").order("id"),
  ]);
  const items: Shareable[] = [
    ...SPORTS.map((share) => ({ share, name: null })),
    ...(habits.data ?? []).map(({ id, name }): Shareable => ({ share: `habit:${id}`, name })),
    ...(goals.data ?? []).map(({ id, name }): Shareable => ({ share: `goal:${id}`, name })),
  ];
  const shares = items.map((item) => item.share);
  return { items, week: weekOf((await readPeople(supabase, [{ id: user.id, profile, shares }], today)).get(user.id)!, shares, today) };
}
