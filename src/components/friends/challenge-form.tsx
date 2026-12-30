"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { proposeChallenge } from "@/lib/actions/friends";
import { CHALLENGE_DAYS, readChallenge, type ChallengeKind } from "@/lib/friends";
import { useFriendText } from "./friend-text";
import { Face, Head } from "./parts";
import { useFriendAction } from "./use-friend-action";

type Person = { id: string; name: string | null; avatar: string | null; color: string; busy: boolean };
const FIRST: Record<ChallengeKind, string> = { run: "100", workouts: "20" };

/** Offers a challenge to a friend: what is counted, how much for the two, and for how long. */
export function ChallengeForm({ friends, first }: { friends: Person[]; first: string | null }) {
  const { f, nameOf, error } = useFriendText(), { act, pending } = useFriendAction(), router = useRouter();
  const [who, setWho] = useState(friends.find((friend) => friend.id === first)?.id ?? friends.find((friend) => !friend.busy)?.id ?? friends[0]?.id ?? ""), [kind, setKind] = useState<ChallengeKind>("run");
  const [target, setTarget] = useState(FIRST.run), [days, setDays] = useState<number>(60), [wrong, setWrong] = useState(false);
  const friend = friends.find((item) => item.id === who), back = { href: "/amis", label: f("back") };
  if (!friend) return <div className="fr-page"><Head title={f("challenge.new")} body={f("challenge.none")} back={back} /><Link href="/amis/inviter" className="fr-main">{f("empty.invite")}</Link></div>;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const asked = { kind, target: Number(target), days };
    if (!readChallenge(asked)) { setWrong(true); return; }
    act(() => proposeChallenge({ friend: who, ...asked }), { success: f("challenge.proposed"), then: (result) => router.push(`/amis/defi/${result.id}`) });
  };
  const choice = (name: string, value: string, checked: boolean, label: string, pick: () => void) => <label key={value} className="fr-choice"><input type="radio" name={name} value={value} checked={checked} onChange={pick} /><span>{label}</span></label>;
  return <form className="fr-page" onSubmit={submit} noValidate data-friend-challenge-form>
    <Head title={f("challenge.new")} back={back} />
    {friends.length > 1 && <fieldset><legend>{f("challenge.withWho")}</legend><div className="fr-choices">{friends.map((item) => <label key={item.id} className="fr-choice"><input type="radio" name="who" value={item.id} checked={item.id === who} onChange={() => setWho(item.id)} /><span><Face name={nameOf(item)} avatar={item.avatar} color={item.color} size={30} on /><bdi>{nameOf(item)}</bdi></span></label>)}</div></fieldset>}
    <fieldset><legend>{f("challenge.what")}</legend><div className="fr-choices">{(["run", "workouts"] as const).map((item) => choice("kind", item, item === kind, f(`challenge.kinds.${item}`), () => { setKind(item); setTarget(FIRST[item]); setWrong(false); }))}</div></fieldset>
    <div><label htmlFor="challenge-target" className="fr-label">{f("challenge.target")}</label><div className="fr-number"><input id="challenge-target" inputMode="numeric" autoComplete="off" value={target} maxLength={4} onChange={(event) => { setTarget(event.target.value.replace(/\D/g, "")); setWrong(false); }} aria-invalid={wrong || undefined} aria-describedby={wrong ? "challenge-target-error" : undefined} data-friend-target /><span>{f(`challenge.unit.${kind}`)}</span></div>{wrong && <p id="challenge-target-error" role="alert" className="fr-error">{error("target")}</p>}</div>
    <fieldset><legend>{f("challenge.when")}</legend><div className="fr-choices">{CHALLENGE_DAYS.map((item) => choice("days", String(item), item === days, f("challenge.inDays", { n: item }), () => setDays(item)))}</div></fieldset>
    {friend.busy ? <p className="fr-note" role="status">{f("challenge.busy")}</p> : <p className="fr-sub">{f("challenge.waitingBody", { name: nameOf(friend) })}</p>}
    <button type="submit" className="fr-main" disabled={pending || friend.busy} data-friend-propose>{f("challenge.propose", { name: nameOf(friend) })}</button>
  </form>;
}
