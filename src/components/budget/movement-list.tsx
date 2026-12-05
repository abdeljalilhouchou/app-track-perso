"use client";

import { createContext, useCallback, useContext, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount } from "@/components/budget/bank-card";
import { CategoryGlyph } from "@/components/budget/category-ui";
import { deleteMovement, restoreMovement } from "@/lib/actions/budget";
import { effectOn, formatMoney, type Account, type Movement } from "@/lib/budget";

import { CATEGORY_COLORS } from "@/components/budget/category-ui";

export { CATEGORY_COLORS };

const ICONS: Record<string, string> = {
  expense: "M12 5v14M6 13l6 6 6-6", income: "M12 19V5M6 11l6-6 6 6", transfer: "M4 8h14l-3-3M20 16H6l3 3",
};

/** "Today", "Yesterday" or "Mon 1 Dec". */
export function useDayLabel(today: string) {
  const { t, language } = useLanguage();
  const yesterday = (() => { const date = new Date(`${today}T12:00:00`); date.setDate(date.getDate() - 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; })();
  const format = new Intl.DateTimeFormat(language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR", { weekday: "short", day: "numeric", month: "short", numberingSystem: "latn" });
  return (iso: string) => iso === today ? t("budget.day.today") : iso === yesterday ? t("budget.day.yesterday") : format.format(new Date(`${iso}T12:00:00`));
}

/** Deletes a movement at once and offers "Undo" for a few seconds, instead of asking first. */
export function useRemoveMovement() {
  const { t } = useLanguage();
  const toast = useToast();
  return useCallback(async (movement: Movement) => {
    try {
      const result = await deleteMovement(movement.id);
      if (result.error) { toast.error(t("budget.move.error")); return false; }
    } catch { toast.error(t("budget.move.error")); return false; }
    toast.success(t("budget.move.removed"), {
      duration: 6500,
      action: { label: t("budget.move.undo"), onClick: async () => {
        const back = await restoreMovement(movement).catch(() => ({ error: "generic" as const }));
        if (back.error) toast.error(t("budget.move.error")); else toast.info(t("budget.move.restored"));
      } },
    });
    return true;
  }, [t, toast]);
}

/** Lets rows open the edit sheet; given by MovementEditor. Without it, rows are read-only. */
export const MovementEditContext = createContext<{ edit: (movement: Movement) => void; swiped: string | null; setSwiped: (id: string | null) => void } | null>(null);

const ACTIONS_WIDTH = 148;

/**
 * One movement as seen from `accountId` (or from its first account when none is given): what it
 * was, which account, and the signed amount. Inside a MovementEditor a tap opens it for editing and
 * a swipe to the left shows "Edit" and "Delete".
 */
export function MovementRow({ movement, accounts, accountId, hidden, subtitle, index = 0, renderTitle }: {
  movement: Movement; accounts: Account[]; accountId?: string; hidden: boolean; subtitle?: string; index?: number;
  /** Draws the title differently (the search highlights the words found). */
  renderTitle?: (title: string) => ReactNode;
}) {
  const { t, language } = useLanguage();
  const editor = useContext(MovementEditContext);
  const removeMovement = useRemoveMovement();
  const [leaving, setLeaving] = useState(false);
  const [dragX, setDragX] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number; from: number; moved: boolean; id: number } | null>(null);
  // A swipe ends with a click on the same element: that click must not open the sheet.
  const swipedAt = useRef(0);
  const open = editor?.swiped === movement.id;
  const rtl = typeof document !== "undefined" && document.documentElement.dir === "rtl";
  const sign = rtl ? -1 : 1;

  const byId = new Map(accounts.map((account) => [account.id, account]));
  const from = byId.get(movement.account_id);
  const to = movement.to_account_id ? byId.get(movement.to_account_id) : undefined;
  const side = accountId ?? movement.account_id;
  const seen = byId.get(side) ?? from;
  const change = effectOn(movement, side);
  const incoming = movement.kind === "transfer" && movement.to_account_id === side;
  const title = movement.kind === "transfer"
    ? incoming ? t("budget.move.fromLabel", { name: from?.name ?? "—" }) : t("budget.move.toLabel", { name: to?.name ?? "—" })
    : movement.note || t(`budget.categories.${movement.category ?? "other"}`);
  const color = movement.kind === "transfer" ? "#93c5fd" : CATEGORY_COLORS[movement.category ?? "other"] ?? "#94a3b8";

  const remove = async () => {
    editor?.setSwiped(null);
    setLeaving(true);
    const done = await removeMovement(movement);
    if (!done) setLeaving(false);
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    if (!editor || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, from: open ? -ACTIONS_WIDTH : 0, moved: false, id: event.pointerId };
  };
  const onPointerMove = (event: ReactPointerEvent) => {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = (event.clientX - start.x) * sign;
    const dy = event.clientY - start.y;
    if (!start.moved) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
      if (Math.abs(dx) < 8) return;
      start.moved = true;
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }
    setDragX(Math.max(-ACTIONS_WIDTH - 24, Math.min(0, start.from + dx)));
  };
  const onPointerUp = (event: ReactPointerEvent) => {
    const start = drag.current;
    drag.current = null;
    if (!start || start.id !== event.pointerId || !editor) return;
    if (!start.moved) return;
    swipedAt.current = event.timeStamp;
    const x = dragX ?? start.from;
    setDragX(null);
    editor.setSwiped(x < -ACTIONS_WIDTH / 2.6 ? movement.id : null);
  };
  const onClick = (event: ReactMouseEvent) => {
    if (!editor) return;
    if (event.timeStamp - swipedAt.current < 400) { event.preventDefault(); return; }
    if (open || editor.swiped) { editor.setSwiped(null); return; }
    editor.edit(movement);
  };

  const x = dragX ?? (open ? -ACTIONS_WIDTH : 0);
  const content = <>
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px]" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 30%, transparent)` }} aria-hidden>
      {movement.kind === "transfer"
        ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={ICONS.transfer} /></svg>
        : <CategoryGlyph category={movement.category ?? "other"} size={18} color={color} />}
    </span>
    <span className="min-w-0 flex-1 text-start">
      <span className="block truncate text-[14.5px] font-semibold">{renderTitle ? renderTitle(title) : title}</span>
      <span className="block truncate text-xs text-foreground-muted">{subtitle ?? [movement.kind === "transfer" ? t("budget.move.transfer") : t(`budget.categories.${movement.category ?? "other"}`), seen?.name].filter(Boolean).join(" · ")}</span>
    </span>
    <Amount hidden={hidden} className={`shrink-0 text-[14.5px] font-bold ${change > 0 ? "bk-in-text" : change < 0 ? "bk-out-text" : "text-foreground-muted"}`}>
      {formatMoney(change, seen?.currency ?? "MAD", language, { sign: true })}
    </Amount>
  </>;

  if (!editor) return <li className="bk-in flex min-h-[58px] items-center gap-3 rounded-2xl px-1 py-1.5" style={{ ["--i" as string]: index } as CSSProperties} data-budget-movement={movement.id}>{content}</li>;

  return <li className={`bk-in bk-row ${leaving ? "is-leaving" : ""}`} style={{ ["--i" as string]: index } as CSSProperties} data-budget-movement={movement.id}>
    <div className="bk-row-actions" aria-hidden={!open} style={{ opacity: x < -4 ? 1 : 0 }}>
      <button type="button" tabIndex={open ? 0 : -1} onClick={() => { editor.setSwiped(null); editor.edit(movement); }} className="bk-row-action" style={{ background: "#6366f1" }} data-budget-edit-movement>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></svg>
        {t("budget.move.edit")}
      </button>
      <button type="button" tabIndex={open ? 0 : -1} onClick={remove} className="bk-row-action" style={{ background: "#e11d48" }} data-budget-delete-movement>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
        {t("budget.move.remove")}
      </button>
    </div>
    <button type="button" className={`bk-row-main ${dragX === null ? "is-settling" : ""}`} style={{ transform: `translateX(${x * sign}px)` }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = null; setDragX(null); }}
      onClick={onClick} aria-describedby="budget-swipe-hint" data-budget-row-open={movement.id}>
      {content}
    </button>
  </li>;
}
