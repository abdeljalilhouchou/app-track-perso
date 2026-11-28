import type { NextConfig } from "next";

// The service worker may only reach the app and Supabase (to keep the profile photo offline).
const supabaseOrigin = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin; } catch { return ""; }
})();

const nextConfig: NextConfig = {
  // Tags every build with Vercel's deployment id. A tab still running an older build
  // then reloads on its next navigation instead of failing on code that no longer exists.
  // Unset locally, where it changes nothing.
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
  experimental: {
    // Pages seen in the last 30 s (prefetched ones: 2 min) open instantly when you come
    // back. Any save through a server action clears this client cache.
    staleTimes: { dynamic: 30, static: 120 },
  },
  async headers() {
    return [{
      source: "/sw.js",
      headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        // A new deploy must reach phones at once, never a cached worker.
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Security-Policy", value: `default-src 'self'; script-src 'self'; connect-src 'self' https://*.supabase.co ${supabaseOrigin}`.trim() },
      ],
    }];
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
