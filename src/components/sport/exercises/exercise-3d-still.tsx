"use client";

import { useEffect, useRef, useState } from "react";
import { motionFor } from "@/lib/exercises/motion/library";

// Pictures are drawn one at a time by a single shared renderer, off the critical path.
let queue: Promise<void> = Promise.resolve();
const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 16));

/** A still of the 3D figure at the effort point of the movement, drawn when it scrolls into view. */
export function Exercise3DStill({ exerciseKey, alt, className = "" }: { exerciseKey: string; alt: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const motion = motionFor(exerciseKey);

  useEffect(() => {
    const element = ref.current;
    if (!element || !motion) return;
    let cancelled = false;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      queue = queue.then(async () => {
        if (cancelled) return;
        try {
          const { renderStill } = await import("@/lib/exercises/motion/scene");
          const url = renderStill(exerciseKey, motion);
          if (!cancelled) setSrc(url);
        } catch { /* no WebGL: the frame stays as it is */ }
        await pause();
      });
    }, { rootMargin: "200px" });
    seen.observe(element);
    return () => { cancelled = true; seen.disconnect(); };
  }, [exerciseKey, motion]);

  if (!motion) return null;
  // Until it is drawn: the empty night stage, never a broken picture.
  return <span ref={ref} role={src ? undefined : "img"} aria-label={src ? undefined : alt || undefined} className={`exercise-3d-thumb ${className}`} data-exercise-3d-still={src ? "ready" : "pending"}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a data URL drawn on the device, not a file to optimize */}
    {src && <img src={src} alt={alt} className="block h-full w-full object-cover" />}
  </span>;
}
