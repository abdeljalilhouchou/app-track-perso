"use client";

import { useTransition } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount } from "@/components/budget/bank-card";
import { deleteMovement } from "@/lib/actions/budget";
import { effectOn, formatMoney, type Account, type Movement } from "@/lib/budget";

export const CATEGORY_COLORS: Record<string, string> = {
  groceries: "#f59e0b", restaurant: "#fb7185", transport: "#38bdf8", housing: "#a78bfa", bills: "#facc15",
  health: "#f472b6", leisure: "#c084fc", shopping: "#fb923c", sport: "#34d399", other: "#94a3b8",
  salary: "#34d399", bonus: "#6ee7b7", sale: "#5eead4", gift: "#f9a8d4", refund: "#93c5fd",
};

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

/**
 * One movement as seen from `accountId` (or from its first account when none is given): what it
 * was, which account, and the signed amount.
 */
export function MovementRow({ movement, accounts, accountId, hidden, subtitle, canDelete = false, index = 0 }: {
  movement: Movement; accounts: Account[]; accountId?: string; hidden: boolean; subtitle?: string; canDelete?: boolean; index?: number;
}) {
  const { t, language } = useLanguage();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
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
  const remove = () => {
    if (!window.confirm(t("budget.move.removeConfirm"))) return;
    startTransition(async () => {
      const result = await deleteMovement(movement.id);
      if (result.error) toast.error(t("budget.move.error")); else toast.success(t("budget.move.removed"));
    });
  };

  return <li className="bk-in flex min-h-[58px] items-center gap-3 rounded-2xl px-1 py-1.5" style={{ ["--i" as string]: index }} data-budget-movement={movement.id}>
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px]" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 32%, transparent)` }} aria-hidden>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[movement.kind]} /></svg>
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[14.5px] font-semibold">{title}</span>
      <span className="block truncate text-xs text-foreground-muted">{subtitle ?? [movement.kind === "transfer" ? t("budget.move.transfer") : t(`budget.categories.${movement.category ?? "other"}`), seen?.name].filter(Boolean).join(" · ")}</span>
    </span>
    <Amount hidden={hidden} className={`shrink-0 text-[14.5px] font-bold ${change > 0 ? "bk-in-text" : change < 0 ? "bk-out-text" : "text-foreground-muted"}`}>
      {formatMoney(change, seen?.currency ?? "MAD", language, { sign: true })}
    </Amount>
    {canDelete && <button type="button" onClick={remove} disabled={pending} aria-label={t("budget.move.remove")} className="grid h-11 w-9 shrink-0 place-items-center rounded-xl text-foreground-muted transition hover:bg-surface-muted disabled:opacity-50" data-budget-delete-movement>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
    </button>}
  </li>;
}
