"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { initials } from "@/lib/friends";

/** A person as a round: their photo, or two letters. Solid in their colour when `on`. */
export function Face({ name, avatar, color, size = 56, on = false }: { name: string; avatar: string | null; color: string; size?: number; on?: boolean }) {
  return <span className={on ? "fr-face is-on" : "fr-face"} style={{ "--c": color, width: size, height: size, fontSize: Math.round(size * 0.29) } as CSSProperties} aria-hidden>
    {/* A picture the person uploaded, already resized to 256 px on their phone. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {avatar ? <img src={avatar} alt="" /> : initials(name)}
  </span>;
}

export function BackTo({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="fr-back" data-friends-back><Icon name="caret-left" size={18} className="rtl:rotate-180" />{label}</Link>;
}

/** The title of an inner page, with the way back. */
export function Head({ title, body, back }: { title: ReactNode; body?: ReactNode; back: { href: string; label: string } }) {
  return <header><BackTo {...back} /><h1 className="fr-title">{title}</h1>{body && <p className="fr-lead">{body}</p>}</header>;
}
