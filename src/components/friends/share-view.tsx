"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { removeFriend, saveFriendShares } from "@/lib/actions/friends";
import { isSport, MAX_SHARES, type Share, type Week } from "@/lib/friends";
import type { Shareable } from "@/lib/friends-data";
import { useFriendText } from "./friend-text";
import { Head } from "./parts";
import { useFriendAction } from "./use-friend-action";

/** What one friend sees: a preview of it, and a switch for each thing. Saved at each tap. */
export function ShareView({ friend, items, week }: { friend: { id: string; name: string | null; shares: Share[] }; items: Shareable[]; week: Week }) {
  const { f, lineName, lineValue, nameOf, error } = useFriendText(), { act, pending } = useFriendAction(), router = useRouter(), name = nameOf(friend);
  const known = items.map((item) => item.share);
  const [on, setOn] = useState<Share[]>(() => friend.shares.filter((share) => known.includes(share))), [asking, setAsking] = useState(false), [full, setFull] = useState(false);
  // One save at a time, always of the last choice: a fast second tap is never overwritten by the first.
  const saved = useRef(on), wanted = useRef(on), busy = useRef(false);
  const save = () => {
    if (busy.current) return;
    busy.current = true;
    const sending = wanted.current, end = () => { busy.current = false; };
    act(() => saveFriendShares(friend.id, sending), {
      then: () => { saved.current = sending; end(); if (wanted.current !== sending) save(); },
      // The switches go back to what the friend really sees.
      failed: () => { end(); wanted.current = saved.current; setOn(saved.current); },
    });
  };
  const change = (next: Share[]) => { setFull(next.length > MAX_SHARES); if (next.length > MAX_SHARES) return; wanted.current = next; setOn(next); save(); };
  const groups = [
    { key: "sports", list: items.filter((item) => isSport(item.share)) },
    { key: "habits", list: items.filter((item) => item.share.startsWith("habit:")) },
    { key: "goals", list: items.filter((item) => item.share.startsWith("goal:")) },
  ].filter((group) => group.list.length);
  const hint = (share: Share) => f(`share.hint.${isSport(share) ? share : share.slice(0, share.indexOf(":"))}`);

  return <div className="fr-page" data-friend-share-page>
    <Head title={f("share.title", { name })} back={{ href: "/amis", label: f("back") }} />
    <section className="fr-card fr-preview" aria-live="polite" data-friend-preview>
      <p className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><Icon name="eye" size={18} />{f("share.sees", { name })}</span><span className="tabular-nums">{f("share.count", { n: on.length, total: items.length })}</span></p>
      {week.lines.map((line) => { const shown = on.includes(line.share); return <div key={line.share} className={shown ? "fr-fold is-open" : "fr-fold"} aria-hidden={!shown}><div><p><b><bdi>{lineName(line)}</bdi></b><span>{lineValue(line)}</span></p></div></div>; })}
      {!on.length && <p className="fr-in mt-4 text-base text-foreground">{f("share.nothing")}</p>}
    </section>
    {groups.map(({ key, list }) => <section key={key}>
      <h2 className="fr-h2">{f(`share.${key}`)}</h2>
      <ul className="fr-switches">{list.map((item) => { const shown = on.includes(item.share), label = item.name ?? f(`sport.${item.share}`); return <li key={item.share}>
        <button type="button" role="switch" aria-checked={shown} onClick={() => change(shown ? on.filter((share) => share !== item.share) : [...on, item.share])} data-friend-switch={item.share}><span className="min-w-0 flex-1"><b><bdi>{label}</bdi></b><small>{hint(item.share)}</small></span><i aria-hidden /></button>
      </li>; })}</ul>
    </section>)}
    {full && <p role="alert" className="fr-error">{error("shares")}</p>}
    <section><h2 className="flex items-center gap-2.5 font-semibold"><Icon name="lock-simple" size={20} />{f("share.private")}</h2><p className="fr-sub mt-2">{f("share.privateBody")}</p></section>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className="fr-second" disabled={!on.length} onClick={() => change([])} data-friend-hide>{f("share.hide")}</button>
      <button type="button" className="fr-second is-danger" onClick={() => setAsking(true)} data-friend-remove>{f("share.remove")}</button>
    </div>
    <ConfirmDialog open={asking} title={f("share.removeTitle", { name })} message={f("share.removeBody", { name })} confirmLabel={f("share.remove")} cancelLabel={f("share.cancel")} onCancel={() => setAsking(false)}
      onConfirm={() => { if (pending) return; setAsking(false); act(() => removeFriend(friend.id), { success: f("share.removed", { name }), then: () => router.push("/amis") }); }} />
  </div>;
}
