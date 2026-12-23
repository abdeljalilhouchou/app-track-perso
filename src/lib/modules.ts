/**
 * Meals, Mood, Sleep and Weekly review: on unless the person turned them off in
 * Profile > My modules. Off hides a module everywhere; its data is kept. Pure, so the pages,
 * the notification job and the tests agree.
 */
export const CORE_MODULES = ["nutrition", "humeur", "sommeil", "bilan"] as const;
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
