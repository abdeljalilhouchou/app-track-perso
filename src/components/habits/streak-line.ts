/** What is said under a habit's name once it is checked: how far the streak goes. */
export function streakLine(t: (path: string, vars?: Record<string, string | number>) => string, streak: number, weekly: boolean) {
  if (weekly) return streak > 1 ? t("toast.habit.weeks", { count: streak }) : t("toast.habit.done");
  return streak > 1 ? t("toast.habit.days", { count: streak }) : t("toast.habit.firstDay");
}
