"use client";

import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import { useT } from "@/components/language-provider";

export type MoreLink = { href: string; label: string; Icon: ComponentType<{ className?: string }> };

function GridIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></svg>;
}

/** Last tab of the mobile bar: every module that has no tab of its own, one tap away. */
export function MobileMoreMenu({ links, isActive }: { links: MoreLink[]; isActive: (href: string) => boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const active = links.some((link) => isActive(link.href));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return <>
    <button
      type="button"
      aria-label={t("home.quick.moreLabel")}
      aria-expanded={open}
      aria-controls="mobile-more-panel"
      onClick={() => setOpen((value) => !value)}
      className={`relative flex min-w-0 min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 transition-colors duration-150 ${active || open ? "text-accent" : "text-foreground-muted hover:text-foreground"}`}
      data-mobile-more
    >
      <span aria-hidden className={`absolute inset-x-4 top-0 h-[3px] rounded-b-full transition-colors ${active ? "bg-accent" : "bg-transparent"}`} />
      <GridIcon className="relative h-5 w-5" />
      <span aria-hidden className="relative max-w-full truncate text-[10px] font-medium leading-tight">{t("home.quick.more")}</span>
    </button>
    {open && <>
      <button type="button" aria-label={t("home.quick.close")} onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] md:hidden" />
      <nav id="mobile-more-panel" aria-label={t("home.quick.moreLabel")} className="quick-add-panel md:hidden" data-mobile-more-panel>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-foreground-muted">{t("home.quick.moreLabel")}</p>
        <div className="grid grid-cols-3 gap-2.5">
          {links.map(({ href, label, Icon }) => {
            const current = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                prefetch
                onClick={() => setOpen(false)}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-[80px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 text-center text-xs font-semibold transition active:scale-[.98] ${current ? "border-[var(--accent)] bg-accent-soft text-accent" : "border-border bg-surface"}`}
              >
                <Icon className="h-6 w-6" />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>}
  </>;
}
