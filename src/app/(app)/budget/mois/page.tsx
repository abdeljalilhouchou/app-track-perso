import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { MonthView } from "@/components/budget/month-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetMonthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, data, params] = await Promise.all([getT(), loadBudget(), searchParams]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetPlan.month.title")} text={t("budget.schema")} />;
  const month = typeof params.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.m) ? params.m : null;
  return <MonthView settings={data.settings} accounts={data.accounts} movements={data.movements} plan={data.plan} month={month} serverToday={format(new Date(), "yyyy-MM-dd")} />;
}
