"use client";

import { useSyncExternalStore } from "react";
import type { PostHog } from "posthog-js";
import { ANALYTICS_ID_PREFIX, cleanPath, toHex } from "@/lib/analytics-id";

import { ANALYTICS_HOST as HOST, ANALYTICS_KEY } from "@/lib/analytics-config";

export { ANALYTICS_KEY };
const CONSENT_KEY = "track-perso:analytics";

export type Consent = "yes" | "no" | null;

const listeners = new Set<() => void>();

export function getConsent(): Consent {
  if (typeof window === "undefined") return null;
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === "yes" || value === "no" ? value : null;
  } catch { return "no"; }
}

export function setConsent(value: "yes" | "no") {
  try { localStorage.setItem(CONSENT_KEY, value); } catch { /* private mode: nothing is sent */ }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** "undecided" on the server and until the phone's choice is read. */
export function useConsent() {
  return useSyncExternalStore(subscribe, () => getConsent() ?? "unset", () => "pending") as "yes" | "no" | "unset" | "pending";
}

async function anonymousId(userId: string) {
  const bytes = new TextEncoder().encode(ANALYTICS_ID_PREFIX + userId);
  return toHex(await crypto.subtle.digest("SHA-256", bytes));
}

let client: PostHog | null = null;
let starting: Promise<void> | null = null;

/** Starts sending, only with a key and a "yes". Safe to call again. */
export function startAnalytics(userId: string) {
  if (!ANALYTICS_KEY || getConsent() !== "yes" || client || starting) return starting ?? Promise.resolve();
  starting = (async () => {
    const { default: posthog } = await import("posthog-js");
    posthog.init(ANALYTICS_KEY, {
      api_host: HOST,
      persistence: "localStorage",
      person_profiles: "identified_only",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      disable_surveys: true,
      // Plain JSON on the wire: what leaves the phone stays readable (and testable).
      disable_compression: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      // Addresses lose their ids and dates; nothing else from the page is attached.
      before_send: (event) => {
        if (!event) return event;
        for (const key of ["$current_url", "$referrer", "$initial_current_url", "$initial_referrer"]) {
          const value = event.properties?.[key];
          if (typeof value === "string") {
            try { const url = new URL(value); event.properties[key] = url.origin + cleanPath(url.pathname); } catch { delete event.properties[key]; }
          }
        }
        if (typeof event.properties?.$pathname === "string") event.properties.$pathname = cleanPath(event.properties.$pathname);
        return event;
      },
    });
    posthog.identify(await anonymousId(userId));
    client = posthog;
  })().catch(() => {}).finally(() => { starting = null; });
  return starting;
}

/** Stops at once and forgets the identifier on this phone. */
export function stopAnalytics() {
  client?.opt_out_capturing();
  client?.reset();
  client = null;
}

/** An action, never its content: track("meal_logged"), never the meal. */
export function track(event: string, properties?: Record<string, string | number | boolean>) {
  if (client && getConsent() === "yes") client.capture(event, properties);
}

/** Budget and Journal pages are private: not even their visits are counted. */
export const isPrivatePath = (path: string) => ["/budget", "/journal"].some((root) => path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}?`));

export function trackPage(path: string) {
  if (isPrivatePath(path)) return;
  if (client && getConsent() === "yes") client.capture("$pageview", { $current_url: location.origin + cleanPath(path) });
}

export function trackError(message: string, source: string) {
  if (client && getConsent() === "yes") client.capture("app_error", { message: message.slice(0, 200), source: cleanPath(source).slice(0, 200) });
}
