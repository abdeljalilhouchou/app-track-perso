/**
 * Meals, Mood, Sleep, Weekly review, Goals and Friends: on unless the person turned them off in
 * Profile > My modules. Off hides a module everywhere; its data is kept. Pure, so the pages,
 * the notification job and the tests agree.
 */
export const CORE_MODULES = ["nutrition", "humeur", "sommeil", "bilan", "objectifs", "amis"] as const;
export type CoreModule = (typeof CORE_MODULES)[number];

export const isCoreModule = (value: unknown): value is CoreModule => (CORE_MODULES as readonly unknown[]).includes(value);

/** A stored list made safe: unknown names and repeats dropped; anything unreadable means all on. */
export function parseModulesOff(raw: unknown): CoreModule[] {
  return Array.isArray(raw) ? CORE_MODULES.filter((module) => raw.includes(module)) : [];
}

/** The list after turning one module on or off. */
export function withModule(off: readonly CoreModule[], module: CoreModule, enabled: boolean): CoreModule[] {
  return CORE_MODULES.filter((key) => (key === module ? !enabled : off.includes(key)));
}

/** The modules outside the tab bar, in their first order. Each person can move them. */
export const MENU_MODULES = [...CORE_MODULES, "budget", "notes", "journal"] as const;
export type MenuModule = (typeof MENU_MODULES)[number];

/** A stored order made safe and complete: unknown names and repeats dropped, missing modules last. */
export function readModulesOrder(raw: unknown): MenuModule[] {
  const known = MENU_MODULES as readonly unknown[];
  const kept = Array.isArray(raw) ? [...new Set(raw)].filter((name): name is MenuModule => known.includes(name)) : [];
  return [...kept, ...MENU_MODULES.filter((name) => !kept.includes(name))];
}

/** The whole order after the modules on screen were moved: those turned off keep their place. */
export function withVisibleOrder(order: readonly MenuModule[], visible: readonly string[]): MenuModule[] {
  const next = visible.filter((name): name is MenuModule => (order as readonly string[]).includes(name));
  let index = 0;
  return order.map((name) => (next.includes(name) ? next[index++] : name));
}
