"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { useOnline, useOutbox } from "@/lib/offline/outbox";
import { cachedAt, warmPages } from "@/lib/offline/pages";
import { flushOutbox } from "@/lib/offline/sync";

/**
 * The offline bar at the top of every page: shown without network (with the time of the data
 * on screen and what waits), while sending, and while something is still waiting. Sends the
 * waiting actions as soon as the network is back, and keeps the main pages ready offline.
 */
export function OfflineStatus() {
  const { t, language } = useLanguage();
  const o = (key: string, vars?: Record<string, string | number>) => t(`offline.${key}`, vars);
  const toast = useToast();
  const router = useRouter();
  const online = useOnline();
  const outbox = useOutbox();
  const [syncing, setSyncing] = useState(false);
  const [dataTime, setDataTime] = useState<number | null>(null);
  const loadedAt = useRef<number | null>(null);

  const flush = useCallback(async () => {
    setSyncing(true);
    const result = await flushOutbox();
    setSyncing(false);
    if (result.sent) { toast.success(t("offline.sent", { count: result.sent })); router.refresh(); }
    if (result.rejected) toast.error(t("offline.rejected", { count: result.rejected }));
  }, [router, t, toast]);

  // Back online (or opened with something waiting): send it.
  const waiting = outbox.length;
  useEffect(() => {
    if (!online || !waiting) return;
    const timer = window.setTimeout(() => void flush(), 800);
    return () => window.clearTimeout(timer);
  }, [online, waiting, flush]);

  // Online: refresh the offline copies of the main pages, a few seconds after opening.
  useEffect(() => {
    if (loadedAt.current === null) loadedAt.current = Date.now();
    if (!online) return;
    const timer = window.setTimeout(warmPages, 4000);
    return () => window.clearTimeout(timer);
  }, [online]);

  // Offline: how old is what is on screen?
  useEffect(() => {
    if (online) return;
    let alive = true;
    const timer = window.setTimeout(async () => {
      const at = await cachedAt(location.pathname + location.search);
      if (alive) setDataTime(at ?? loadedAt.current);
    }, 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [online]);

  const retry = () => {
    if (waiting) void flush();
    else location.reload();
  };

  if (online && !syncing && !waiting) return null;
  const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
  const time = dataTime ? new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(dataTime) : null;
  const mode = syncing ? "sending" : online ? "waiting" : "offline";
  const sub = mode === "sending"
    ? o("changes", { count: waiting })
    : [waiting ? o("pending", { count: waiting }) : null, !online && time ? o("dataOf", { time }) : null].filter(Boolean).join(" · ");

  return (
    <div role="status" aria-live="polite" data-offline-bar={mode}
      className={`offline-bar sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 -mt-6 mb-4 flex items-center gap-2.5 px-4 py-2.5 sm:-mx-6 sm:-mt-8 md:top-0 md:-mx-10 md:px-10 ${mode === "sending" ? "offline-bar-sending" : "offline-bar-offline"}`}>
      {mode === "sending"
        ? <span aria-hidden className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />
        : <svg aria-hidden className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.7M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-1.7-1.4M12 20h.01" /></svg>}
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-extrabold leading-tight">{mode === "sending" ? o("sending") : online ? o("pending", { count: waiting }) : o("offline")}</span>
        {sub && mode !== "waiting" && <span className="block truncate text-xs opacity-85">{sub}</span>}
      </span>
      {mode !== "sending" && <button type="button" onClick={retry} className="min-h-9 shrink-0 rounded-[10px] border border-current/25 bg-white/10 px-3 text-[13px] font-bold" data-offline-retry>{o("retry")}</button>}
    </div>
  );
}
