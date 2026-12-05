import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { FixedView } from "@/components/budget/fixed-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetFixedPage() {
  const [t, data] = await Promise.all([getT(), loadBudget()]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetMore.fixed.title")} text={t("budget.schema")} />;
  if (!data.plan) return <BudgetSchema title={t("budgetMore.fixed.title")} text={t("budgetPlan.schema")} />;
  return <FixedView settings={data.settings} accounts={data.accounts} movements={data.movements} plan={data.plan} serverToday={format(new Date(), "yyyy-MM-dd")} />;
}
