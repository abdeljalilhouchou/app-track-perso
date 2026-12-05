import { format } from "date-fns";
import { getT } from "@/lib/i18n/get-dictionary";
import { loadBudget } from "@/lib/budget-data";
import { StatsView } from "@/components/budget/stats-view";
import { STATS_VIEWS, type StatsView as View } from "@/lib/budget-stats";
import { BudgetSchema } from "@/components/budget/budget-schema";

export default async function BudgetStatsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [t, data, params] = await Promise.all([getT(), loadBudget(), searchParams]);
  if (data.state === "schema") return <BudgetSchema title={t("budget.stats.title")} text={t("budget.schema")} />;
  const view: View = typeof params.vue === "string" && (STATS_VIEWS as readonly string[]).includes(params.vue) ? params.vue as View : "month";
  const month = typeof params.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.m) ? params.m : null;
  return <StatsView settings={data.settings} accounts={data.accounts} movements={data.movements} view={view} month={month} serverToday={format(new Date(), "yyyy-MM-dd")} />;
}
