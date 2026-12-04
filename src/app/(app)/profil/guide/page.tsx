import { getDictionary, getT } from "@/lib/i18n/get-dictionary";
import { ProfileSubpageHeader } from "@/components/profile-subpage-header";
import { GuideView } from "@/components/onboarding/guide-view";
import { getBudgetSettings } from "@/lib/supabase/read-context";

export default async function GuidePage() {
  const [dict, t, budget] = await Promise.all([getDictionary(), getT(), getBudgetSettings()]);
  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-in" data-guide-page>
      <ProfileSubpageHeader title={t("guide.page.title")} backLabel={dict.nav.profile} />
      <GuideView budgetEnabled={budget?.enabled === true} />
    </div>
  );
}
