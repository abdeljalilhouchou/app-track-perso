import { InviteView, type OpenInvite } from "@/components/friends/invite-view";
import { invitePath } from "@/lib/friends";
import { circleForPage } from "@/lib/friends-page";
import { qrPath } from "@/lib/qr";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/read-context";

export default async function InviterPage() {
  const page = await circleForPage(), user = await getCurrentUser();
  if (!page || !user) return null;
  const [supabase, site] = await Promise.all([createClient(), getSiteUrl()]);
  const { data, error } = await supabase.from("friend_invites").select("id, token, expires_at").eq("user_id", user.id).is("used_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const invites = (data ?? []).map((row): OpenInvite => { const url = site + invitePath(row.token); return { id: row.id, url, expiresAt: row.expires_at, qr: qrPath(url) }; });
  return <InviteView invites={invites} />;
}
