"use client";

import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useState } from "react";
import { useT } from "@/components/language-provider";
import { ModuleRow, type ModuleLink } from "@/components/modules/module-row";
import { MoreIcon } from "@/components/ui/nav-icons";

/** Last tab of the mobile bar: every module that has no tab of its own, on one line, in the person's order. */
export function MobileMoreMenu({ links, isActive, onOrder, onDone }: {
  links: ModuleLink[]; isActive: (href: string) => boolean;
  onOrder: (hrefs: string[]) => void;
  /** The modules are in place: save now. */
  onDone: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false), [editing, setEditing] = useState(false);
  const active = links.some((link) => isActive(link.href));

  const edit = (on: boolean) => { setEditing(on); if (!on) onDone(); };
  const close = () => { setOpen(false); if (editing) edit(false); };
  // Escape first ends the moving, then closes the panel.
  const onEscape = useEffectEvent(() => (editing ? edit(false) : close()));
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onEscape(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return <>
    <button
      type="button"
      aria-label={t("home.quick.moreLabel")}
      aria-expanded={open}
      aria-controls="mobile-more-panel"
      onClick={() => (open ? close() : setOpen(true))}
      className={`relative flex min-w-0 min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent/40 ${active || open ? "text-accent" : "text-foreground-muted hover:text-foreground"}`}
      data-mobile-more
    >
      <span aria-hidden className={`absolute inset-x-4 top-0 h-[3px] rounded-b-full transition-colors ${active ? "bg-accent" : "bg-transparent"}`} />
      <MoreIcon active={active || open} className={`relative h-[22px] w-[22px] transition-transform duration-200 ${open ? "rotate-45 scale-90" : ""}`} />
      <span aria-hidden className="relative max-w-full truncate text-[10px] font-medium leading-tight">{t("home.quick.more")}</span>
    </button>
    {/* Rendered on the page, not inside the bar: the bar's backdrop blur would otherwise
        trap the dimmed backdrop inside the bar itself and blur the tabs. */}
    {open && createPortal(<>
      <button type="button" aria-label={t("home.quick.close")} onClick={close} className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] md:hidden" />
      <nav id="mobile-more-panel" aria-label={t("home.quick.moreLabel")} className="quick-add-panel more-panel md:hidden" data-mobile-more-panel>
        <ModuleRow links={links} isActive={isActive} editing={editing} onEditing={edit} onOrder={onOrder} onLeave={close} />
      </nav>
    </>, document.body)}
  </>;
}
