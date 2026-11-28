"use server";

import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { ANALYTICS_ID_PREFIX } from "@/lib/analytics-id";

const HOST = process.env.POSTHOG_API_HOST || "https://eu.posthog.com";

/** True when the server can erase someone's statistics (a personal PostHog key is set). */
export async function analyticsErasable() {
  return Boolean(process.env.POSTHOG_PERSONAL_API_KEY?.trim() && process.env.POSTHOG_PROJECT_ID?.trim());
}

/** Deletes the person and all their events from PostHog. */
export async function eraseMyAnalytics(): Promise<ActionResult> {
  const key = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  const project = process.env.POSTHOG_PROJECT_ID?.trim();
  if (!key || !project || !/^\d+$/.test(project)) return fail("notConfigured");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");

  const distinctId = createHash("sha256").update(ANALYTICS_ID_PREFIX + user.id).digest("hex").slice(0, 32);
  const headers = { Authorization: `Bearer ${key}` };
  try {
    const found = await fetch(`${HOST}/api/projects/${project}/persons/?distinct_id=${distinctId}`, { headers, cache: "no-store" });
    if (!found.ok) return fail("generic");
    const people = ((await found.json()) as { results?: { id?: string }[] }).results ?? [];
    for (const person of people) {
      if (!person.id || !/^[0-9a-f-]{36}$/i.test(person.id)) continue;
      const removed = await fetch(`${HOST}/api/projects/${project}/persons/${person.id}/?delete_events=true`, { method: "DELETE", headers });
      if (!removed.ok && removed.status !== 404) return fail("generic");
    }
    return ok;
  } catch {
    return fail("generic");
  }
}
