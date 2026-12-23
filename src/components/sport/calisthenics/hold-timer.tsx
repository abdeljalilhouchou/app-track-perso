"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language-provider";

const GET_READY = 5;
type WakeLock = { release: () => Promise<void> };
type Phase = { name: "idle" } | { name: "ready"; until: number } | { name: "running"; since: number } | { name: "done"; seconds: number };

/** Hold timer for one skill step: five seconds to get in position, then it counts until stopped; vibrates at the goal. */
export function HoldTimer({ goal, best, busy, onSave }: {
  goal: number;
  best: number;
  busy: boolean;
  /** Saves the seconds held; `reset` is called once saved. */
  onSave: (seconds: number, reset: () => void) => void;
}) {
  const t = useT();
  const v = (key: string, vars?: Record<string, string | number>) => t(`sport.calisthenicsUi.v3.timer.${key}`, vars);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [now, setNow] = useState(0);
  const reached = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const active = phase.name === "ready" || phase.name === "running";

  // Opened below the steps, often under the fold on a phone.
  useEffect(() => { box.current?.scrollIntoView({ block: "center" }); }, []);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (phase.name === "ready" && time >= phase.until) { navigator.vibrate?.(150); setPhase({ name: "running", since: phase.until }); }
      if (phase.name === "running" && !reached.current && time - phase.since >= goal * 1000) { reached.current = true; navigator.vibrate?.([200, 100, 200]); }
    }, 100);
    return () => window.clearInterval(timer);
  }, [active, phase, goal]);

  // The screen stays on while the person is upside down.
  useEffect(() => {
    if (!active) return;
    let lock: WakeLock | null = null;
    let over = false;
    const api = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLock> } }).wakeLock;
    api?.request("screen").then((value) => { if (over) void value.release().catch(() => {}); else lock = value; }).catch(() => {});
    return () => { over = true; void lock?.release().catch(() => {}); };
  }, [active]);

  const start = () => { const time = Date.now(); reached.current = false; setNow(time); setPhase({ name: "ready", until: time + GET_READY * 1000 }); };
  const reset = () => setPhase({ name: "idle" });
  const stop = () => {
    if (phase.name !== "running") { reset(); return; }
    const held = Math.min(7200, Math.floor((Date.now() - phase.since) / 1000));
    if (held < 1) reset(); else setPhase({ name: "done", seconds: held });
  };

  const seconds = phase.name === "running" ? Math.max(0, Math.floor((now - phase.since) / 1000)) : phase.name === "done" ? phase.seconds : phase.name === "ready" ? Math.max(1, Math.ceil((phase.until - now) / 1000)) : 0;
  const won = phase.name !== "ready" && seconds >= goal;
  const message = phase.name === "idle" ? v("idle", { goal }) : phase.name === "ready" ? v("ready") : won ? v("reached") : phase.name === "running" ? v("running", { goal }) : seconds > best ? v("record") : v("done", { goal });
  const main = "min-h-14 rounded-2xl text-base font-extrabold disabled:opacity-50";

  return <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 text-center" ref={box} data-hold-timer data-phase={phase.name}>
    <p className="text-[13px] text-foreground-muted" aria-live="polite">{message}</p>
    <p className="text-[64px] font-black leading-none tabular-nums" style={{ color: phase.name === "ready" ? "var(--foreground-muted)" : won ? "color-mix(in srgb, var(--sport) 75%, var(--foreground))" : "var(--foreground)" }} data-hold-seconds>{seconds}<span className="ms-1 text-xl font-bold text-foreground-muted">s</span></p>
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-surface-muted"><span className="block h-full rounded-full" style={{ width: `${phase.name === "ready" ? 0 : Math.min(100, (seconds / goal) * 100)}%`, background: won ? "var(--sport)" : "var(--habit)" }} /></span>
    {phase.name === "idle" && <button type="button" onClick={start} className={`${main} w-full`} style={{ background: "var(--habit)", color: "#1a1033" }} data-hold-start>{v("start")}</button>}
    {active && <button type="button" onClick={stop} className={`${main} w-full border-2`} style={{ borderColor: "var(--habit)" }} data-hold-stop>{phase.name === "ready" ? v("cancel") : v("stop")}</button>}
    {phase.name === "done" && <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={start} disabled={busy} className="min-h-14 rounded-2xl border border-border text-sm font-semibold disabled:opacity-50">{v("again")}</button>
      <button type="button" onClick={() => onSave(phase.seconds, reset)} disabled={busy} className={main} style={{ background: "var(--habit)", color: "#1a1033" }} data-hold-save>{v("save", { seconds })}</button>
    </div>}
  </div>;
}
