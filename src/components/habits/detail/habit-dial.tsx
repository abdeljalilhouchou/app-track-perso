"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { DayState } from "@/lib/habits-v2";

const point = (radius: number, angle: number) => [(165 + radius * Math.sin(angle)).toFixed(1), (160 - radius * Math.cos(angle)).toFixed(1)];
// Fixed places, so nothing is random while rendering.
const BITS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2;
  return { x: Math.round(Math.cos(angle) * (105 + (i % 4) * 22)), y: Math.round(Math.sin(angle) * (95 + (i % 3) * 20)) };
});

/** The last 30 days as a dial, today at the end, around the streak. `burst` changes to celebrate. */
export function HabitDial({ days, live, streak, unit, label, from, to, burst }: {
  days: { date: string; state: DayState | null }[];
  /** False for a paused habit: its last day is not waiting for anything. */
  live: boolean;
  streak: number;
  unit: string;
  label: string;
  from: string;
  to: string;
  burst: number;
}) {
  // The marks come in one after the other when the page opens; later, a new one shows at once.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOpened(true), 1600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="hd-dial" data-habit-dial>
      <svg viewBox="0 0 330 310" role="img" aria-label={label}>
        {days.map(({ date, state }, i) => {
          const angle = ((-146 + (i * 292) / (days.length - 1)) * Math.PI) / 180;
          const [x1, y1] = point(122, angle);
          const [x2, y2] = point(state === "partial" ? 133 : 146, angle);
          const on = state === "done" || state === "joker" || state === "partial";
          return (
            <g key={date} data-day={date} data-state={state ?? "none"}>
              <line className="hd-dot" x1={x1} y1={y1} x2={x1} y2={y1} />
              {on && <line className="hd-tick" pathLength={1} x1={x1} y1={y1} x2={x2} y2={y2} style={{ animationDelay: `${opened ? 0 : i * 22}ms` }} />}
              {live && i === days.length - 1 && state === "pending" && <circle className="hd-now" cx={x1} cy={y1} r={9} />}
            </g>
          );
        })}
      </svg>
      <div className="hd-mid" aria-live="polite">
        <span className="hd-num" data-habit-streak={streak}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={streak} initial={{ y: "90%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-90%", opacity: 0 }} transition={{ type: "spring", stiffness: 210, damping: 24 }}>{streak}</motion.span>
          </AnimatePresence>
        </span>
        <span className="mt-1 font-semibold">{unit}</span>
      </div>
      <div className="hd-ends" aria-hidden><span>{from}</span><span>{to}</span></div>
      {burst > 0 && (
        <span key={burst} aria-hidden className="pointer-events-none absolute start-1/2 top-[46%]" data-habit-burst>
          {BITS.map((bit, i) => <span key={i} className="nt-confetti" style={{ background: i % 3 ? "var(--c)" : "var(--foreground)", ["--x" as string]: `${bit.x}px`, ["--y" as string]: `${bit.y}px` } as CSSProperties} />)}
        </span>
      )}
    </div>
  );
}
