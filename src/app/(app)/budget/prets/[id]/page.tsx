import { format } from "date-fns";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget, loadLoans } from "@/lib/budget-data";
import { LoanView } from "@/components/budget/loans-view";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetLoanPage({ params }: { params: Promise<{ id: string }> }) {
  const [t, data, loans, { id }] = await Promise.all([getT(), loadBudget(), loadLoans(), params]);
  if (data.state === "schema") return <BudgetSchema title={t("budgetMore.loans.title")} text={t("budget.schema")} />;
  if (!loans) return <BudgetSchema title={t("budgetMore.loans.title")} text={t("budgetMore.schema")} />;
  const loan = loans.loans.find((item) => item.id === id);
  if (!loan) notFound();
  return <LoanView settings={data.settings} accounts={data.accounts} loan={loan} payments={loans.payments} serverToday={format(new Date(), "yyyy-MM-dd")} />;
}
