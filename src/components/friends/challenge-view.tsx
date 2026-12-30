"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { acceptChallenge, leaveChallenge } from "@/lib/actions/friends";
import type { Challenge } from "@/lib/friends";
import { useFriendText } from "./friend-text";
import { Head } from "./parts";
import { useFriendAction } from "./use-friend-action";

/** Counts up to a figure when the page opens; the figure itself with less motion. */
function CountUp({ to, write }: { to: number; write: (value: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now(); let frame = 0;
    const step = (now: number) => {
      const share = Math.min(1, Math.max(0, (now - start) / 1100));
      element.textContent = write(share === 1 ? to : Math.round(to * (1 - (1 - share) ** 3)));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); element.textContent = write(to); };
  }, [to, write]);
  return <span ref={ref}>{write(to)}</span>;
}

/** A challenge between two friends: one ring filled by both, then what each week brought. */
export function ChallengeView({ challenge, friend, today }: { challenge: Challenge; friend: { name: string | null; color: string; off: boolean }; today: string }) {
  const { f, count, number, day, nameOf, challengeTitle } = useFriendText(), { act, pending } = useFriendAction(), router = useRouter(), [asking, setAsking] = useState(false);
  const { mine, theirs, target, kind, weeks } = challenge, name = nameOf(friend), active = challenge.status === "active";
  const total = Math.round((mine + theirs) * 10) / 10, reached = total >= target, all = Math.max(target, total);
  // A thin gap keeps the two parts apart.
  const their = (theirs / all) * 100, my = (mine / all) * 100, gap = theirs && mine ? 0.5 : 0, top = Math.max(1, ...weeks.map((week) => week.mine + week.theirs));
  const leave = () => act(() => leaveChallenge(challenge.id), { success: active ? f("challenge.stopped") : undefined, then: () => router.push("/amis") });

  return <div className="fr-page" style={{ "--c": friend.color } as CSSProperties} data-friend-challenge-page={challenge.status}>
    <Head title={challengeTitle(challenge, name)} body={f(today > challenge.dueOn ? "challenge.over" : "challenge.before", { date: day(challenge.dueOn) })} back={{ href: "/amis", label: f("back") }} />
    {active ? <>
      <div className="fr-dial">
        {reached && <i aria-hidden />}
        <svg viewBox="0 0 272 272" role="img" aria-label={f("challenge.alt", { total: number(total), target: number(target) })}>
          <circle cx="136" cy="136" r="126" />
          {mine > 0 && <circle cx="136" cy="136" r="126" pathLength="100" className="is-mine" style={{ strokeDasharray: `${Math.max(0.1, my - gap)} 400`, strokeDashoffset: -(their + gap / 2) }} />}
          {theirs > 0 && <circle cx="136" cy="136" r="126" pathLength="100" className="is-theirs" style={{ strokeDasharray: `${Math.max(0.1, their - gap)} 400`, strokeDashoffset: -gap / 2 }} />}
        </svg>
        <p><b className={number(total).length > 4 ? "is-long" : undefined}><CountUp to={total} write={number} /></b><span>{reached ? f(kind === "run" ? "challenge.reachedRun" : "challenge.reachedWorkouts") : f(kind === "run" ? "challenge.runUnit" : "challenge.workoutsUnit", { n: number(target) })}</span></p>
      </div>
      <dl className="fr-two"><div className="is-theirs"><dt><bdi>{name}</bdi></dt><dd>{number(theirs)} {f(`challenge.unit.${kind}`)}</dd></div><div className="is-mine"><dt>{f("you")}</dt><dd>{number(mine)} {f(`challenge.unit.${kind}`)}</dd></div></dl>
      {friend.off && <p className="fr-note"><Icon name="pause" size={18} />{f("home.off", { name })}</p>}
      <section>
        <div className="flex items-baseline justify-between gap-3"><h2 className="fr-h2">{f("challenge.perWeek")}</h2><span className="fr-sub">{count("challenge.weeks", weeks.length)}</span></div>
        <div className="fr-weeks" role="img" aria-label={f("challenge.chart", { name, list: weeks.map((week) => `${number(week.theirs)} + ${number(week.mine)}`).join(", ") })}>
          {weeks.map((week, i) => <span key={week.monday} style={{ animationDelay: `${i * 60}ms` }}>{week.mine > 0 && <i className="is-mine" style={{ height: Math.max(3, (week.mine / top) * 92) }} />}{week.theirs > 0 && <i className="is-theirs" style={{ height: Math.max(3, (week.theirs / top) * 92) }} />}{!week.mine && !week.theirs && <i />}</span>)}
        </div>
        <p className="fr-sub mt-4">{f(`challenge.counts.${kind}`)}</p>
      </section>
      <div className="grid gap-2">
        {!reached && today <= challenge.dueOn && <Link href={kind === "run" ? "/sport/running" : "/sport"} className="fr-main"><Icon name={kind === "run" ? "person-simple-run" : "barbell"} size={21} />{f("challenge.add")}</Link>}
        <button type="button" className="fr-quiet" onClick={() => setAsking(true)} data-friend-stop>{f("challenge.stop")}</button>
      </div>
    </> : <>
      <section className="fr-card"><h2 className="fr-h2">{f(challenge.byMe ? "challenge.waiting" : "challenge.asks", { name })}</h2><p className="fr-sub mt-2">{f(challenge.byMe ? "challenge.waitingBody" : kind === "run" ? "challenge.asksRun" : "challenge.asksWorkouts", { name })}</p></section>
      <div className="grid gap-2">
        {!challenge.byMe && <button type="button" className="fr-main" disabled={pending} onClick={() => act(() => acceptChallenge(challenge.id))} data-friend-take>{f("challenge.accept")}</button>}
        <button type="button" className="fr-quiet" disabled={pending} onClick={leave} data-friend-decline>{f(challenge.byMe ? "challenge.withdraw" : "challenge.decline")}</button>
      </div>
    </>}
    <ConfirmDialog open={asking} title={f("challenge.stopTitle")} message={f("challenge.stopBody")} confirmLabel={f("challenge.stop")} cancelLabel={f("share.cancel")} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); leave(); }} />
  </div>;
}
