"use server";

import { after } from "next/server";
import { format } from "date-fns";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { tellFriend } from "@/lib/friends-push";
import { SHAREABLE_GOALS } from "@/lib/friends-data";
import { addDays } from "@/lib/habits-v2";
import { idsOf, isId, isShare, isSport, isToken, MAX_INVITES, MAX_SHARES, readChallenge, readShares } from "@/lib/friends";

const todayKey = () => format(new Date(), "yyyy-MM-dd");

function friendsFail(error: { message: string; code?: string }): ActionResult {
  if (["42P01", "PGRST202", "PGRST205"].includes(error.code ?? "") || error.message.toLowerCase().includes("schema cache")) return fail("schema");
  // Refused by a policy: the friendship ended meanwhile.
  if (error.code === "42501") return fail("gone");
  return fail("generic");
}

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

function refresh() {
  for (const path of ["/amis", "/amis/inviter"]) revalidatePath(path);
  for (const path of ["/amis/[id]/partage", "/amis/defi/[id]"]) revalidatePath(path, "page");
}

/** A new link, good for one person and seven days. The database writes its token and its end. */
export async function createFriendInvite(): Promise<ActionResult & { id?: string }> {
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data: open, error: readError } = await supabase.from("friend_invites").select("id").eq("user_id", user.id).is("used_at", null).gt("expires_at", new Date().toISOString());
  if (readError) return friendsFail(readError);
  if ((open ?? []).length >= MAX_INVITES) return fail("invites");
  const { data, error } = await supabase.from("friend_invites").insert({ user_id: user.id }).select("id").single();
  if (error) return friendsFail(error);
  refresh();
  return { error: null, id: data.id };
}

/** Cancels a link: whoever opens it later is told that it does not work. */
export async function cancelFriendInvite(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("friend_invites").delete().eq("id", id).eq("user_id", user.id);
  if (error) return friendsFail(error);
  refresh();
  return ok;
}

export async function acceptFriendInvite(token: string): Promise<ActionResult & { friend?: string }> {
  if (!isToken(token)) return fail("unknown");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data, error } = await supabase.rpc("accept_friend_invite", { p_token: token });
  if (error) return friendsFail(error);
  const { status, friend } = (data ?? {}) as { status?: string; friend?: string };
  if ((status !== "ok" && status !== "already") || !isId(friend)) return fail(status ?? "generic");
  if (status === "ok") after(() => tellFriend(friend, user.id, "accepted", "/amis"));
  refresh();
  return { error: null, friend };
}

export async function removeFriend(friend: string): Promise<ActionResult> {
  if (!isId(friend)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.rpc("remove_friend", { p_friend: friend });
  if (error) return friendsFail(error);
  refresh();
  return ok;
}

/** What this friend sees from now on. Only habits and goals of mine that exist are kept. */
export async function saveFriendShares(friend: string, wanted: string[]): Promise<ActionResult> {
  if (!isId(friend) || !Array.isArray(wanted) || !wanted.every(isShare)) return fail("generic");
  if (new Set(wanted).size > MAX_SHARES) return fail("shares");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const shares = readShares(wanted), habitIds = idsOf(shares, "habit"), goalIds = idsOf(shares, "goal");
  const [habits, goals] = await Promise.all([
    habitIds.length ? supabase.from("habits").select("id").eq("user_id", user.id).in("id", habitIds) : { data: [], error: null },
    goalIds.length ? supabase.from("goals").select("id").eq("user_id", user.id).in("id", goalIds).in("kind", SHAREABLE_GOALS) : { data: [], error: null },
  ]);
  if (habits.error || goals.error) return fail("generic");
  const own = new Set([...(habits.data ?? []).map((row) => `habit:${row.id}`), ...(goals.data ?? []).map((row) => `goal:${row.id}`)]);
  const { data, error } = await supabase.from("friends").update({ shares: shares.filter((share) => isSport(share) || own.has(share)) })
    .eq("user_id", user.id).eq("friend_id", friend).select("friend_id");
  if (error) return friendsFail(error);
  if (!data?.length) return fail("gone");
  refresh();
  return ok;
}

/** One encouragement a day for each friend. */
export async function cheerFriend(friend: string): Promise<ActionResult> {
  if (!isId(friend)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("friend_cheers").insert({ from_id: user.id, to_id: friend, cheered_on: todayKey() });
  // Already sent today, from another device: nothing more to do, and no second notification.
  if (error && error.code !== "23505") return friendsFail(error);
  if (!error) after(() => tellFriend(friend, user.id, "cheer", "/amis"));
  refresh();
  return ok;
}

export async function proposeChallenge(input: { friend: string; kind: string; target: number; days: number }): Promise<ActionResult & { id?: string }> {
  const asked = readChallenge(input);
  if (!isId(input?.friend) || !asked) return fail("target");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const today = todayKey(), friend = input.friend;
  const { data, error } = await supabase.from("friend_challenges").insert({ created_by: user.id, other_id: friend, kind: asked.kind, target: asked.target, started_on: today, due_on: addDays(today, asked.days) }).select("id").single();
  if (error?.code === "23505") return fail("challenge");
  if (error) return friendsFail(error);
  after(() => tellFriend(friend, user.id, "challenge", `/amis/defi/${data.id}`));
  refresh();
  return { error: null, id: data.id };
}

export async function acceptChallenge(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { data, error } = await supabase.from("friend_challenges").update({ status: "active" }).eq("id", id).eq("other_id", user.id).eq("status", "proposed").select("created_by");
  if (error) return friendsFail(error);
  const by = data?.[0]?.created_by;
  if (!by) return fail("gone");
  after(() => tellFriend(by, user.id, "challengeOn", `/amis/defi/${id}`));
  refresh();
  return ok;
}

/** Declines, withdraws or stops a challenge: it goes for both. Workouts are untouched. */
export async function leaveChallenge(id: string): Promise<ActionResult> {
  if (!isId(id)) return fail("generic");
  const { supabase, user } = await signedIn();
  if (!user) return fail("auth");
  const { error } = await supabase.from("friend_challenges").delete().eq("id", id);
  if (error) return friendsFail(error);
  refresh();
  return ok;
}
