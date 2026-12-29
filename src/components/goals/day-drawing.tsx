import type { Weather } from "@/lib/goals-sky";

const SKIES: Record<"dawn" | "day" | "dusk" | "night", [string, string]> = { dawn: ["#5a5a9c", "#f0a07c"], day: ["#2f6fc4", "#a9cdf0"], dusk: ["#3a2458", "#d8674c"], night: ["#080d26", "#27366a"] };
const skyOf = (hour: number) => (hour < 5.5 || hour > 20 ? "night" : hour < 9 ? "dawn" : hour < 16.8 ? "day" : "dusk");

/** The mountain at an hour of the day, as a drawing: under the 3D picture, and in its place where there is no 3D. */
export function DayDrawing({ weather, className }: { weather: Weather; className?: string }) {
  const sky = skyOf(weather.hour), [top, low] = SKIES[sky], id = `go-sky-${sky}`;
  return <svg className={className} viewBox="0 0 320 200" preserveAspectRatio="xMidYMax slice" aria-hidden>
    <linearGradient id={id} x2="0" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={low} /></linearGradient>
    <path fill={`url(#${id})`} d="M0 0H320V200H0Z" />
    {weather.cover > .5 && <path fill="#8b93a4" opacity=".7" d="M0 0H320V200H0Z" />}
    <path fill="#0b1030" opacity=".28" d="M0 200V132L40 104 74 128 118 92 160 124 214 84 262 126 320 98V200Z" />
    <path fill="#1a2140" d="M30 200 96 118 128 84 158 40 186 78 214 104 246 152 292 200Z" />
    <path fill="#fff" opacity={.55 + weather.snow * .4} d="M158 40 186 78 170 74 162 92 150 72 134 86 128 84Z" />
  </svg>;
}
