"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLanguage } from "@/components/language-provider";
import { MovementEditContext } from "@/components/budget/movement-list";
import { MovementSheet } from "@/components/budget/movement-sheet";
import type { PlanData } from "@/lib/budget-data";
import { balances as computeBalances, type Account, type BudgetSettings, type Movement } from "@/lib/budget";

/** Makes the movement rows inside it editable: a tap opens the filled-in sheet, a swipe shows Edit / Delete. */
export function MovementEditor({ accounts, movements, settings, plan = null, children }: {
  accounts: Account[]; movements: Movement[]; settings: BudgetSettings; plan?: PlanData | null; children: ReactNode;
}) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState<Movement | null>(null);
  const [swiped, setSwiped] = useState<string | null>(null);
  const balances = useMemo(() => computeBalances(accounts, movements), [accounts, movements]);
  const value = useMemo(() => ({ edit: setEditing, swiped, setSwiped }), [swiped]);

  // A row left open closes again when something else is touched.
  useEffect(() => {
    if (!swiped) return;
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(`[data-budget-movement="${swiped}"]`)) setSwiped(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [swiped]);

  return <MovementEditContext.Provider value={value}>
    {children}
    <p id="budget-swipe-hint" className="sr-only">{t("budget.move.swipeHint")}</p>
    {editing && <MovementSheet key={editing.id} initialKind={editing.kind} editing={editing} accounts={accounts} balances={balances} rates={settings.rates}
      budget={{ plan, movements, settings }} onClose={() => setEditing(null)} />}
  </MovementEditContext.Provider>;
}
