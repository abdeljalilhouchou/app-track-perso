"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";

/**
 * A row of marks or bars, too thin to be buttons: the whole row is one slider, so a finger can slide over it,
 * the arrows move from mark to mark, and a second tap goes back to the whole period.
 */
export function MarkSlider({ count, picked, onPick, label, describe, className = "", style, children, ...data }: {
  count: number;
  picked: number | null;
  onPick: (index: number | null) => void;
  label: string;
  describe: (index: number) => string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  [key: `data-${string}`]: string | boolean | undefined;
}) {
  const { dir } = useLanguage();
  const start = useRef<number | null>(null);
  const slid = useRef(false);
  const last = count - 1;
  const at = (event: { clientX: number; currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    return Math.max(0, Math.min(last, Math.floor((dir === "rtl" ? 1 - share : share) * count)));
  };
  const slide = (event: PointerEvent<HTMLDivElement>) => {
    // A few pixels are still a tap.
    if (!event.buttons || start.current === null || (!slid.current && Math.abs(event.clientX - start.current) < 6)) return;
    slid.current = true;
    onPick(at(event));
  };
  const key = (event: KeyboardEvent) => {
    const [forward, back] = dir === "rtl" ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
    let next: number | null;
    if (event.key === forward || event.key === "ArrowUp") next = Math.min(last, (picked ?? last) + 1);
    // The first press opens the latest one.
    else if (event.key === back || event.key === "ArrowDown") next = picked === null ? last : Math.max(0, picked - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape" && picked !== null) next = null;
    else return;
    event.preventDefault();
    onPick(next);
  };
  return (
    <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={last} aria-valuenow={picked ?? last} aria-valuetext={describe(picked ?? last)}
      className={`hp-marks ${className}`} style={style} data-picked={picked ?? undefined} {...data}
      onPointerDown={(event) => { start.current = event.clientX; slid.current = false; }} onPointerMove={slide}
      onClick={(event) => { if (slid.current) return; const next = at(event); onPick(next === picked ? null : next); }} onKeyDown={key}>
      {children}
    </div>
  );
}
