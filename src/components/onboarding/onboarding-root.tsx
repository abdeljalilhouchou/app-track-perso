"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { saveOnboarding } from "@/lib/actions/onboarding";
import { mergeOnboarding, moduleFor, sanitizeOnboarding, type FocusKey, type ModuleKey, type OnboardingState } from "@/lib/onboarding";
import { WelcomeScreens } from "./welcome-screens";
import { GuidedTour } from "./guided-tour";

type OnboardingContextValue = {
  state: OnboardingState;
  ready: boolean;
  update: (patch: OnboardingState) => void;
  showWelcome: () => void;
};

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function useOnboarding() {
  return useContext(OnboardingContext);
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * The app guide around every page: the welcome screens the first time, then a short tour the
 * first time each module is opened (or when `?tour=1` asks for it again). What was seen is kept
 * on the profile and in this browser, so it is never shown twice.
 */
export function OnboardingRoot({ userId, initial, children }: { userId: string; initial: unknown; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const storageKey = `tp-guide:${userId}`;
  const [state, setState] = useState<OnboardingState>(() => sanitizeOnboarding(initial));
  const stateRef = useRef(state);
  const [ready, setReady] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tour, setTour] = useState<ModuleKey | null>(null);

  // What this browser remembers joins what the profile says (the profile may not have it yet).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let local: OnboardingState = {};
      try { local = sanitizeOnboarding(JSON.parse(localStorage.getItem(storageKey) ?? "null")); } catch {}
      stateRef.current = mergeOnboarding(stateRef.current, local);
      setState(stateRef.current);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  const update = useCallback((patch: OnboardingState) => {
    const next = mergeOnboarding(patch, stateRef.current);
    if (patch.focus) next.focus = patch.focus;
    stateRef.current = next;
    setState(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
    saveOnboarding(next).catch(() => {});
  }, [storageKey]);

  const showWelcome = useCallback(() => { setTour(null); setWelcomeOpen(true); }, []);
  const welcomeVisible = ready && (welcomeOpen || !state.welcome);

  // A module's tour, the first time its page is opened, once its content is on screen.
  useEffect(() => {
    if (!ready || welcomeVisible || tour) return;
    const page = moduleFor(pathname);
    if (!page) return;
    const timer = window.setTimeout(() => {
      const asked = new URLSearchParams(window.location.search).get("tour") === "1";
      if (!asked && state.tours?.[page]) return;
      if (asked) router.replace(pathname, { scroll: false });
      setTour(page);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [pathname, ready, welcomeVisible, tour, state.tours, router]);

  // Leaving the page ends its tour.
  const [tourPath, setTourPath] = useState(pathname);
  if (tourPath !== pathname) { setTourPath(pathname); if (tour) setTour(null); }

  const finishWelcome = (focus: FocusKey[] | null) => {
    setWelcomeOpen(false);
    update(focus ? { welcome: state.welcome ?? today(), focus } : { welcome: state.welcome ?? today() });
  };
  const finishTour = () => {
    if (tour) update({ tours: { [tour]: today() } });
    setTour(null);
  };

  const value = useMemo(() => ({ state, ready, update, showWelcome }), [state, ready, update, showWelcome]);
  return (
    <OnboardingContext.Provider value={value}>
      {children}
      {welcomeVisible && <WelcomeScreens initialFocus={state.focus ?? []} onDone={finishWelcome} />}
      {tour && !welcomeVisible && <GuidedTour module={tour} onDone={finishTour} />}
    </OnboardingContext.Provider>
  );
}
