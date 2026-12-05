import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { AccountView } from "@/components/budget/account-view";
import { BudgetSchema } from "@/components/budget/budget-schema";
import { MovementEditor } from "@/components/budget/movement-editor";

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const [t, data, { id }] = await Promise.all([getT(), loadBudget(), params]);
  if (data.state === "schema") return <BudgetSchema title={t("budget.title")} text={t("budget.schema")} />;
  const account = data.accounts.find((item) => item.id === id) ?? null;
  return <MovementEditor accounts={data.accounts} movements={data.movements} settings={data.settings} plan={data.plan}>
    <AccountView account={account} accounts={data.accounts} movements={data.movements} settings={data.settings} plan={data.plan} serverToday={format(new Date(), "yyyy-MM-dd")} />
  </MovementEditor>;
}
