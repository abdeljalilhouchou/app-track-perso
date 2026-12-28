"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icon";
import { useGoalText } from "./goal-text";

const KEY = "track-perso:goals-january";
const noStore = () => () => {};

/** The first two weeks of January: which summits for the year? Closed once, it does not come back that year. */
export function JanuaryCard({ year, carry }: { year: number; carry: boolean }) {
  const f = useGoalText(), [closed, setClosed] = useState(false);
  const seen = useSyncExternalStore(noStore, () => { try { return localStorage.getItem(KEY) === String(year); } catch { return false; } }, () => true);
  if (seen || closed) return null;
  const close = () => { setClosed(true); try { localStorage.setItem(KEY, String(year)); } catch { /* it simply comes back */ } };
  return <section className="go-january" data-goals-january>
    <h2>{f.g("newYear.title", { year })}</h2>
    <p>{f.g("newYear.body")}{carry && ` ${f.g("newYear.carry")}`}</p>
    <Link href="/objectifs/nouveau" className="go-big">{f.g("newYear.choose")}</Link>
    <button type="button" onClick={close} aria-label={f.g("newYear.close")} data-goals-january-close><Icon name="x" size={20} /></button>
  </section>;
}
