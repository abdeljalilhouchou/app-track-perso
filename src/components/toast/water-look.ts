import type { ToastOptions } from "@/components/toast/toast-provider";

/** The look of a glass of water: a ring filling up to the day's goal. */
export function waterLook(t: (path: string, vars?: Record<string, string | number>) => string, locale: string, before: number, after: number, goal: number): Pick<ToastOptions, "icon" | "color" | "ring" | "detail"> {
  const litres = (ml: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(ml / 1000);
  const known = goal > 0;
  return {
    icon: "drop",
    color: "var(--water)",
    ring: known ? [before / goal, after / goal] : undefined,
    detail: known ? (after >= goal ? t("toast.waterGoal", { goal: litres(goal) }) : t("toast.water", { current: litres(after), goal: litres(goal) })) : undefined,
  };
}
