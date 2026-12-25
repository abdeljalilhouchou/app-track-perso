"use client";

import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { noteHeading } from "@/lib/notes";
import type { NotesSummary } from "@/lib/notes-data";
import { Icon } from "@/components/ui/icon";

/** The Notes line of the home page: today's last note, or an invitation to write the first one. */
export function NotesTile({ summary }: { summary: NotesSummary }) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`notes.tile.${key}`, vars);
  const [first] = summary.today;
  const hint = [
    first ? n("title") : n("noneHint"),
    ...(summary.today.length > 1 ? [n("more", { count: summary.today.length - 1 })] : []),
    ...(summary.pinned === 1 ? [n("pinnedOne")] : summary.pinned > 1 ? [n("pinned", { count: summary.pinned })] : []),
  ].join(" · ");
  return <Link href={first ? "/notes" : "/notes/nouvelle"} className="hm-line" data-home-tile="notes">
    <span className="nt-stack" aria-hidden><span /><span /></span>
    <span className="min-w-0 flex-1"><b className="line-clamp-2"><bdi>{first ? noteHeading(first) || t("notes.untitled") : n("none")}</bdi></b><small>{hint}</small></span>
    <Icon name="caret-right" size={18} className="shrink-0 text-foreground-muted rtl:rotate-180" />
  </Link>;
}
