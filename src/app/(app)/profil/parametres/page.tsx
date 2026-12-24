import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser, getModulesOff, getNewYear } from "@/lib/supabase/read-context";
import { fetchAllRows } from "@/lib/paging";
import { freshStartItems, freshStartOf } from "@/lib/new-year";
import { FreshStartSetting } from "@/components/new-year/fresh-start-setting";
import { ReminderSettings } from "@/components/reminder-settings";
import { PrivacySettings } from "@/components/analytics/privacy-settings";
import { analyticsErasable } from "@/lib/actions/privacy";
import { ANALYTICS_KEY } from "@/lib/analytics-config";
import { ThemeSelector } from "@/components/theme-selector";
import { EmailSetting, IdentityCard, NameSetting, PasswordSetting, ReportSetting, SettingsRow, SettingsSection, TwoFactorSetting } from "@/components/account-settings";
import { LanguageSelector } from "@/components/language-selector";
import { ProfileSubpageHeader } from "@/components/profile-subpage-header";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { LogOutIcon } from "@/components/ui/nav-icons";
import { Callout } from "@/components/ui/callout";
import { getDictionary, getT } from "@/lib/i18n/get-dictionary";
import { Icon } from "@/components/ui/icon";

export default async function ProfilSettingsPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [dict, t, { data: profile, error: profileError }, newYear] = await Promise.all([
    getDictionary(),
    getT(),
    supabase.from("profiles")
      .select("display_name, reminder_time, avatar_url")
      .eq("id", user.id)
      .single(),
    getNewYear(),
  ]);
  if (profileError) throw new Error("Impossible de charger le profil.");

  // Habit by habit, once the database allows it (migration 0042).
  const year = new Date().getFullYear();
  const freshItems = newYear?.perItem ? freshStartItems({
    habits: await fetchAllRows((from, to) => supabase.from("habits").select("*").eq("user_id", user.id).eq("archived", false).order("position").order("id").range(from, to)),
    fresh: newYear.fresh, start: freshStartOf(year), off: (await getModulesOff()) ?? [],
  }) : [];

  const displayName = profile?.display_name || user.email?.split("@")[0] || "toi";
  const email = user.email ?? "";
  const memberSinceYear = new Date(user.created_at).getFullYear();

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-in">
      <ProfileSubpageHeader title={dict.nav.settings} backLabel={dict.nav.profile} />

      <IdentityCard userId={user.id} name={displayName} email={email} avatarUrl={profile?.avatar_url ?? null} memberSinceYear={memberSinceYear} />

      {/* Points at the Notifications section further down this page. */}
      {!profile?.reminder_time && (
        <Callout variant="tip" title={t("profile.calloutReminder.title")} dismissKey="profile-reminder" compact>
          {t("profile.calloutReminder.text")}
        </Callout>
      )}

      <SettingsSection id="settings-profile" title={t("profile.settingsPage.profileSection")}>
        <SettingsRow><NameSetting initialName={displayName} /></SettingsRow>
        <SettingsRow><EmailSetting email={email} /></SettingsRow>
      </SettingsSection>

      <SettingsSection id="settings-appearance" title={t("profile.settingsPage.appearanceSection")}>
        <SettingsRow><ThemeSelector /></SettingsRow>
      </SettingsSection>

      <SettingsSection id="settings-language" title={t("profile.settingsPage.languageSection")}>
        <SettingsRow><LanguageSelector /></SettingsRow>
      </SettingsSection>

      <SettingsSection id="settings-notifications" title={t("profile.settingsPage.notificationsSection")}>
        <SettingsRow>
          <Link href="/profil/notifications" className="-m-1 flex min-h-11 items-center gap-3 rounded-xl p-1 transition hover:bg-surface-muted" data-settings-push>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t("notify.row")}</span>
              <span className="block text-xs text-foreground-muted">{t("notify.rowHint")}</span>
            </span>
            <Icon name="caret-right" inline className="text-lg text-foreground-muted rtl:rotate-180" />
          </Link>
        </SettingsRow>
        <SettingsRow><ReminderSettings initialTime={profile?.reminder_time ?? null} email={email} /></SettingsRow>
      </SettingsSection>

      <SettingsSection id="settings-habits" title={t("newYear.settings.section")}>
        <SettingsRow><FreshStartSetting since={newYear?.fresh.from ?? null} items={freshItems} year={year} available={newYear !== null} /></SettingsRow>
      </SettingsSection>

      {/* Only when usage statistics are set up. */}
      {ANALYTICS_KEY && (
        <SettingsSection id="settings-privacy" title={t("privacy.section")}>
          <SettingsRow><PrivacySettings erasable={await analyticsErasable()} /></SettingsRow>
        </SettingsSection>
      )}

      <SettingsSection id="settings-security" title={t("profile.settingsPage.securitySection")}>
        <SettingsRow className="py-2"><PasswordSetting /></SettingsRow>
        <SettingsRow><TwoFactorSetting /></SettingsRow>
      </SettingsSection>

      <SettingsSection id="settings-reports" title={t("profile.settingsPage.reportsSection")}>
        <SettingsRow><ReportSetting sinceYear={memberSinceYear} /></SettingsRow>
      </SettingsSection>

      <SettingsSection id="settings-session" title={t("profile.settingsPage.sessionSection")}>
        <SettingsRow className="space-y-2">
          <SignOutButton className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-danger/40 text-sm font-semibold text-danger transition hover:bg-danger/10">
            <LogOutIcon className="h-5 w-5" />
            {dict.nav.signOut}
          </SignOutButton>
          <p className="text-center text-xs text-foreground-muted">{t("profile.settingsPage.signOutHint")}</p>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
