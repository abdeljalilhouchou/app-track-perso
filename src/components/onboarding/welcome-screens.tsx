"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { useModulesOff } from "@/components/modules/modules-provider";
import { FOCUS, type FocusKey } from "@/lib/onboarding";

// Points of the two particle pictures, fixed so the server and the phone draw the same thing.
const RING = Array.from({ length: 34 }, (_, i) => {
  const a = (i / 34) * Math.PI * 2, r = i % 2 ? 78 : 96;
  return { x: 115 + Math.cos(a) * r, y: 115 + Math.sin(a) * r, s: i % 3 ? 1.6 : 2.4, d: (i % 7) * 0.35, violet: i % 2 === 1 };
});

function Particles({ slide }: { slide: number }) {
  if (slide === 1) {
    return (
      <svg viewBox="0 0 300 200" className="h-auto w-[min(300px,80vw)]" aria-hidden>
        <g fill="none" strokeWidth="3.5" strokeDasharray="1.5 7" strokeLinecap="round" className="guide-twinkle">
          <rect x="40" y="50" width="34" height="100" rx="10" stroke="#a7f3eb" />
          <rect x="80" y="66" width="22" height="68" rx="8" stroke="#c4b5fd" />
          <rect x="226" y="50" width="34" height="100" rx="10" stroke="#a7f3eb" />
          <rect x="198" y="66" width="22" height="68" rx="8" stroke="#c4b5fd" />
          <line x1="104" y1="100" x2="196" y2="100" stroke="#ffffff" strokeWidth="4.5" strokeDasharray="1.5 8" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 230 230" className="h-auto w-[min(230px,62vw)]" aria-hidden>
      {RING.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.s} fill={p.violet ? "#c4b5fd" : "#a7f3eb"} className="guide-twinkle" style={{ animationDelay: `${p.d}s` }} />)}
      <text x="115" y="124" textAnchor="middle" direction="ltr" fontWeight="700" fontSize="30" fill="#ffffff">track<tspan fill="#a5b4fc">.perso</tspan></text>
    </svg>
  );
}

/**
 * The three welcome screens shown the first time the app opens (and from the Guide page):
 * what the app is, what it can do, and which modules to put first on the home page.
 */
export function WelcomeScreens({ initialFocus, onDone }: { initialFocus: FocusKey[]; onDone: (focus: FocusKey[] | null) => void }) {
  const { t } = useLanguage();
  const off = useModulesOff();
  const [slide, setSlide] = useState(0);
  const [focus, setFocus] = useState<FocusKey[]>(initialFocus);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const w = (key: string) => t(`guide.welcome.${key}`);
  const s = `s${slide + 1}`;

  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, [slide]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onDone(null); };
    window.addEventListener("keydown", key);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.documentElement.style.overflow = overflow; };
  }, [onDone]);

  const toggle = (key: FocusKey) => setFocus((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));
  const dots = (
    <span className="flex gap-1.5" aria-hidden>
      {[0, 1, 2].map((i) => <span key={i} className={`h-2 rounded-full transition-all ${i === slide ? "w-6 bg-[#5eead4]" : "w-2 bg-white/25"}`} />)}
    </span>
  );

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="welcome-title" aria-label={w("label")} className="guide-welcome fixed inset-0 z-[80] overflow-y-auto text-[#ededf2]" data-guide-welcome={slide + 1}>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="flex min-h-12 items-center justify-between">
          {slide > 0 ? <button type="button" onClick={() => setSlide(slide - 1)} className="-ms-2 min-h-11 rounded-xl px-2 text-sm text-white/70 hover:text-white">{w("back")}</button> : <span />}
          {slide < 2 && <button type="button" onClick={() => onDone(null)} className="-me-2 min-h-11 rounded-xl px-2 text-sm text-white/70 hover:text-white" data-welcome-skip>{w("skip")}</button>}
        </div>

        {slide < 2 && <div key={slide} className="grid flex-1 place-items-center py-6 motion-safe:animate-fade-in"><Particles slide={slide} /></div>}

        <div key={`text-${slide}`} className={`space-y-3 motion-safe:animate-fade-in ${slide === 2 ? "pt-4" : ""}`}>
          <p className={`text-xs font-bold tracking-[.12em] uppercase ${slide === 1 ? "text-[#c4b5fd]" : "text-[#5eead4]"}`}>{w(`${s}.eyebrow`)}</p>
          <h1 ref={titleRef} tabIndex={-1} id="welcome-title" className="text-[32px] leading-[1.1] font-extrabold tracking-tight outline-none">{w(`${s}.title`)}</h1>
          <p className="text-base leading-relaxed text-[#c4c4d6]">{w(`${s}.body`)}</p>
        </div>

        {slide === 2 && (
          <div className="mt-6 grid grid-cols-2 gap-2.5" role="group" aria-labelledby="welcome-title">
            {FOCUS.filter((key) => !off.some((module) => module === key)).map((key) => {
              const on = focus.includes(key);
              return (
                <button key={key} type="button" aria-pressed={on} onClick={() => toggle(key)} data-welcome-focus={key}
                  className={`flex min-h-[88px] flex-col justify-between rounded-[18px] p-3.5 text-start transition ${on ? "border-[1.5px] border-[#5eead4] bg-[rgba(94,234,212,.12)]" : "border border-white/12 bg-white/[.04] hover:bg-white/[.07]"}`}>
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="text-base font-bold">{w(`focus.${key}.title`)}</span>
                    {on && <svg className="h-5 w-5 shrink-0" viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="9" fill="#5eead4" /><path d="M6 10.5l2.5 2.5L14 7.5" stroke="#03060a" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>}
                  </span>
                  <span className="text-[12.5px] text-white/65">{w(`focus.${key}.hint`)}</span>
                </button>
              );
            })}
          </div>
        )}

        {slide === 2 ? (
          <div className="mt-auto space-y-2.5 pt-8">
            <button type="button" onClick={() => onDone(focus)} className="min-h-[54px] w-full rounded-2xl bg-white text-base font-bold text-[#0b0b14] hover:bg-white/90" data-welcome-finish>{w("finish")}</button>
            <p className="text-center text-[13px] text-white/55">{w("finishHint")}</p>
          </div>
        ) : (
          <div className="mt-7 flex items-center justify-between">
            {dots}
            <button type="button" onClick={() => setSlide(slide + 1)} className="min-h-[52px] rounded-2xl bg-white px-7 text-base font-bold text-[#0b0b14] hover:bg-white/90" data-welcome-next>{slide === 0 ? w("start") : w("next")}</button>
          </div>
        )}
      </div>
    </div>
  );
}
