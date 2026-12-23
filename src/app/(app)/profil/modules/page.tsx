import { getDictionary, getT } from "@/lib/i18n/get-dictionary";
import { getBudgetSettings, getEveningSettings, getModulesOff, getNotesSettings } from "@/lib/supabase/read-context";
import { EveningModule } from "@/components/evening/evening-module";
import { NotesModule } from "@/components/notes/notes-module";
import { ProfileSubpageHeader } from "@/components/profile-subpage-header";
import { ModulesView } from "@/components/budget/modules-view";
import { CoreModules } from "@/components/modules/core-modules";
import { sanitizeSettings } from "@/lib/budget";

export default async function ModulesPage() {
  const [dict, t, raw, notes, evening, off] = await Promise.all([getDictionary(), getT(), getBudgetSettings(), getNotesSettings(), getEveningSettings(), getModulesOff()]);
  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-fade-in" data-modules-page>
      <ProfileSubpageHeader title={t("budget.modules.title")} backLabel={dict.nav.profile} />
      <p className="text-sm text-foreground-muted">{t("budget.modules.intro")}</p>
      <CoreModules off={off ?? []} available={off !== null} />
      <ModulesView settings={sanitizeSettings(raw)} available={raw !== null} />
      <NotesModule enabled={notes?.enabled === true} available={notes !== null} />
      <EveningModule enabled={evening?.enabled === true} available={evening !== null} />
    </div>
  );
}
