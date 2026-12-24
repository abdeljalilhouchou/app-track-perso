"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A section that rises when it is reached. Without JavaScript, or already on screen, it is simply there. */
export function RevealBlock({ labelledBy, children, ...data }: { labelledBy: string; children: ReactNode; [key: `data-${string}`]: string | boolean | undefined }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || element.getBoundingClientRect().top < window.innerHeight) return;
    element.dataset.reveal = "wait";
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      element.dataset.reveal = "in";
      observer.disconnect();
    }, { threshold: 0.12 });
    observer.observe(element);
    return () => { observer.disconnect(); delete element.dataset.reveal; };
  }, []);
  return <section ref={ref} aria-labelledby={labelledBy} className="hd-block" {...data}>{children}</section>;
}
