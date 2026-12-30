"use client";

import { useState, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { cancelFriendInvite, createFriendInvite } from "@/lib/actions/friends";
import { MAX_INVITES } from "@/lib/friends";
import { useFriendText } from "./friend-text";
import { Head } from "./parts";
import { PasteLink } from "./paste-link";
import { useFriendAction } from "./use-friend-action";

export type OpenInvite = { id: string; url: string; expiresAt: string; qr: { path: string; size: number } };

/** Makes and shows invitations: one link for one person, as a QR code and as text. */
export function InviteView({ invites }: { invites: OpenInvite[] }) {
  const { f, count, day } = useFriendText(), { act, pending } = useFriendAction();
  const [picked, setPicked] = useState<string | null>(null), [copied, setCopied] = useState<string | null>(null);
  const invite = invites.find((item) => item.id === picked) ?? invites[0] ?? null, until = (item: OpenInvite) => day(item.expiresAt.slice(0, 10));
  const create = () => act(createFriendInvite, { then: (result) => setPicked(result.id ?? null) });
  const link = useRef<HTMLSpanElement>(null);
  const copy = async () => {
    if (!invite) return;
    try { await navigator.clipboard.writeText(invite.url); setCopied(invite.id); } catch { if (link.current) getSelection()?.selectAllChildren(link.current); /* Refused: the link is selected, to copy by hand. */ }
  };
  const share = async () => {
    if (!invite) return;
    // The share sheet of the phone; elsewhere the link is copied.
    if (!navigator.share) return copy();
    try { await navigator.share({ text: f("invite.message"), url: invite.url }); } catch { /* Closed without sending. */ }
  };

  return <div className="fr-page" data-friend-invite-page>
    <Head title={f("invite.title")} body={f(invite ? "invite.body" : "invite.start")} back={{ href: "/amis", label: f("back") }} />
    {invite ? <>
      <div className="fr-qr" key={invite.id}><svg viewBox={`0 0 ${invite.qr.size} ${invite.qr.size}`} role="img" aria-label={f("invite.qr")} data-friend-qr><path d={invite.qr.path} fillRule="evenodd" /></svg><i aria-hidden /></div>
      <div>
        <div className="fr-field"><span ref={link} dir="ltr" data-friend-url={invite.url}>{invite.url.replace(/^https?:\/\//, "")}</span><button type="button" onClick={copy} className={copied === invite.id ? "is-done" : ""} data-friend-copy>{copied === invite.id && <Icon name="check" size={16} />}<span aria-live="polite">{f(copied === invite.id ? "invite.copied" : "invite.copy")}</span></button></div>
        <p className="fr-sub mt-3">{f("invite.once", { date: until(invite) })}</p>
      </div>
      <button type="button" className="fr-main" onClick={share} data-friend-share><Icon name="share-network" size={20} />{f("invite.share")}</button>
      <section>
        <h2 className="fr-h2">{count("invite.pending", invites.length)}</h2>
        <ul className="fr-invites">{invites.map((item) => <li key={item.id} data-friend-pending={item.id}>
          <button type="button" aria-pressed={item.id === invite.id} onClick={() => setPicked(item.id)}><b>{f("invite.until", { date: until(item) })}</b><small>{f(item.id === invite.id ? "invite.shown" : "invite.show")}</small></button>
          <button type="button" className="fr-quiet" disabled={pending} aria-label={f("invite.cancelLabel", { date: until(item) })} onClick={() => act(() => cancelFriendInvite(item.id), { success: f("invite.cancelled") })} data-friend-cancel>{f("invite.cancel")}</button>
        </li>)}</ul>
        {invites.length < MAX_INVITES && <button type="button" className="fr-add mt-3" disabled={pending} onClick={create} data-friend-create><Icon name="plus" size={16} />{f("invite.another")}</button>}
      </section>
    </> : <button type="button" className="fr-main" disabled={pending} onClick={create} data-friend-create><Icon name="plus" size={18} />{f("invite.create")}</button>}
    <PasteLink />
  </div>;
}
