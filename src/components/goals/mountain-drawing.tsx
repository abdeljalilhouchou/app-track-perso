import type { CSSProperties } from "react";
import Link from "next/link";
import sprite from "@/components/ui/phosphor.svg";
import { camps, progress, type Goal } from "@/lib/goals";
import { COLOR_OF, useGoalText } from "./goal-text";

const HEIGHTS = [150, 116, 168, 128, 146], W = 392, BASE = 226;
const STARS = [[30, 20], [96, 44], [170, 12], [236, 38], [318, 18], [362, 52]];

/** The range as a drawing: what is seen before the 3D is ready, and where there is none. */
export function RangeDrawing({ goals, chosen, label }: { goals: Goal[]; chosen: string | null; label: string }) {
  const f = useGoalText(), n = goals.length;
  return <svg className="go-drawing" viewBox={`0 0 ${W} ${BASE + 44}`} role="img" aria-label={label}>
    {STARS.map(([x, y]) => <circle key={x} className="go-star" cx={x} cy={y} r="1.4" />)}
    <path className="go-far" d="M-420 270V120L-350 142-290 96-220 138-150 104-80 146 0 128 50 118 92 140 150 98 206 134 262 102 318 138 392 104 460 140 530 98 600 136 680 108 750 142 820 116V270Z" />
    {goals.map((goal, i) => {
      const x = ((i + .5) * W) / n, w = Math.min((W / n) * .86, 120), h = HEIGHTS[i % 5], share = progress(goal);
      const q = (a: number, b: number) => `${(x + a * w).toFixed(1)} ${(BASE - b * h).toFixed(1)}`;
      const outline = `M${q(-1, -.2)} L${q(-.62, .36)} L${q(-.44, .5)} L${q(-.2, .84)} L${q(0, 1)} L${q(.16, .8)} L${q(.36, .62)} L${q(.56, .34)} L${q(1, -.2)}Z`;
      const shade = `M${q(0, 1)} L${q(.16, .8)} L${q(.36, .62)} L${q(.56, .34)} L${q(1, -.2)} L${q(.12, -.2)} L${q(.2, .3)} L${q(-.02, .52)} L${q(.08, .74)}Z`;
      return <Link key={goal.id} href={`/objectifs/${goal.id}`} tabIndex={-1} aria-hidden style={{ "--c": COLOR_OF[goal.color] } as CSSProperties} className={goal.id === chosen ? "is-on" : undefined}>
        <clipPath id={`go-done-${goal.id}`}><rect x="0" width={W} height="400" y={BASE - share * h} /></clipPath>
        <path className="go-low" d={outline} /><path className="go-high" d={outline} clipPath={`url(#go-done-${goal.id})`} /><path className="go-shade" d={shade} />
        <text x={x} y={BASE - h - 10}>{f.g("percent", { n: f.share(goal) })}</text>
        <circle className="go-disc" cx={x} cy={BASE - 26} r="17" />
        <svg className="go-glyph" x={x - 10} y={BASE - 36} width="20" height="20" viewBox="0 0 256 256"><use href={`${sprite.src}#${goal.icon}`} /></svg>
      </Link>;
    })}
  </svg>;
}

/** The path as a list of points, so that the drawing can be made on the server too. */
const PATH: [number, number][] = [[26, 314], [120, 313], [215, 308], [280, 296], [312, 280], [300, 262], [240, 255], [190, 251], [135, 246], [118, 234], [150, 222], [200, 212], [248, 205], [262, 190], [246, 176], [200, 170], [170, 162], [180, 148], [214, 142], [224, 130], [212, 118], [192, 112], [190, 102], [193, 80], [198, 56]];
const LENGTHS = PATH.map(([x, y], i) => (i ? Math.hypot(x - PATH[i - 1][0], y - PATH[i - 1][1]) : 0)), TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
function along(share: number): { x: number; y: number } {
  let left = Math.min(1, Math.max(0, share)) * TOTAL;
  for (let i = 1; i < PATH.length; i++) {
    if (left <= LENGTHS[i] || i === PATH.length - 1) { const k = Math.min(1, left / LENGTHS[i]), [ax, ay] = PATH[i - 1], [bx, by] = PATH[i]; return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k }; }
    left -= LENGTHS[i];
  }
  return { x: PATH[0][0], y: PATH[0][1] };
}
const LINE = `M${PATH.map(([x, y]) => `${x} ${y}`).join(" L")}`;

/** One summit as a drawing, with its path, its camps and where the person is. */
export function SummitDrawing({ goal, labels, label }: { goal: Goal; labels: { id: string; at: "top" | number; text: string }[]; label: string }) {
  const share = progress(goal), me = along(share), top = labels.find((item) => item.at === "top"), next = labels.find((item) => item.at !== "top");
  const at = next ? along(next.at as number) : null;
  return <svg className="go-drawing is-summit" viewBox="0 0 360 366" role="img" aria-label={label} style={{ "--c": COLOR_OF[goal.color] } as CSSProperties}>
    <path className="go-back-1" d="M-240 366V170L-190 142-130 198-70 150 0 214 44 168 84 196 132 142 176 190 250 128 300 176 360 134 420 190 480 146 540 200 600 160V366Z" /><path className="go-back-2" d="M-240 366V230L-170 256-90 222 0 262 56 226 104 252 250 214 312 196 360 228 440 212 520 250 600 220V366Z" />
    <path className="go-rock" d="M-10 336 40 266 78 238 104 198 132 174 158 120 178 98 198 54 214 76 232 94 250 140 282 170 300 208 336 242 372 292V336Z" />
    <path className="go-shade" d="M198 54 214 76 232 94 250 140 282 170 300 208 336 242 372 292V336H214L226 272 200 216 218 162 196 114Z" />
    <path className="go-snow" d="M198 54 214 76 229 91 218 104 207 92 197 110 187 97 173 104 178 98Z" />
    <path fill="var(--background)" d="M-240 366V336Q180 284 600 336V366Z" />
    <path d="M198 56V22" stroke="var(--go-ink)" strokeWidth="2.5" strokeLinecap="round" /><path d="M199 22 224 30 199 39Z" fill="var(--c)" stroke="var(--go-ink)" strokeWidth="1.5" strokeLinejoin="round" />
    {top && <text className="go-end" x="232" y="35">{top.text}</text>}
    <path className="go-trail" d={LINE} /><path className="go-trail is-done" d={LINE} style={{ strokeDasharray: `${share * TOTAL} ${TOTAL * 2}` }} />
    {camps(goal).filter((camp) => camp.share < .985).map((camp) => { const p = along(camp.share); return <circle key={camp.key} className={camp.done ? "go-camp is-done" : "go-camp"} cx={p.x} cy={p.y} r="6" />; })}
    {share < 1 && <circle className="go-me" cx={me.x} cy={me.y} r="8" />}
    {next && at && (() => { const w = next.text.length * 7.5 + 22, x = Math.min(350 - w, Math.max(10, at.x - w / 2)), near = Math.abs(at.y - 26 - me.y) < 24 && me.x > x - 10 && me.x < x + w + 10, y = near ? at.y + 14 : at.y - 38; return <><rect className="go-plate" x={x} y={y} width={w} height="26" rx="13" /><text className="go-name" x={x + w / 2} y={y + 18}>{next.text}</text></>; })()}
  </svg>;
}
