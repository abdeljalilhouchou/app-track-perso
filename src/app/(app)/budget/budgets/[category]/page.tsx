import { format } from "date-fns";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { LimitView } from "@/components/budget/limit-view";
import { BudgetSchema } from "@/components/budget/budget-schema";
import { MovementEditor } from "@/components/budget/movement-editor";
import { EXPENSE_CATEGORIES } from "@/lib/budget";

export default async function LimitPage({ params, searchParams }: { params: Promise<{ category: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, data, { category }, query] = await Promise.all([getT(), loadBudget(), params, searchParams]);
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) notFound();
  if (data.state === "schema") return <BudgetSchema title={t("budget.title")} text={t("budget.schema")} />;
  if (!data.plan) return <BudgetSchema title={t("budget.title")} text={t("budgetPlan.schema")} />;
  const month = typeof query.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.m) ? query.m : null;
  return <MovementEditor accounts={data.accounts} movements={data.movements} settings={data.settings} plan={data.plan}>
    <LimitView category={category} settings={data.settings} accounts={data.accounts} movements={data.movements} plan={data.plan} month={month} serverToday={format(new Date(), "yyyy-MM-dd")} />
  </MovementEditor>;
}
