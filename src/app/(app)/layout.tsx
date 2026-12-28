import { redirect } from "next/navigation";
import { getBudgetSettings, getCurrentUser, getNotesSettings, getEveningSettings, getModulesOff, getModulesOrder, getOnboarding, getProfilePreferences } from "@/lib/supabase/read-context";
import { SidebarNav } from "@/components/sidebar-nav";
import { PageTransition } from "@/components/page-transition";
import { ThemeProvider } from "@/components/theme-provider";
import { LanguageProvider } from "@/components/language-provider";
import { ToastProvider } from "@/components/toast/toast-provider";
import { isTheme } from "@/lib/theme";
import { isLanguage } from "@/lib/language";
import { MotionConfig } from "framer-motion";
import { PerformanceMetrics } from "@/components/performance-metrics";
import { AppStars } from "@/components/app-stars";
import { OfflineStatus } from "@/components/offline/offline-status";
import { AnalyticsRoot } from "@/components/analytics/analytics-root";
import { ModulesProvider } from "@/components/modules/modules-provider";
import { OnboardingRoot } from "@/components/onboarding/onboarding-root";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, onboarding, budget, notes, evening, modulesOff, modulesOrder] = await Promise.all([getProfilePreferences(), getOnboarding(), getBudgetSettings(), getNotesSettings(), getEveningSettings(), getModulesOff(), getModulesOrder()]);

  const displayName = profile?.display_name || user.email?.split("@")[0] || "toi";
  const theme = isTheme(profile?.theme) ? profile.theme : "system";
  const language = isLanguage(profile?.language) ? profile.language : "fr";

  return (
    <LanguageProvider initialLanguage={language}>
      <ToastProvider>
      <ThemeProvider initialTheme={theme}>
        <MotionConfig reducedMotion="user">
          <AppStars />
          <AnalyticsRoot userId={user.id} />
          <ModulesProvider off={modulesOff ?? []}>
          <OnboardingRoot userId={user.id} initial={onboarding}>
          <div className="app-shell flex min-h-dvh min-w-0 flex-col md:flex-row">
            {process.env.NEXT_PUBLIC_PERFORMANCE_DEBUG === "true" && <PerformanceMetrics />}
            <SidebarNav displayName={displayName} avatarUrl={profile?.avatar_url ?? null} budgetEnabled={budget?.enabled === true} notesEnabled={notes?.enabled === true} eveningEnabled={evening?.enabled === true} modulesOrder={modulesOrder} />
            {/* The document scrolls, not <main>: a scroll container here would capture drag auto-scroll. */}
            <main className="app-main min-w-0 flex-1 overflow-x-clip">
              <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 md:px-10">
                <OfflineStatus />
                <PageTransition>{children}</PageTransition>
              </div>
            </main>
          </div>
          </OnboardingRoot>
          </ModulesProvider>
        </MotionConfig>
      </ThemeProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}
