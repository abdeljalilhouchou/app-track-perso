import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { AccountForm } from "@/components/budget/account-form";
import { BudgetSchema } from "@/components/budget/budget-schema";
import { balances } from "@/lib/budget";

export default async function NewAccountPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, data, params] = await Promise.all([getT(), loadBudget(), searchParams]);
  if (data.state === "schema") return <BudgetSchema title={t("budget.account.newTitle")} text={t("budget.schema")} />;
  const editing = typeof params.id === "string" ? data.accounts.find((account) => account.id === params.id) ?? null : null;
  // When editing, the form shows today's balance; the starting balance is worked back from it.
  const current = editing ? balances(data.accounts, data.movements)[editing.id] ?? editing.opening_balance : null;
  return <AccountForm account={editing} currentBalance={current} defaultCurrency={data.settings.currency} />;
}
