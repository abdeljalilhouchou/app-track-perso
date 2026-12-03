"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { TOURS, type ModuleKey } from "@/lib/onboarding";

type Box = { top: number; left: number; width: number; height: number };
const PAD = 8;

const visibleMatch = (selector: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  }) ?? null;

/**
 * A module's tour: the page dims, a ring lights one element at a time and a card explains it,
 * with back, next and skip. A step whose element isn't on the page shows in the middle.
 */
export function GuidedTour({ module, onDone }: { module: ModuleKey; onDone: () => void }) {
  const { t } = useLanguage();
  const steps = TOURS[module].steps;
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [cardHeight, setCardHeight] = useState(230);
  const [viewport, setViewport] = useState({ width: 390, height: 844 });
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;
  const text = (part: "title" | "body") => t(`guide.tours.${module}.${step.key}.${part}`);

  // Find the step's element, bring it into view, then follow it while the page moves.
  useEffect(() => {
    const target = step.target ? visibleMatch(step.target) : null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (target) {
      const r = target.getBoundingClientRect();
      target.scrollIntoView({ block: r.height > window.innerHeight * 0.55 ? "start" : "center", behavior: reduce ? "auto" : "smooth" });
    }
    let frame = 0, previous = "";
    const follow = () => {
      const next = target && target.isConnected ? target.getBoundingClientRect() : null;
      const box = next ? { top: next.top - PAD, left: next.left - PAD, width: next.width + PAD * 2, height: next.height + PAD * 2 } : null;
      const key = box ? `${Math.round(box.top)},${Math.round(box.left)},${Math.round(box.width)},${Math.round(box.height)},${window.innerWidth},${window.innerHeight}` : `none,${window.innerWidth},${window.innerHeight}`;
      if (key !== previous) { previous = key; setBox(box); setViewport({ width: window.innerWidth, height: window.innerHeight }); }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const observer = new ResizeObserver(() => setCardHeight(card.offsetHeight));
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [index]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onDone(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onDone]);

  // The card goes below the element, else above it, else at the bottom of the screen.
  const margin = 14, width = Math.min(380, viewport.width - 32);
  const clamped = box && {
    top: Math.max(4, box.top), left: Math.max(4, box.left),
    width: Math.min(box.width, viewport.width - 8 - Math.max(4, box.left)),
    height: Math.min(box.top + box.height, viewport.height - 4) - Math.max(4, box.top),
  };
  let cardTop: number | null = null, arrow: "up" | "down" | null = null;
  if (clamped && clamped.height > 0) {
    if (clamped.top + clamped.height + margin + cardHeight < viewport.height - 8) { cardTop = clamped.top + clamped.height + margin; arrow = "up"; }
    else if (clamped.top - margin - cardHeight > 8) { cardTop = clamped.top - margin - cardHeight; arrow = "down"; }
  }
  const centerX = clamped ? clamped.left + clamped.width / 2 : viewport.width / 2;
  const cardLeft = Math.min(Math.max(16, centerX - width / 2), viewport.width - width - 16);
  const arrowLeft = Math.min(Math.max(20, centerX - cardLeft - 8), width - 36);
  const cardStyle: React.CSSProperties = cardTop !== null
    ? { top: cardTop, left: cardLeft, width }
    : clamped && clamped.height > 0
      ? { bottom: "calc(env(safe-area-inset-bottom) + 108px)", left: cardLeft, width }
      : { top: "50%", left: cardLeft, width, transform: "translateY(-50%)" };

  return (
    <div className="fixed inset-0 z-[70]" data-guided-tour={module} data-tour-step={step.key}>
      {/* Clicks outside the card do nothing: the page waits under the tour. */}
      <div className="absolute inset-0" aria-hidden />
      {clamped && clamped.height > 0 ? (
        <div aria-hidden className="pointer-events-none absolute rounded-[18px] motion-safe:transition-all motion-safe:duration-300"
          style={{ ...clamped, boxShadow: "0 0 0 2px #a5b4fc, 0 0 26px 4px rgba(129,140,248,.55), 0 0 0 200vmax rgba(4,4,10,.74)" }} data-tour-spot />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-[rgba(4,4,10,.74)]" />
      )}
      <div ref={cardRef} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body"
        className="absolute rounded-[22px] bg-white p-5 text-[#12121f] shadow-[0_24px_60px_-12px_rgba(0,0,0,.6)] motion-safe:transition-[top,left] motion-safe:duration-300" style={cardStyle} data-tour-card>
        {arrow && <span aria-hidden className="absolute h-4 w-4 rotate-45 bg-white" style={{ left: arrowLeft, ...(arrow === "up" ? { top: -8 } : { bottom: -8 }) }} />}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold tracking-wide text-[#4f46e5] uppercase">{t("guide.tour.step", { current: index + 1, total: steps.length })}</span>
          <button type="button" onClick={onDone} className="-me-2 min-h-11 rounded-xl px-2 text-[13px] font-medium text-[#55556a] hover:bg-[#f1f1f6]" data-tour-skip>{t("guide.tour.skip")}</button>
        </div>
        <h2 id="tour-title" className="mt-0.5 text-xl font-extrabold">{text("title")}</h2>
        <p id="tour-body" className="mt-1.5 text-[14.5px] leading-relaxed text-[#3f3f52]">{text("body")}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="flex gap-1.5" aria-hidden>
            {steps.map((s, i) => <span key={s.key} className={`h-2 rounded-full transition-all ${i === index ? "w-5 bg-[#4f46e5]" : "w-2 bg-[#c7c7d6]"}`} />)}
          </span>
          <span className="flex gap-2">
            {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} className="min-h-11 rounded-[14px] border border-[#d4d4e0] px-4 text-sm font-semibold hover:bg-[#f6f6fa]" data-tour-back>{t("guide.tour.back")}</button>}
            <button ref={nextRef} type="button" onClick={() => (last ? onDone() : setIndex(index + 1))} className="min-h-11 rounded-[14px] bg-[#4f46e5] px-5 text-sm font-bold text-white hover:bg-[#4338ca] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f46e5]" data-tour-next>
              {last ? t("guide.tour.done") : t("guide.tour.next")}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
