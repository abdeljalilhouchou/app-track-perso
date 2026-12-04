import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { LimitForm } from "@/components/budget/limit-form";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function NewLimitPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, data, params] = await Promise.all([getT(), loadBudget(), searchParams]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetPlan.limit.newTitle")} text={t("budget.schema")} />;
  if (!data.plan) return <BudgetSchema title={t("budgetPlan.limit.newTitle")} text={t("budgetPlan.schema")} />;
  const editing = typeof params.c === "string" ? data.plan.limits.find((limit) => limit.category === params.c) ?? null : null;
  return <LimitForm limit={editing} taken={data.plan.limits.map((limit) => limit.category)} initialCategory={typeof params.c === "string" ? params.c : null}
    settings={data.settings} accounts={data.accounts} movements={data.movements} today={format(new Date(), "yyyy-MM-dd")} />;
}
