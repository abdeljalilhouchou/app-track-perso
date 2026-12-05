import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { SearchView } from "@/components/budget/search-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetSearchPage() {
  const [t, data] = await Promise.all([getT(), loadBudget()]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetMore.search.title")} text={t("budget.schema")} />;
  return <SearchView settings={data.settings} accounts={data.accounts} movements={data.movements} plan={data.plan} />;
}
