import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { TemplatesView } from "@/components/budget/templates-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function TemplatesPage() {
  const [t, data] = await Promise.all([getT(), loadBudget()]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetPlan.template.title")} text={t("budget.schema")} />;
  if (!data.plan) return <BudgetSchema title={t("budgetPlan.template.title")} text={t("budgetPlan.schema")} />;
  return <TemplatesView templates={data.plan.templates} accounts={data.accounts} />;
}
