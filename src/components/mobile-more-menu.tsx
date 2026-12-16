"use client";

import { createPortal } from "react-dom";
import { useEffect, useState, type ComponentType, type CSSProperties } from "react";
import Link from "next/link";
import { useT } from "@/components/language-provider";

export type MoreLink = { href: string; label: string; shortLabel: string; color: string; Icon: ComponentType<{ className?: string }> };

function GridIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></svg>;
}

/** Last tab of the mobile bar: every module that has no tab of its own, one tap away, each in its colour. */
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
      className={`relative flex min-w-0 min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/40 ${active || open ? "text-accent" : "text-foreground-muted hover:text-foreground"}`}
      data-mobile-more
    >
      <span aria-hidden className={`absolute inset-x-4 top-0 h-[3px] rounded-b-full transition-colors ${active ? "bg-accent" : "bg-transparent"}`} />
      <GridIcon className={`relative h-5 w-5 transition-transform duration-200 ${open ? "rotate-45 scale-90" : ""}`} />
      <span aria-hidden className="relative max-w-full truncate text-[10px] font-medium leading-tight">{t("home.quick.more")}</span>
    </button>
    {/* Rendered on the page, not inside the bar: the bar's backdrop blur would otherwise
        trap the dimmed backdrop inside the bar itself and blur the tabs. */}
    {open && createPortal(<>
      <button type="button" aria-label={t("home.quick.close")} onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] md:hidden" />
      <nav id="mobile-more-panel" aria-label={t("home.quick.moreLabel")} className="quick-add-panel more-panel md:hidden" data-mobile-more-panel>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[.1em] text-foreground-muted">{t("home.quick.moreLabel")}</p>
          <span aria-hidden className="h-1 w-8 rounded-full bg-border" />
        </div>
        <div className="grid grid-cols-4 gap-x-1.5 gap-y-3">
          {links.map(({ href, label, shortLabel, color, Icon }, index) => {
            const current = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                prefetch
                onClick={() => setOpen(false)}
                aria-label={label}
                aria-current={current ? "page" : undefined}
                className="more-tile group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-1.5 text-center outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                style={{ "--c": color, "--i": index } as CSSProperties}
              >
                <span
                  aria-hidden
                  className="relative grid h-14 w-14 place-items-center rounded-[18px] transition-transform duration-150 group-active:scale-90"
                  style={{
                    color,
                    background: current ? `color-mix(in srgb, ${color} 26%, var(--surface))` : `color-mix(in srgb, ${color} 13%, var(--surface))`,
                    boxShadow: current ? `inset 0 0 0 1.5px ${color}, 0 10px 22px -14px ${color}` : `inset 0 0 0 1px color-mix(in srgb, ${color} 22%, transparent)`,
                  }}
                >
                  <Icon className="h-6 w-6" />
                  {current && <span className="absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[var(--surface)]" style={{ background: color }} />}
                </span>
                <span className={`max-w-full truncate text-[11.5px] leading-tight ${current ? "font-bold" : "font-semibold text-foreground/85"}`} style={current ? { color } : undefined}>{shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>, document.body)}
  </>;
}
