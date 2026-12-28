import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { setModulesOrder } from "@/lib/actions/modules";
import type { MenuModule } from "@/lib/modules";

/** The person's order of the modules: shown at once, saved a moment later, put back when it could not be saved. */
export function useModulesOrder(saved: MenuModule[]) {
  const t = useT(), toast = useToast();
  const [order, setOrder] = useState(saved), [base, setBase] = useState(saved);
  // Changed elsewhere (another device): the new one from the server wins.
  if (saved.join() !== base.join()) { setBase(saved); setOrder(saved); }
  const kept = useRef(saved), waiting = useRef<MenuModule[] | null>(null), timer = useRef(0);

  const flush = async () => {
    clearTimeout(timer.current);
    const next = waiting.current;
    if (!next) return;
    waiting.current = null;
    let error: string | null;
    try { error = navigator.onLine ? (await setModulesOrder(next)).error : "offline"; } catch { error = "offline"; }
    if (!error) { kept.current = next; return; }
    // A newer change is on its way: it says so itself.
    if (waiting.current) return;
    setOrder(kept.current);
    toast.error(t(`modules.${error === "schema" ? "schema" : "error"}`));
  };
  const change = (next: MenuModule[]) => {
    setOrder(next); waiting.current = next;
    clearTimeout(timer.current); timer.current = window.setTimeout(flush, 500);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { order, change, flush };
}
