import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget, loadLoans } from "@/lib/budget-data";
import { LoansView } from "@/components/budget/loans-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetLoansPage() {
  const [t, data, loans] = await Promise.all([getT(), loadBudget(), loadLoans()]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetMore.loans.title")} text={t("budget.schema")} />;
  if (!loans) return <BudgetSchema title={t("budgetMore.loans.title")} text={t("budgetMore.schema")} />;
  return <LoansView settings={data.settings} accounts={data.accounts} loans={loans.loans} payments={loans.payments} serverToday={format(new Date(), "yyyy-MM-dd")} />;
}
