"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { invitePath, readToken } from "@/lib/friends";
import { useFriendText } from "./friend-text";

/**
 * Opens an invitation from its link. On iPhone a link opens in Safari, not in the installed app:
 * pasting it here answers from the app itself.
 */
export function PasteLink() {
  const { f } = useFriendText(), router = useRouter(), [wrong, setWrong] = useState(false);
  const open = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = readToken(String(new FormData(event.currentTarget).get("link") ?? ""));
    if (token) router.push(invitePath(token)); else setWrong(true);
  };
  return <form onSubmit={open} className="fr-paste" data-friend-paste>
    <label htmlFor="friend-link">{f("invite.received")}</label>
    <div className="fr-field"><input id="friend-link" name="link" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={f("invite.paste")} aria-invalid={wrong || undefined} aria-describedby={wrong ? "friend-link-error" : undefined} onChange={() => setWrong(false)} /><button type="submit">{f("invite.open")}</button></div>
    {wrong && <p id="friend-link-error" role="alert" className="fr-error">{f("invite.badLink")}</p>}
  </form>;
}
