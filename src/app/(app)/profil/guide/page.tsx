import { getDictionary, getT } from "@/lib/i18n/get-dictionary";
import { ProfileSubpageHeader } from "@/components/profile-subpage-header";
import { GuideView } from "@/components/onboarding/guide-view";

export default async function GuidePage() {
  const [dict, t] = await Promise.all([getDictionary(), getT()]);
  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-in" data-guide-page>
      <ProfileSubpageHeader title={t("guide.page.title")} backLabel={dict.nav.profile} />
      <GuideView />
    </div>
  );
}
