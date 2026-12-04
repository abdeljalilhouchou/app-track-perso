import { getDictionary, getT } from "@/lib/i18n/get-dictionary";
import { getBudgetSettings } from "@/lib/supabase/read-context";
import { ProfileSubpageHeader } from "@/components/profile-subpage-header";
import { ModulesView } from "@/components/budget/modules-view";
import { sanitizeSettings } from "@/lib/budget";

export default async function ModulesPage() {
  const [dict, t, raw] = await Promise.all([getDictionary(), getT(), getBudgetSettings()]);
  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-in" data-modules-page>
      <ProfileSubpageHeader title={t("budget.modules.title")} backLabel={dict.nav.profile} />
      <ModulesView settings={sanitizeSettings(raw)} available={raw !== null} />
    </div>
  );
}
