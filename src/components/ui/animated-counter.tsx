"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shows `value` right away (also in the server HTML, so nothing reads 0 while
 * the page loads), then counts from the previous value whenever it changes.
 */
export function AnimatedCounter({ value, duration = 900 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    // Reduced motion: the first frame already shows the final value.
    const length = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
    const start = performance.now();

    let raf: number;
    function tick(now: number) {
      const t = length ? Math.min(1, (now - start) / length) : 1;
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    }
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = value;
    };
  }, [value, duration]);

  return <>{display.toLocaleString("fr-FR")}</>;
}
