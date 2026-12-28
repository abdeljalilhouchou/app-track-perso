"use client";

import { clearOutbox } from "./outbox";
import { clearJournalDrafts } from "./journal-draft";

/** Kept in step with public/sw.js. */
export const PAGES_CACHE = "track-perso-pages";
/** The pages kept ready for offline use, refreshed in the background now and then. */
export const WARM_PAGES = ["/dashboard", "/habits", "/sport", "/sport/musculation", "/nutrition", "/humeur", "/sommeil", "/bilan", "/objectifs"];

function worker() {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator ? navigator.serviceWorker.controller : null;
}

/** Asks the service worker to refresh its copies of the main pages (it skips if done recently). */
export function warmPages() {
  // The profile photo on screen, which may come from the browser's memory without reaching the worker.
  const photos = [...new Set([...document.images].map((img) => img.currentSrc || img.src).filter((src) => src.includes("/storage/v1/object/public/avatars/")))];
  worker()?.postMessage({ type: "warm", urls: WARM_PAGES, photos });
}

/** When the page on screen came from the phone's copy: the time of that copy, else null. */
export function cachedAt(url: string): Promise<number | null> {
  const sw = worker();
  if (!sw) return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 1500);
    channel.port1.onmessage = (event) => { window.clearTimeout(timer); resolve(typeof event.data?.at === "number" ? event.data.at : null); };
    sw.postMessage({ type: "cache-info", url }, [channel.port2]);
  });
}

/** Sign-out: nothing of the person stays on the phone. */
export async function forgetOfflineData() {
  clearOutbox();
  clearJournalDrafts();
  worker()?.postMessage({ type: "clear" });
  try { await caches.delete(PAGES_CACHE); } catch { /* no Cache Storage */ }
}
