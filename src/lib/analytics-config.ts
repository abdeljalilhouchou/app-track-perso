/**
 * The PostHog project (EU) for usage statistics. The token is public by design ("safe to use
 * in public apps", write-only). NEXT_PUBLIC_POSTHOG_KEY overrides it; set it empty to turn
 * statistics off entirely (the browser checks do).
 */
export const ANALYTICS_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "phc_oKBbDQxAaqmrMEqzce8XXSzGFjaZsFuy2HokcRTfa5ZA";
export const ANALYTICS_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";
