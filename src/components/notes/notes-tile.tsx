"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { noteHeading } from "@/lib/notes";
import type { NotesSummary } from "@/lib/notes-data";
import { Icon } from "@/components/ui/icon";

/** The home tile of Notes: today's notes, or an invitation to write the first of the day. */
export function NotesTile({ summary }: { summary: NotesSummary }) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`notes.tile.${key}`, vars);
  const first = summary.today.slice(0, 2);
  const pinned = summary.pinned === 1 ? n("pinnedOne") : summary.pinned > 1 ? n("pinned", { count: summary.pinned }) : "";
  return <Link href={first.length ? "/notes" : "/notes/nouvelle"} className="nt-home-tile" data-home-tile="notes">
    <span className="nt-stack" aria-hidden><span /><span /></span>
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2 text-[13px] font-semibold nt-accent-text">{n("title")}{pinned && <span className="truncate text-[11px] font-medium text-foreground-muted">· {pinned}</span>}</span>
      {first.length
        ? <>{first.map((note) => <span key={note.id} className="mt-0.5 block truncate text-[15px] font-bold">{noteHeading(note) || t("notes.untitled")}</span>)}
            {summary.today.length > 2 && <span className="block text-xs text-foreground-muted">{n("more", { count: summary.today.length - 2 })}</span>}</>
        : <><span className="mt-0.5 block text-base font-bold">{n("none")}</span><span className="block text-xs text-foreground-muted">{n("noneHint")}</span></>}
    </span>
    <Icon name="caret-right" size={16} className="shrink-0 nt-accent-text rtl:rotate-180" />
  </Link>;
}
