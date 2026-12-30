"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { acceptFriendInvite } from "@/lib/actions/friends";
import { useFriendText } from "./friend-text";
import { Face, Head } from "./parts";
import { useFriendAction } from "./use-friend-action";

export type Invitation = { status: "open" | "already"; name: string | null; avatar: string | null; friend: string | null };
const POINTS: IconName[] = ["lock-simple", "eye", "x"];

/** An invitation received: what it means, then the two people linked once it is accepted. */
export function InvitationView({ token, invitation, me }: { token: string; invitation: Invitation; me: { name: string; avatar: string | null } }) {
  const { f } = useFriendText(), { act, pending } = useFriendAction();
  // Who invites is kept from the first look: once accepted, the page is read again without it.
  const [first] = useState(invitation), [accepted, setAccepted] = useState<string | null>(null);
  const name = first.name ?? f("someone"), friend = accepted ?? invitation.friend, done = !!friend;
  return <div className="fr-page fr-invitation" data-friend-invitation={done ? "done" : "open"}>
    <div className={done ? "fr-pair is-done" : "fr-pair"} aria-hidden>
      <Face name={name} avatar={first.avatar} color="var(--fr-4)" size={84} on /><i />{done && <span className="fr-tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="100" /></svg></span>}<Face name={me.name} avatar={me.avatar} color="var(--accent)" size={84} on={done} />
    </div>
    <div className="text-center" aria-live="polite"><h1 className="fr-title">{f(done ? "invitation.done" : "invitation.title", { name })}</h1><p className="fr-lead">{f(done ? "invitation.doneBody" : "invitation.body")}</p></div>
    <ul className="fr-points">{POINTS.map((icon, i) => <li key={icon}><Icon name={icon} size={22} color="var(--accent)" />{f(`invitation.points.${i}`)}</li>)}</ul>
    <div className="grid gap-2">
      {done ? <><Link href={`/amis/${friend}/partage`} className="fr-main" data-friend-choose>{f("invitation.choose")}</Link><Link href="/amis" className="fr-quiet">{f("invitation.later")}</Link></>
        : <><button type="button" className="fr-main" disabled={pending} onClick={() => act(() => acceptFriendInvite(token), { then: (result) => setAccepted(result.friend ?? null) })} data-friend-accept>{f("invitation.accept")}</button><Link href="/dashboard" className="fr-quiet">{f("invitation.refuse")}</Link></>}
    </div>
  </div>;
}

/** A link that cannot be accepted, and why. */
export function InvitationProblem({ status }: { status: "unknown" | "used" | "expired" | "self" | "schema" }) {
  const { f } = useFriendText();
  return <div className="fr-page" data-friend-problem={status}>
    <Head title={f("invitation.problem")} body={f(`invitation.status.${status}`)} back={{ href: "/amis", label: f("back") }} />
    <Link href={status === "self" ? "/amis/inviter" : "/amis"} className="fr-main">{f(status === "self" ? "invite.title" : "invitation.toFriends")}</Link>
  </div>;
}
