"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { cheerFriend } from "@/lib/actions/friends";
import { todayIndex, type Challenge, type Moment } from "@/lib/friends";
import type { FriendsPage } from "@/lib/friends-data";
import { useFriendText } from "./friend-text";
import { PasteLink } from "./paste-link";
import { Face } from "./parts";
import { useFriendAction } from "./use-friend-action";

const ME = "me";
const DAYS = ["L", "M", "W", "J", "V", "S", "D"] as const;
/** The bars are at most this high, and an hour fills at least two thirds of it. */
const BAR = 112, FULL = 90;

/** A challenge on the first page: its name, how far the two of us are, and what it waits for. */
function ChallengeLine({ challenge, name, color }: { challenge: Challenge; name: string; color: string }) {
  const { f, number, challengeTitle } = useFriendText(), total = Math.round((challenge.mine + challenge.theirs) * 10) / 10;
  const share = (value: number) => `${Math.min(100, (value / Math.max(challenge.target, total)) * 100)}%`;
  return <Link href={`/amis/defi/${challenge.id}`} className="fr-challenge" data-friend-challenge={challenge.id}>
    <span className="flex items-baseline justify-between gap-3"><b>{challengeTitle(challenge, name)}</b>{challenge.status === "active" && <span className="fr-sub tabular-nums">{number(total)} {f(`challenge.unit.${challenge.kind}`)}</span>}</span>
    {challenge.status === "active"
      ? <span className="fr-progress" aria-hidden><i style={{ width: share(challenge.theirs), background: color }} /><i style={{ width: share(challenge.mine), background: "var(--accent)" }} /></span>
      : <span className={challenge.byMe ? "fr-sub" : "fr-sub is-asked"}>{f(challenge.byMe ? "challenge.waiting" : "challenge.asks", { name })}</span>}
  </Link>;
}

export function FriendsView({ page, today }: { page: FriendsPage; today: string }) {
  const { f, count, lineName, lineValue, momentText, nameOf, time } = useFriendText(), { act, pending } = useFriendAction();
  const [picked, setPicked] = useState(page.friends[0]?.id ?? ME), [sent, setSent] = useState<string[]>([]);
  const friend = page.friends.find((item) => item.id === picked) ?? null;
  const person = friend ?? { ...page.me, id: ME, color: "var(--accent)" }, name = friend ? nameOf(friend) : f("you"), { week } = person;
  const people = [{ id: ME, name: f("you"), letters: page.me.name, avatar: page.me.avatar, color: "var(--accent)", active: page.me.week.activeDays }, ...page.friends.map((item) => ({ id: item.id, name: nameOf(item), letters: nameOf(item), avatar: item.avatar, color: item.color, active: item.week.activeDays }))];

  if (!page.friends.length) return <div className="fr-page">
    <h1 className="fr-title">{f("title")}</h1>
    <section className="fr-empty" data-friends-empty>
      <span className="fr-pair" aria-hidden><Face name={page.me.name} avatar={page.me.avatar} color="var(--accent)" size={76} on /><i /><span className="fr-face is-free" style={{ width: 76, height: 76 }}><Icon name="plus" size={26} /></span></span>
      <h2>{f("empty.title")}</h2><p>{f("empty.body")}</p>
      <Link href="/amis/inviter" className="fr-main" data-friend-invite>{f("empty.invite")}</Link>
    </section>
    <PasteLink />
  </div>;

  const total = week.minutes?.reduce((sum, value) => sum + value, 0) ?? 0, top = Math.max(FULL, ...(week.minutes ?? [])), now = todayIndex(today);
  const cheered = !!friend && (friend.cheered || sent.includes(friend.id));
  const cheer = () => { if (!friend || cheered) return; const { id } = friend; setSent((all) => [...all, id]); act(() => cheerFriend(id), { failed: () => setSent((all) => all.filter((item) => item !== id)) }); };
  const moments: (Moment & { who: string; name: string; color: string })[] = [
    ...page.friends.flatMap((item) => item.week.moments.map((moment) => ({ ...moment, who: item.id, name: nameOf(item), color: item.color }))),
    ...page.cheers.flatMap(({ from, at }) => { const by = page.friends.find((item) => item.id === from); return by ? [{ kind: "cheer" as const, at, who: from, name: nameOf(by), color: by.color }] : []; }),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const free = friend && !friend.off && !page.challenges.some((challenge) => challenge.friendId === friend.id);

  return <div className="fr-page is-wide" data-friends-page>
    <header className="flex items-center justify-between gap-3">
      <h1 className="fr-title">{f("title")}</h1>
      <Link href="/amis/inviter" className="fr-ink" data-friend-invite><Icon name="plus" size={16} />{f("home.invite")}</Link>
    </header>

    <div className="fr-people" role="group" aria-label={f("home.people")}>
      {people.map((item) => <button key={item.id} type="button" aria-pressed={item.id === picked} aria-label={f("home.person", { name: item.name, n: item.active })} onClick={() => setPicked(item.id)} data-friend={item.id}>
        <span className="fr-ring" style={{ "--c": item.color } as CSSProperties}>
          <svg viewBox="0 0 68 68" aria-hidden><circle cx="34" cy="34" r="32" /><circle cx="34" cy="34" r="32" pathLength="100" className="fr-arc" style={{ strokeDasharray: `${(item.active / 7) * 100} 100` }} visibility={item.active ? undefined : "hidden"} /></svg>
          <Face name={item.letters} avatar={item.avatar} color={item.color} on={item.id === picked} />
        </span>
        <span className="fr-name">{item.name}</span>
      </button>)}
    </div>

    <div className="fr-columns">
      <section className="fr-card" style={{ "--c": person.color } as CSSProperties} aria-live="polite" data-friend-card={person.id}>
        <div key={person.id} className="fr-in">
          {week.minutes ? <>
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="fr-sub">{f("home.active")}</h2>
                <p className="fr-big">{total >= 60 && <>{Math.floor(total / 60)}<small> {f("hours")} </small></>}{total >= 60 ? String(total % 60).padStart(2, "0") : total}{total < 60 && <small> {f("minutes")}</small>}</p></div>
              <p className="fr-side">{week.change !== null && <span>{week.change === 0 ? f("home.same") : f(week.change > 0 ? "home.more" : "home.less", { t: Math.abs(week.change) })}</span>}<span className="fr-sub">{count("home.activeDays", week.activeDays)}</span></p>
            </div>
            <div className="fr-bars" role="img" aria-label={f("home.chart", { list: week.minutes.map((value, i) => `${f(`days.${DAYS[i]}`)} ${value}`).join(", ") })}>
              {week.minutes.map((value, i) => <span key={i}><i className={i === now ? "is-today" : value ? "" : "is-none"} style={{ height: Math.max(4, Math.round((value / top) * BAR)), animationDelay: `${i * 50}ms` }} /><em>{f(`days.${DAYS[i]}`)}</em></span>)}
            </div>
          </> : <p className="fr-nothing"><Face name={friend ? name : page.me.name} avatar={person.avatar} color={person.color} size={48} /><span>{friend?.off ? f("home.off", { name }) : week.lines.length ? count("home.activeDays", week.activeDays) : f("home.nothing", { name })}</span></p>}
          {!!week.lines.length && <dl className="fr-lines">{week.lines.map((line) => <div key={line.share}><dt><bdi>{lineName(line)}</bdi></dt><dd>{lineValue(line)}</dd></div>)}</dl>}
          {friend ? <div className="mt-[18px] grid grid-cols-[1fr_48px] gap-2">
            <button type="button" className={cheered ? "fr-main is-done" : "fr-main"} aria-disabled={cheered} disabled={pending && !cheered} onClick={cheer} data-friend-cheer><Icon key={cheered ? "sent" : "send"} name={cheered ? "check" : "hands-clapping"} size={20} className="fr-pop" />{f(cheered ? "home.cheered" : "home.cheer")}</button>
            <Link href={`/amis/${friend.id}/partage`} className="fr-square" aria-label={f("home.choose", { name })} data-friend-shares><Icon name="eye" size={21} /></Link>
          </div> : <p className="fr-note"><Icon name="lock-simple" size={18} />{f("home.mine")}</p>}
        </div>
      </section>

      <div className="grid content-start gap-7">
        {(page.challenges.length > 0 || free) && <section className="grid gap-5">
          {page.challenges.map((challenge) => { const by = page.friends.find((item) => item.id === challenge.friendId)!; return <ChallengeLine key={challenge.id} challenge={challenge} name={nameOf(by)} color={by.color} />; })}
          {free && <Link href={`/amis/defi/nouveau?ami=${friend.id}`} className="fr-add" data-friend-new-challenge><Icon name="plus" size={16} />{f("home.challenge", { name })}</Link>}
        </section>}
        <section data-friends-today>
          <h2 className="fr-h2">{f("home.today")}</h2>
          {moments.length ? <ul className="fr-feed">{moments.map((moment, i) => { const { title, sub, icon } = momentText(moment, moment.name); return <li key={`${moment.who}-${moment.at}-${i}`}><Icon name={icon} size={22} color={moment.color} /><span className="min-w-0 flex-1"><b>{title}</b><small>{sub}</small></span><time dateTime={moment.at} suppressHydrationWarning>{time(moment.at)}</time></li>; })}</ul>
            : <p className="fr-sub mt-2">{f("home.quiet")}</p>}
        </section>
      </div>
    </div>
  </div>;
}

