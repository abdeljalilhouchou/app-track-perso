"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { saveGoalNote, saveGoalPhoto } from "@/lib/actions/goal-pages";
import type { Goal } from "@/lib/goals";
import { shotOf } from "@/lib/goals-film";
import { MAX_NOTE } from "@/lib/goals-log";
import type { Logbook, LogbookPage } from "@/lib/goals-log-data";
import type { ReliefWorld } from "@/lib/relief/scene";
import { DayDrawing } from "./day-drawing";
import { sendGoalPhoto } from "./goal-photo";
import { useGoalText, type GoalText } from "./goal-text";
import type { useGoalAction } from "./use-goal-action";

/** What a page is called: the start, the camp, or the summit. */
export const pageName = (f: GoalText, goal: Goal, page: LogbookPage) => (page.key === "start" ? f.g("log.start") : page.key === "top" ? page.camp?.text ?? f.g("log.top") : f.camp(goal, page.camp!));

/** One picture after the other, so that the page stays free between two. */
let queue: Promise<void> = Promise.resolve();
const inTurn = (draw: () => void) => { queue = queue.then(() => new Promise<void>((done) => { setTimeout(() => { try { draw(); } finally { done(); } }, 40); })); };

/** The mountain as it was on a page's day, drawn once the page comes near the screen. */
function DayPicture({ page, world, label }: { page: LogbookPage; world: ReliefWorld | null; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null), [drawn, setDrawn] = useState(false);
  const draw = useEffectEvent(() => { if (canvasRef.current?.isConnected && world?.postcard(shotOf(page), canvasRef.current)) setDrawn(true); });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !world) return;
    let gone = false;
    const near = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) return; near.disconnect(); inTurn(() => { if (!gone) draw(); }); }, { rootMargin: "300px" });
    near.observe(canvas);
    return () => { gone = true; near.disconnect(); };
  }, [world, page.key, page.share, page.on]);
  return <div className="go-day" role="img" aria-label={label} data-drawn={drawn || undefined}><DayDrawing weather={page.weather} /><canvas ref={canvasRef} width={720} height={450} aria-hidden /></div>;
}

function Page({ goal, page, world, today, userId, open, act, pending }: { goal: Goal; page: LogbookPage; world: ReliefWorld | null; today: string; userId: string; open: boolean } & ReturnType<typeof useGoalAction>) {
  const f = useGoalText(), { g } = f, name = pageName(f, goal, page), date = f.day(page.on, today);
  const [note, setNote] = useState(page.note), [broken, setBroken] = useState<string | null>(null), [sending, setSending] = useState(false);
  const changed = note.trim() !== page.note, photo = page.url && page.url !== broken ? page.url : null;

  const keep = (event: FormEvent) => { event.preventDefault(); act(goal, () => saveGoalNote(goal.id, page.key, note), { success: g(note.trim() ? "toast.note" : "toast.noteGone") }); };
  const send = async (file: File | undefined) => {
    if (!file) return;
    setSending(true);
    act(goal, async () => { try { return await sendGoalPhoto(file, userId, goal.id, page.key); } finally { setSending(false); } }, { success: g("toast.photo") });
  };
  return <li data-log-page={page.key}>
    <i className="go-dot"><Icon name={page.key === "start" ? "person-simple-hike" : page.key === "top" ? "flag" : "tent"} size={17} /></i>
    <h3><bdi>{name}</bdi><time dateTime={page.on}>{date}</time></h3>
    <div className="go-pic">
      {/* A private photo behind a link that expires: the image optimiser must not keep a copy. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt={g("log.photo", { name, date })} loading="lazy" onError={() => setBroken(photo)} data-log-photo /> : <DayPicture page={page} world={world} label={g("log.picture", { name, date })} />}
      {open && <div className="go-pic-acts" data-busy={sending || undefined}>
        {page.photo && <button type="button" disabled={pending || sending} aria-label={g("log.remove", { name })} onClick={() => act(goal, () => saveGoalPhoto(goal.id, page.key, null), { success: g("toast.photoGone") })} data-log-remove><Icon name="trash" size={20} /></button>}
        <label><Icon name="camera" size={20} /><span className="sr-only">{g(page.photo ? "log.change" : "log.add", { name })}</span>
          <input type="file" accept="image/*" disabled={pending || sending} onChange={(event) => { void send(event.target.files?.[0]); event.target.value = ""; }} data-log-file /></label>
      </div>}
    </div>
    {open ? <form onSubmit={keep}>
      <textarea value={note} maxLength={MAX_NOTE} rows={1} onChange={(event) => setNote(event.target.value.replace(/\n/g, " "))} placeholder={g("log.placeholder")} aria-label={g("log.note", { name })} className={page.note && !changed ? "is-kept" : undefined} data-log-note />
      {changed && <button className="go-alt" disabled={pending} data-log-keep><Icon name="check" size={18} />{g("log.keep")}</button>}
    </form> : page.note && <p><bdi>{page.note}</bdi></p>}
  </li>;
}

/** The logbook of a goal, the latest page first: each camp with its day, its picture and a sentence. */
export function GoalLogbook({ goal, log, world, today, userId, action }: { goal: Goal; log: Logbook; world: ReliefWorld | null; today: string; userId: string; action: ReturnType<typeof useGoalAction> }) {
  const f = useGoalText(), { g } = f;
  return <section data-logbook={log.state}>
    <div className="go-head"><h2>{g("log.title")}</h2><span>{f.count("log.pages", log.pages.length)}</span></div>
    {log.state !== "ok" && <p className="go-note">{g(`log.${log.state}`)}</p>}
    <ol className="go-log">{[...log.pages].reverse().map((page) => <Page key={page.key} goal={goal} page={page} world={world} today={today} userId={userId} open={log.state === "ok"} {...action} />)}</ol>
  </section>;
}
