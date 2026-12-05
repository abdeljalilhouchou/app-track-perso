import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget, loadLinks } from "@/lib/budget-data";
import { LinksView } from "@/components/budget/links-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetLinksPage() {
  const today = format(new Date(), "yyyy-MM-dd");
  const [t, data, links] = await Promise.all([getT(), loadBudget(), loadLinks(today)]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetMore.links.title")} text={t("budget.schema")} />;
  return <LinksView settings={data.settings} accounts={data.accounts} movements={data.movements} links={links} />;
}
