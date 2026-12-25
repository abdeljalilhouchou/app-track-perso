"use client";

import { useState, type CSSProperties } from "react";
import { useLanguage } from "@/components/language-provider";
import { arcY, hourX, SKY, skyEvents, skyPoints, skyStart, type EveningFacts, type Moment } from "@/lib/evening";
import { clockOf, KindIcon, useFactText, useLongDay, useNow } from "@/components/evening/evening-ui";
import { Icon } from "@/components/ui/icon";

const ARC = `M${Array.from({ length: 38 }, (_, i) => { const x = SKY.left + i * 8; return `${x} ${arcY(x).toFixed(1)}`; }).join("L")}`;
const left = (x: number) => `${(x / SKY.width) * 100}%`;
const top = (y: number) => `${(y / SKY.height) * 100}%`;

/** The hour of a moment within its day, by the phone's clock: 24 when it is already the next day. */
function hourIn(day: string, iso: string) {
  const date = new Date(iso);
  const own = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return own > day ? 24 : own < day ? 0 : date.getHours() + date.getMinutes() / 60;
}

/**
 * The day drawn in the sky: each thing noted is a dot at its hour, the sun (then the moon) where
 * the day is now. Closing the day brings the night and joins the dots into a constellation.
 */
export function EveningSky({ day, today, facts, moments, closed, onRemove }: { day: string; today: boolean; facts: EveningFacts; moments: Moment[]; closed: boolean; onRemove?: (id: string) => void }) {
  const { t } = useLanguage();
  const e = (key: string, vars?: Record<string, string | number>) => t(`evening.${key}`, vars);
  const longDay = useLongDay();
  const fact = useFactText();
  const now = useNow();
  const [chosen, setChosen] = useState<{ key: string; count: number } | null>(null);

  // The hours are the phone's: nothing is placed until the page runs on it.
  const events = now === null ? [] : skyEvents(facts, moments);
  const hours = events.map((event) => hourIn(day, event.at));
  const start = skyStart(hours);
  const points = skyPoints(hours, start);
  // A dot stays chosen until another one arrives, which is then the one to read.
  const selected = (chosen && chosen.count === events.length ? events.find((event) => event.key === chosen.key) : undefined) ?? events.findLast((event) => event.kind === "moment") ?? events.at(-1);
  const textOf = (event: (typeof events)[number]) => {
    if (event.kind === "moment") return moments.find((moment) => moment.id === event.key)?.text ?? "";
    const { label, value } = fact(event.kind, facts);
    return `${label}, ${value}`;
  };
  const still = (["water", "habits"] as const).filter((kind) => facts[kind]).map((kind) => { const { label, value } = fact(kind, facts); return `${label} ${value}`; });
  const sunX = now === null ? 0 : hourX(now, start);

  return <header className={`ev-sky ${closed ? "is-night" : ""}`} data-evening-sky={closed ? "night" : "day"}>
    <p className="text-sm font-semibold text-[#dbe6f6] first-letter:uppercase">{longDay(day)}</p>
    <h1 className="text-[27px] font-extrabold leading-tight tracking-tight">{e(closed ? "night" : "title")}</h1>
    <div className="ev-arc" dir="ltr" role="group" aria-label={e("sky.label")}>
      <svg viewBox={`0 0 ${SKY.width} ${SKY.height}`} aria-hidden>
        <path className="ev-path" d={ARC} />
        {events.length > 1 && <polyline className="ev-link" pathLength={1} points={points.map((point) => `${point.x.toFixed(1)},${point.night.toFixed(1)}`).join(" ")} />}
      </svg>
      {today && now !== null && <span className="ev-now" style={{ left: left(sunX), top: top(arcY(sunX)) }} aria-hidden data-evening-now><Icon name={now >= 7 && now < 19 ? "sun" : "moon-stars"} size={26} /></span>}
      {events.map((event, index) => <button key={event.key} type="button" className={`ev-dot ev-c-${event.kind}`} aria-pressed={event.key === selected?.key} aria-label={`${clockOf(event.at)}, ${textOf(event)}`} onClick={() => setChosen({ key: event.key, count: events.length })}
        style={{ left: left(points[index].x), top: top(closed ? points[index].night : points[index].y), "--i": index } as CSSProperties} data-evening-dot={event.kind}><i /></button>)}
    </div>
    <div className="relative -mx-2 h-4 text-xs leading-4 tabular-nums text-[#dbe6f6]" dir="ltr" aria-hidden>
      {[start, 12, 18, 24].map((hour) => <span key={hour} className={`absolute whitespace-nowrap ${hour === start ? "start-2" : hour === 24 ? "end-2" : "-translate-x-1/2"}`} style={hour === start || hour === 24 ? undefined : { left: left(hourX(hour, start)) }}>{hour === 24 ? e("sky.midnight") : e("sky.hour", { h: hour })}</span>)}
    </div>
    <div className={`ev-say ${selected ? `ev-c-${selected.kind}` : ""}`} aria-live="polite" data-evening-say>
      {selected ? <>
        <KindIcon kind={selected.kind} />
        <time className="shrink-0 font-bold tabular-nums" dir="ltr">{clockOf(selected.at)}</time>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]" dir="auto">{textOf(selected)}</span>
        {selected.kind === "moment" && !closed && onRemove && <button type="button" onClick={() => onRemove(selected.key)} aria-label={e("moment.remove")} className="-my-2 -me-3 grid h-11 w-11 shrink-0 place-items-center rounded-xl" data-evening-moment-remove><Icon name="x" size={14} className="!text-white" /></button>}
      </> : <span>{e("sky.empty")}</span>}
    </div>
    {still.length > 0 && <p className="mt-2.5 text-sm text-[#dbe6f6]" data-evening-still>{still.join(" · ")}</p>}
  </header>;
}
