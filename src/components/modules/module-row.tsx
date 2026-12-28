"use client";

import { useEffect, useEffectEvent, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useT } from "@/components/language-provider";
import { Icon } from "@/components/ui/icon";

export type ModuleLink = { href: string; label: string; shortLabel: string; color: string; Icon: ComponentType<{ className?: string }> };

/** How long a finger rests on a module before it lifts: longer the first time, so a swipe never lifts one. */
const HOLD = 380, HOLD_AGAIN = 160;
/** Close to an edge of the line, a lifted module makes it move along. */
const EDGE = 48;

type Drag = { href: string; id: number; mouse: boolean; x: number; startX: number; startY: number; scroll: number; from: number; to: number; step: number; lifted: boolean; slid: boolean };

/**
 * Every module on one line that slides under the finger. A long press lifts a module and the others
 * make room; the "Move" button does the same with two arrows, for keyboards and screen readers.
 * `onOrder` gets the new order of the addresses each time a module is put down.
 */
export function ModuleRow({ links, isActive, editing, onEditing, onOrder, onLeave }: {
  links: ModuleLink[]; isActive: (href: string) => boolean;
  editing: boolean; onEditing: (on: boolean) => void; onOrder: (hrefs: string[]) => void; onLeave: () => void;
}) {
  const t = useT();
  const m = (key: string, vars?: Record<string, string | number>) => t(`modules.order.${key}`, vars);
  const rowRef = useRef<HTMLUListElement>(null);
  const drag = useRef<Drag | null>(null), hold = useRef(0), frame = useRef(0), mutedUntil = useRef(0);
  const [picked, setPicked] = useState<string | null>(null), [said, setSaid] = useState("");
  // The modules pop in when the line opens, not each time one changes place.
  const [entered, setEntered] = useState(false);
  const movable = links.length > 1;
  const at = editing ? links.findIndex((link) => link.href === picked) : -1;

  const tiles = () => [...(rowRef.current?.children ?? [])] as HTMLElement[];
  /** 1 when the line reads to the right, -1 in Arabic. */
  const way = () => (rowRef.current && getComputedStyle(rowRef.current).direction === "rtl" ? -1 : 1);
  /** The ends fade only where more modules are waiting. */
  const fade = () => {
    const row = rowRef.current;
    if (!row) return;
    const before = Math.abs(row.scrollLeft), after = Math.max(0, row.scrollWidth - row.clientWidth - before), rtl = way() < 0;
    row.style.setProperty("--l", `${Math.min(28, rtl ? after : before)}px`);
    row.style.setProperty("--r", `${Math.min(28, rtl ? before : after)}px`);
  };

  /** Shows the new places: each module slides from where it was just seen. */
  const settle = (from: number, to: number, focus = false) => {
    const row = rowRef.current;
    if (!row) return;
    const seen = new Map(tiles().map((tile) => [tile.dataset.module!, tile.getBoundingClientRect().left])), scroll = row.scrollLeft;
    const href = links[from]?.href, moves = to !== from && to >= 0 && to < links.length;
    if (href && moves) {
      const next = links.map((link) => link.href);
      next.splice(to, 0, ...next.splice(from, 1));
      flushSync(() => { setSaid(m("place", { name: links[from].shortLabel, n: to + 1, count: links.length })); onOrder(next); });
    }
    row.scrollLeft = scroll;
    row.dataset.still = "";
    for (const tile of tiles()) { delete tile.dataset.up; tile.style.transform = ""; }
    for (const tile of tiles()) {
      const by = (seen.get(tile.dataset.module!) ?? 0) - tile.getBoundingClientRect().left;
      if (Math.abs(by) > 1) tile.style.transform = `translateX(${by}px)`;
    }
    row.getBoundingClientRect();
    delete row.dataset.still;
    for (const tile of tiles()) tile.style.transform = "";
    const mine = tiles().find((tile) => tile.dataset.module === href);
    if (focus) mine?.querySelector("a")?.focus({ preventScroll: true });
    if (focus || !drag.current) mine?.scrollIntoView({ inline: "nearest", block: "nearest" });
    fade();
  };

  /** Puts the lifted module under the finger and makes the others leave its new place free. */
  const follow = () => {
    const d = drag.current, row = rowRef.current;
    if (!d?.lifted || !row) return;
    const sign = way(), last = links.length - 1;
    const by = sign * (d.x - d.startX + row.scrollLeft - d.scroll), to = Math.max(0, Math.min(last, d.from + Math.round(by / d.step)));
    if (to !== d.to) navigator.vibrate?.(6);
    d.to = to;
    tiles().forEach((tile, index) => {
      const shift = index === d.from ? Math.max(-d.from * d.step - 8, Math.min((last - d.from) * d.step + 8, by))
        : index > d.from && index <= to ? -d.step : index < d.from && index >= to ? d.step : 0;
      tile.style.transform = shift ? `translateX(${sign * shift}px)` : "";
    });
  };
  const alongEdge = () => {
    const d = drag.current, row = rowRef.current;
    if (!d?.lifted || !row) return;
    const box = row.getBoundingClientRect(), left = d.x - box.left, right = box.right - d.x;
    const speed = left < EDGE ? (left - EDGE) / 6 : right < EDGE ? (EDGE - right) / 6 : 0;
    if (speed) { row.scrollLeft += speed; follow(); }
    frame.current = requestAnimationFrame(alongEdge);
  };
  const lift = () => {
    const d = drag.current, row = rowRef.current;
    clearTimeout(hold.current);
    if (!d || !row) return;
    const list = tiles(), from = links.findIndex((link) => link.href === d.href);
    if (from < 0 || list.length < 2) return;
    Object.assign(d, { lifted: true, from, to: from, startX: d.x, scroll: row.scrollLeft, step: Math.abs(list[1].offsetLeft - list[0].offsetLeft) });
    list[from].dataset.up = "";
    setEntered(true); setPicked(d.href); onEditing(true);
    navigator.vibrate?.(12);
    follow();
    cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(alongEdge);
  };
  const letGo = (kept: boolean) => {
    const d = drag.current;
    clearTimeout(hold.current); cancelAnimationFrame(frame.current);
    if (!d) return;
    if (d.lifted || d.slid) mutedUntil.current = performance.now() + 120;
    if (d.lifted) settle(d.from, kept ? d.to : d.from);
    drag.current = null;
  };

  const onDown = (event: ReactPointerEvent) => {
    const tile = (event.target as Element).closest<HTMLElement>("[data-module]");
    if (!movable || !tile || event.button !== 0 || drag.current) return;
    drag.current = { href: tile.dataset.module!, id: event.pointerId, mouse: event.pointerType === "mouse", x: event.clientX, startX: event.clientX, startY: event.clientY, scroll: rowRef.current!.scrollLeft, from: 0, to: 0, step: 1, lifted: false, slid: false };
    hold.current = window.setTimeout(lift, editing ? HOLD_AGAIN : HOLD);
  };
  const onMove = useEffectEvent((event: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    if (d.lifted) { d.x = event.clientX; follow(); return; }
    if (!d.slid && Math.abs(event.clientX - d.startX) < 7 && Math.abs(event.clientY - d.startY) < 12) return;
    // A mouse has no swipe: it takes the module at once while moving them, and slides the line otherwise.
    if (d.mouse && editing && !d.slid) { lift(); d.x = event.clientX; follow(); return; }
    clearTimeout(hold.current); d.slid = true;
    if (d.mouse && rowRef.current) rowRef.current.scrollLeft = d.scroll - (event.clientX - d.startX);
  });
  const onUp = useEffectEvent((event: PointerEvent) => { if (drag.current?.id === event.pointerId) letGo(true); });
  const onCancel = useEffectEvent((event: PointerEvent) => { if (drag.current?.id === event.pointerId) letGo(false); });
  const refade = useEffectEvent(fade);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const move = (event: PointerEvent) => onMove(event), up = (event: PointerEvent) => onUp(event), cancel = (event: PointerEvent) => onCancel(event);
    // Once a module is lifted the finger carries it: the line must not slide away under it.
    const hold = (event: TouchEvent) => { if (drag.current?.lifted) event.preventDefault(); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", cancel);
    row.addEventListener("touchmove", hold, { passive: false });
    row.querySelector("[aria-current=page]")?.scrollIntoView({ inline: "center", block: "nearest" });
    const size = new ResizeObserver(() => refade()); size.observe(row);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", cancel); row.removeEventListener("touchmove", hold); size.disconnect(); };
  }, []);
  useEffect(() => () => { clearTimeout(hold.current); cancelAnimationFrame(frame.current); }, []);

  const muted = (event: MouseEvent) => { if (performance.now() < mutedUntil.current) { event.preventDefault(); event.stopPropagation(); } };
  const onKey = (event: KeyboardEvent, index: number) => {
    const link = (event.currentTarget as HTMLElement), by = (event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0) * way();
    if (by) {
      event.preventDefault();
      if (editing) { setPicked(links[index].href); settle(index, index + by, true); }
      else tiles()[index + by]?.querySelector("a")?.focus();
    } else if (editing && event.key === " ") { event.preventDefault(); link.click(); }
  };

  return <>
    <div className="more-top">
      <p>{t("home.quick.moreLabel")}</p>
      {movable && <button type="button" onClick={() => { setEntered(true); setPicked(null); onEditing(!editing); }} data-modules-move>{m(editing ? "done" : "move")}</button>}
    </div>
    {/* Above the line: it never moves under the finger when the arrows appear. */}
    {editing && <div className="more-arrows">
      <p>{at < 0 ? m("hint") : m("place", { name: links[at].shortLabel, n: at + 1, count: links.length })}</p>
      <button type="button" aria-label={m("before")} aria-disabled={at < 1} onClick={() => { if (at > 0) settle(at, at - 1); }} data-modules-before><Icon name="arrow-left" size={20} className="rtl:rotate-180" /></button>
      <button type="button" aria-label={m("after")} aria-disabled={at < 0 || at === links.length - 1} onClick={() => { if (at >= 0 && at < links.length - 1) settle(at, at + 1); }} data-modules-after><Icon name="arrow-right" size={20} className="rtl:rotate-180" /></button>
    </div>}
    <ul ref={rowRef} className="more-row" data-editing={editing || undefined} data-entered={entered || undefined} data-modules-row
      onPointerDown={onDown} onScroll={fade} onClickCapture={muted} onContextMenu={(event) => event.preventDefault()}>
      {links.map(({ href, label, shortLabel, color, Icon: Picture }, index) => {
        const current = isActive(href);
        return <li key={href} data-module={href}>
          <Link href={href} prefetch draggable={false} aria-label={label} aria-current={current ? "page" : undefined}
            // While moving them, a module is chosen instead of opened.
            role={editing ? "button" : undefined} aria-pressed={editing ? picked === href : undefined}
            onClick={(event) => { if (editing) { event.preventDefault(); setPicked(href); } else onLeave(); }}
            onKeyDown={(event) => onKey(event, index)}
            className="more-tile" style={{ "--c": color, "--i": index } as CSSProperties}>
            <i aria-hidden><Picture className="h-[30px] w-[30px]" />{current && <b />}</i>
            <span>{shortLabel}</span>
          </Link>
        </li>;
      })}
    </ul>
    <p className="sr-only" role="status" aria-live="polite">{said}</p>
  </>;
}
