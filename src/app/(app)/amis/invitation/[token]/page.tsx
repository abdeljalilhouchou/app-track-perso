import type { Metadata } from "next";
import { InvitationProblem, InvitationView } from "@/components/friends/invitation-view";
import { isToken } from "@/lib/friends";
import { circleForPage } from "@/lib/friends-page";
import { createClient } from "@/lib/supabase/server";
import { getProfilePreferences } from "@/lib/supabase/read-context";

// The address is the invitation itself: never given to another site as a referrer.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false } };

type Info = { status?: string; name?: string | null; avatar?: string | null; friend?: string };

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const page = await circleForPage(), { token } = await params;
  if (!page) return null;
  if (!isToken(token)) return <InvitationProblem status="unknown" />;
  const supabase = await createClient();
  const [{ data, error }, { data: profile }] = await Promise.all([supabase.rpc("friend_invite_info", { p_token: token }), getProfilePreferences()]);
  if (error) throw new Error(error.message);
  const info = (data ?? {}) as Info, me = { name: profile?.display_name?.trim() || page.fallbackName, avatar: profile?.avatar_url ?? null };
  if (info.status === "open" || info.status === "already") {
    const friend = page.circle.friends.find((item) => item.id === info.friend);
    return <InvitationView token={token} me={me} invitation={{ status: info.status, name: friend?.name ?? info.name?.trim() ?? null, avatar: friend?.avatar ?? info.avatar ?? null, friend: info.friend ?? null }} />;
  }
  return <InvitationProblem status={info.status === "used" || info.status === "expired" || info.status === "self" ? info.status : "unknown"} />;
}
