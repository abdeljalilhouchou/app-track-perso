import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { inQuietHours, localNow, parseSettings } from "@/lib/notifications";
import { translate } from "@/lib/i18n/translate";
import { isLanguage } from "@/lib/language";
import { parseModulesOff } from "@/lib/modules";
import { pushReady, sendPush } from "@/lib/push";

/**
 * Tells a friend about something on their phone, in their language. Silent when they turned
 * notifications or the module off, or during their quiet hours: the Friends page shows it anyway.
 * Call it only once the database has accepted what it speaks of.
 */
export async function tellFriend(to: string, from: string, key: "cheer" | "accepted" | "challenge" | "challengeOn", url: string): Promise<void> {
  try {
    if (!pushReady()) return;
    const admin = createAdminClient();
    const [{ data: row }, { data: profiles }, { data: targets }] = await Promise.all([
      admin.from("notification_settings").select("*").eq("user_id", to).maybeSingle(),
      admin.from("profiles").select("*").in("id", [to, from]),
      admin.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", to),
    ]);
    const profile = profiles?.find((item) => item.id === to), sender = profiles?.find((item) => item.id === from);
    if (!row || !targets?.length || parseModulesOff(profile?.modules_off).includes("amis")) return;
    const settings = parseSettings(row), { time } = localNow(settings.timezone, new Date());
    if (!settings.enabled || (settings.quietOn && inQuietHours(time, settings.quietFrom, settings.quietTo))) return;
    const language = isLanguage(profile?.language) ? profile.language : "fr";
    const name = sender?.display_name?.trim() || translate(language, "friends.someone");
    const payload = { title: translate(language, `friends.push.${key}.title`, { name }), body: translate(language, `friends.push.${key}.body`, { name }), url, tag: `friend-${key}-${from.slice(0, 8)}` };
    for (const target of targets) if ((await sendPush(target, payload)) === "gone") await admin.from("push_subscriptions").delete().eq("endpoint", target.endpoint);
  } catch { /* A notification that fails must not undo what was done. */ }
}
