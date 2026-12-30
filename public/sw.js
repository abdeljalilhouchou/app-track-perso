// track.perso service worker.
// Offline use: every page opened (and the main ones, refreshed in the background) is kept
// on the phone with the files it needs. Pages still come from the network first; the copy
// is served only when the network is down or too slow. Copies are per device and are
// deleted at sign-out. Server actions (POST) and data calls are never cached.
const SHELL = "track-perso-v3";
const STATIC = "track-perso-static-v1";
const PAGES = "track-perso-pages";
const KEEP = [SHELL, STATIC, PAGES];
const OFFLINE_URL = "/offline.html";
const NETWORK_WAIT_MS = 6000;
const WARM_EVERY_MS = 30 * 60 * 1000;
const STATIC_MAX = 400;
// Never kept: sign-in screens, the server's own routes, the Budget pages (the person's amounts),
// and the friends' pages (what a friend stops sharing must not stay on the phone).
const NO_CACHE = /^\/(api|login|signup|register|auth|reset|forgot|update-password|verification|offline|budget|amis)/;
const STATIC_FILE = /^\/(_next\/static\/|icons\/|images\/)|\.(?:css|js|woff2?|png|svg|webp|jpg|jpeg|ico|bin)$/;

/** The page on screen, when it came from the copy: url → time of the copy. */
const servedFromCache = new Map();
let lastWarm = 0;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"].map((url) => new Request(url, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => !KEEP.includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function pageKey(url) {
  const u = new URL(url);
  u.searchParams.delete("_rsc");
  u.hash = "";
  return u.toString();
}

async function storePage(url, response) {
  if (!response.ok || response.redirected || response.type !== "basic") return;
  if (!(response.headers.get("content-type") || "").includes("text/html")) return;
  const body = await response.blob();
  const headers = new Headers(response.headers);
  headers.set("x-cached-at", String(Date.now()));
  const cache = await caches.open(PAGES);
  await cache.put(pageKey(url), new Response(body, { status: 200, headers }));
  return body;
}

async function cachedPage(url) {
  const cache = await caches.open(PAGES);
  return (await cache.match(pageKey(url))) || (await cache.match(pageKey(url), { ignoreSearch: true }));
}

async function storeStatic(request, response) {
  if (!response.ok || response.type !== "basic") return;
  const cache = await caches.open(STATIC);
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - STATIC_MAX))) await cache.delete(key);
}

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // The profile photo lives in Supabase Storage (another origin): network first, the copy
  // offline. Kept with the pages, so it is deleted at sign-out too.
  if (url.origin !== self.location.origin) {
    if (url.pathname.startsWith("/storage/v1/object/public/avatars/")) {
      event.respondWith((async () => {
        try {
          const response = await fetch(request);
          if (response.ok || response.type === "opaque") {
            const copy = response.clone();
            event.waitUntil(caches.open(PAGES).then((cache) => cache.put(request, copy)).catch(() => {}));
          }
          return response;
        } catch {
          const cache = await caches.open(PAGES);
          return (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true })) || Response.error();
        }
      })());
    }
    return;
  }

  if (request.mode === "navigate") {
    const keep = !NO_CACHE.test(url.pathname);
    event.respondWith((async () => {
      const network = fetch(request).then((response) => {
        if (keep) {
          servedFromCache.delete(pageKey(request.url));
          event.waitUntil(storePage(request.url, response.clone()).catch(() => {}));
        }
        return response;
      });
      try {
        return await Promise.race([network, timeout(NETWORK_WAIT_MS)]);
      } catch {
        const cached = keep ? await cachedPage(request.url) : null;
        if (cached) {
          servedFromCache.set(pageKey(request.url), Number(cached.headers.get("x-cached-at")) || null);
          event.waitUntil(network.catch(() => {}));
          return cached;
        }
        try { return await network; } catch { return (await caches.match(OFFLINE_URL)) ?? Response.error(); }
      }
    })());
    return;
  }

  // Built files never change under the same name: the phone's copy first.
  if (STATIC_FILE.test(url.pathname) && url.pathname !== "/sw.js" && !url.searchParams.has("_rsc")) {
    event.respondWith((async () => {
      // Built files carry ?dpl=<deploy> in the address; their names already change with content.
      const cached = (await caches.match(request)) || (url.pathname.startsWith("/_next/static/") ? await caches.match(request, { ignoreSearch: true }) : undefined);
      if (cached) return cached;
      const response = await fetch(request);
      event.waitUntil(storeStatic(request, response.clone()).catch(() => {}));
      return response;
    })());
  }
});

/** Keeps a copy of the profile photo (another origin, so an opaque response is fine). */
async function keepPhotos(photos) {
  const cache = await caches.open(PAGES);
  for (const photo of photos) {
    try {
      const url = new URL(photo);
      if (!url.pathname.startsWith("/storage/v1/object/public/avatars/")) continue;
      const response = await fetch(url.toString(), { mode: "no-cors" });
      if (response.ok || response.type === "opaque") await cache.put(url.toString(), response);
    } catch { /* next time */ }
  }
}

/** Refreshes the copies of the main pages and the files they load, one at a time. */
async function warm(urls) {
  if (Date.now() - lastWarm < WARM_EVERY_MS) return;
  lastWarm = Date.now();
  const files = new Set();
  for (const path of urls) {
    if (typeof path !== "string" || !path.startsWith("/") || NO_CACHE.test(path)) continue;
    try {
      const url = new URL(path, self.location.origin).toString();
      const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "text/html" } });
      const body = await storePage(url, response);
      if (!body) continue;
      for (const match of (await body.text()).matchAll(/\/_next\/static\/[^"'\s)]+?\.(?:js|css|svg)/g)) files.add(match[0]);
    } catch { /* offline or signed out: try again next time */ }
  }
  const cache = await caches.open(STATIC);
  for (const file of [...files].slice(0, 120)) {
    if (await cache.match(file)) continue;
    try { await storeStatic(new Request(file), await fetch(file)); } catch { /* next time */ }
  }
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "warm" && Array.isArray(data.urls)) {
    event.waitUntil(Promise.all([
      warm(data.urls.slice(0, 12)),
      Array.isArray(data.photos) ? keepPhotos(data.photos.slice(0, 4)) : Promise.resolve(),
    ]));
  }
  else if (data.type === "cache-info" && event.ports[0]) event.ports[0].postMessage({ at: servedFromCache.get(pageKey(new URL(String(data.url), self.location.origin).toString())) ?? null });
  else if (data.type === "clear") {
    servedFromCache.clear();
    lastWarm = 0;
    event.waitUntil(caches.delete(PAGES));
  }
});

// Push notifications: show what the server sent, and open the page it points to on tap.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/dashboard";
  event.waitUntil(self.registration.showNotification(data.title || "track.perso", {
    body: data.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: data.tag || undefined,
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/dashboard", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => client.url.startsWith(self.location.origin));
    if (open) {
      await open.focus();
      if ("navigate" in open) return open.navigate(url).catch(() => self.clients.openWindow(url));
      return undefined;
    }
    return self.clients.openWindow(url);
  })());
});
