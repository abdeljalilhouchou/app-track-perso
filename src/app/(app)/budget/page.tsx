import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { isMovementKind } from "@/lib/budget";
import { WalletView } from "@/components/budget/wallet-view";
import { BudgetSchema } from "@/components/budget/budget-schema";
import { MovementEditor } from "@/components/budget/movement-editor";

export default async function BudgetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, data, params] = await Promise.all([getT(), loadBudget(), searchParams]);
  if (data.state === "schema") return <BudgetSchema title={t("budget.title")} text={t("budget.schema")} />;
  const add = typeof params.add === "string" && isMovementKind(params.add) ? params.add : null;
  // The key opens the add sheet again when the + menu links here from the wallet itself.
  return <MovementEditor accounts={data.accounts} movements={data.movements} settings={data.settings} plan={data.plan}>
    <WalletView key={add ?? "wallet"} settings={data.settings} accounts={data.accounts} movements={data.movements} plan={data.plan} serverToday={format(new Date(), "yyyy-MM-dd")} initialAdd={add} />
  </MovementEditor>;
}
