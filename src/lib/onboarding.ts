/**
 * The app guide: the welcome screens, a short tour per module and the first steps on the home
 * page. What a person has already seen is kept on their profile (and in the browser as a
 * fallback), so nothing is shown twice. Pure data and helpers, tested in scripts/onboarding.test.mjs.
 */

export const MODULES = ["dashboard", "habits", "sport", "nutrition", "humeur", "sommeil", "bilan", "budget", "profil"] as const;
export type ModuleKey = (typeof MODULES)[number];

/** What the welcome screens let someone put first. */
export const FOCUS = ["sport", "nutrition", "sommeil", "humeur", "habits", "bilan"] as const;
export type FocusKey = (typeof FOCUS)[number];

export type OnboardingState = {
  /** Day the welcome screens were finished or skipped. */
  welcome?: string;
  /** Day each module's tour was finished or skipped. */
  tours?: Partial<Record<ModuleKey, string>>;
  focus?: FocusKey[];
  /** The first-steps card was closed. */
  stepsHidden?: boolean;
};

/** One tour step: its text lives in guide.tours.<module>.<key>; `target` is a CSS selector list
 * (the first visible match is lit). A step whose target is missing shows in the middle. */
export type TourStep = { key: string; target?: string };

export const TOURS: Record<ModuleKey, { path: string; steps: TourStep[] }> = {
  dashboard: { path: "/dashboard", steps: [
    { key: "day", target: "[data-home-sky]" },
    { key: "add", target: "[data-quick-add], [data-home-quick]" },
    { key: "tiles", target: "[data-home-tiles]" },
    { key: "steps", target: "[data-first-steps]" },
    { key: "guide" },
  ] },
  habits: { path: "/habits", steps: [
    { key: "new", target: "[data-habit-new]" },
    { key: "check", target: "[data-habits-main], [data-habits-empty]" },
    { key: "summary", target: "[data-habits-summary], [data-habits-aside]" },
  ] },
  sport: { path: "/sport", steps: [
    { key: "start", target: "[data-sport-next], [data-sport-start-session], [data-sport-start]" },
    { key: "week", target: "[data-sport-week], [data-sport-ring], [data-sport-goal]" },
    { key: "library", target: "[data-sport-shortcuts], [data-sport-discipline]" },
    { key: "records", target: "[data-sport-records], [data-sport-recent]" },
  ] },
  nutrition: { path: "/nutrition", steps: [
    { key: "add", target: "[data-meal-add]" },
    { key: "today", target: "[data-calorie-hero]" },
    { key: "tabs", target: "[data-nutrition-tabs]" },
  ] },
  humeur: { path: "/humeur", steps: [
    { key: "pick", target: "[data-mood-levels]" },
    { key: "face", target: "[data-holo-stage], [data-mood-summary]" },
    { key: "tags", target: "[data-mood-tags]" },
    { key: "factors", target: "[data-mood-factors], [data-mood-journal]" },
  ] },
  sommeil: { path: "/sommeil", steps: [
    { key: "add", target: "[data-sleep-add]" },
    { key: "last", target: "[data-sleep-last]" },
    { key: "week", target: "[data-sleep-week]" },
  ] },
  bilan: { path: "/bilan", steps: [
    { key: "score", target: "[data-review-score]" },
    { key: "insights", target: "[data-review-insights]" },
    { key: "goals", target: "[data-review-goals]" },
    { key: "share", target: "[data-review-share], [data-review-story-open]" },
  ] },
  budget: { path: "/budget", steps: [
    { key: "total", target: "[data-budget-total]" },
    { key: "actions", target: "[data-budget-actions]" },
    { key: "cards", target: "[data-budget-pile]" },
    { key: "month", target: "[data-budget-month-entry]" },
    { key: "private", target: "[data-budget-eye]" },
  ] },
  profil: { path: "/profil", steps: [
    { key: "pages", target: "[data-profile-links]" },
    { key: "guide", target: "[data-profile-guide]" },
  ] },
};

/** The module whose tour belongs to this page: only a module's own page, not its sub-pages. */
export function moduleFor(pathname: string): ModuleKey | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return MODULES.find((key) => TOURS[key].path === clean) ?? null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Keeps only what the app understands from a stored value (database or browser). */
export function sanitizeOnboarding(raw: unknown): OnboardingState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const value = raw as Record<string, unknown>;
  const state: OnboardingState = {};
  if (typeof value.welcome === "string" && DAY.test(value.welcome)) state.welcome = value.welcome;
  if (value.tours && typeof value.tours === "object" && !Array.isArray(value.tours)) {
    const tours: Partial<Record<ModuleKey, string>> = {};
    for (const key of MODULES) {
      const day = (value.tours as Record<string, unknown>)[key];
      if (typeof day === "string" && DAY.test(day)) tours[key] = day;
    }
    if (Object.keys(tours).length) state.tours = tours;
  }
  if (Array.isArray(value.focus)) {
    const focus = FOCUS.filter((key) => (value.focus as unknown[]).includes(key));
    state.focus = focus;
  }
  if (value.stepsHidden === true) state.stepsHidden = true;
  return state;
}

/** Joins two records of what was seen: anything seen in either counts as seen. */
export function mergeOnboarding(a: OnboardingState, b: OnboardingState): OnboardingState {
  const tours = { ...b.tours, ...a.tours };
  const merged: OnboardingState = {};
  const welcome = a.welcome ?? b.welcome;
  if (welcome) merged.welcome = welcome;
  if (Object.keys(tours).length) merged.tours = tours;
  const focus = a.focus ?? b.focus;
  if (focus) merged.focus = focus;
  if (a.stepsHidden || b.stepsHidden) merged.stepsHidden = true;
  return merged;
}

/** The first steps on the home page, the person's chosen modules first. */
export const FIRST_STEPS = [
  { key: "habit", href: "/habits", module: "habits" },
  { key: "mood", href: "/humeur", module: "humeur" },
  { key: "workout", href: "/sport", module: "sport" },
  { key: "meal", href: "/nutrition", module: "nutrition" },
  { key: "sleep", href: "/sommeil", module: "sommeil" },
  { key: "reminders", href: "/profil/notifications", module: null },
] as const;
export type FirstStepKey = (typeof FIRST_STEPS)[number]["key"];

export function orderedFirstSteps(focus: readonly FocusKey[] = []) {
  const rank = (module: string | null) => { const i = module ? focus.indexOf(module as FocusKey) : -1; return i < 0 ? 99 : i; };
  return [...FIRST_STEPS].sort((a, b) => rank(a.module) - rank(b.module));
}

/** The home tiles in the order the person chose. */
export function orderedTiles<T extends string>(tiles: readonly T[], focus: readonly FocusKey[] = []): T[] {
  const tileFocus: Record<string, FocusKey> = { habits: "habits", meals: "nutrition", sport: "sport", mood: "humeur" };
  const rank = (tile: T) => { const i = focus.indexOf(tileFocus[tile]); return i < 0 ? 99 : i; };
  return [...tiles].sort((a, b) => rank(a) - rank(b));
}
