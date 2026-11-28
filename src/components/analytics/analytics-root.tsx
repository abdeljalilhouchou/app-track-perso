"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { ANALYTICS_KEY, setConsent, startAnalytics, trackError, trackPage, useConsent } from "@/lib/analytics";

/**
 * Usage statistics, with consent. Asks once per phone (after a short delay), starts only on
 * "yes", counts page views and app errors, and never anything typed or logged.
 */
export function AnalyticsRoot({ userId }: { userId: string }) {
  const consent = useConsent();
  const pathname = usePathname();
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    if (!ANALYTICS_KEY || consent !== "unset") return;
    const timer = window.setTimeout(() => setAsk(true), 1500);
    return () => window.clearTimeout(timer);
  }, [consent]);

  useEffect(() => {
    if (consent === "yes") void startAnalytics(userId).then(() => trackPage(location.pathname));
  }, [consent, userId]);

  useEffect(() => {
    if (consent === "yes") trackPage(pathname);
  }, [consent, pathname]);

  useEffect(() => {
    if (consent !== "yes") return;
    const onError = (event: ErrorEvent) => trackError(event.message || "error", location.pathname);
    const onRejection = (event: PromiseRejectionEvent) => trackError(event.reason instanceof Error ? event.reason.message : "unhandled rejection", location.pathname);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  }, [consent]);

  if (!ask || consent !== "unset") return null;
  return <ConsentSheet onDone={() => setAsk(false)} />;
}

function ConsentSheet({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const a = (key: string) => t(`privacy.ask.${key}`);
  const toast = useToast();
  const choose = (value: "yes" | "no") => {
    setConsent(value);
    if (value === "yes") toast.success(a("thanks"));
    onDone();
  };
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-[70] bg-black/50" />
      <section role="dialog" aria-modal="true" aria-labelledby="consent-title" className="consent-sheet" data-consent-sheet>
        <span aria-hidden className="mx-auto block h-1 w-10 rounded bg-white/20" />
        <span aria-hidden className="grid h-[52px] w-[52px] place-items-center rounded-[17px] bg-[rgba(129,140,248,.18)] text-[#c7d2fe]">
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
        </span>
        <h2 id="consent-title" className="text-[22px] font-black leading-tight">{a("title")}</h2>
        <p className="text-[14.5px] leading-relaxed text-white/80">{a("body")}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-[rgba(52,211,153,.25)] bg-[rgba(52,211,153,.08)] p-3">
            <p className="mb-1.5 text-[12.5px] font-extrabold text-[#6ee7b7]">{a("noted")}</p>
            <p className="text-[12.5px] leading-relaxed text-white/85">{a("notedList")}</p>
          </div>
          <div className="rounded-2xl border border-[rgba(251,146,60,.25)] bg-[rgba(251,146,60,.08)] p-3">
            <p className="mb-1.5 text-[12.5px] font-extrabold text-[#fdba74]">{a("never")}</p>
            <p className="text-[12.5px] leading-relaxed text-white/85">{a("neverList")}</p>
          </div>
        </div>
        <p className="text-[12.5px] leading-relaxed text-white/65">{a("where")}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => choose("no")} className="min-h-[52px] rounded-2xl border border-white/15 text-[15px] font-bold" data-consent-no>{a("no")}</button>
          <button type="button" onClick={() => choose("yes")} className="min-h-[52px] rounded-2xl bg-[#818cf8] text-[15px] font-extrabold text-[#12122a]" data-consent-yes>{a("yes")}</button>
        </div>
      </section>
    </>
  );
}
