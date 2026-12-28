"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { isCoreModule, MENU_MODULES, parseModulesOff, readModulesOrder, withModule } from "@/lib/modules";

function modulesFail(error: { message: string; code?: string }): ActionResult {
  const missing = error.code === "42703" || error.code === "PGRST204" || error.message.toLowerCase().includes("schema cache");
  return fail(missing ? "schema" : "generic");
}

/** Profile > My modules: Meals, Mood, Sleep or Weekly review on or off. Off hides it; the data stays. */
export async function setModuleEnabled(module: unknown, enabled: unknown): Promise<ActionResult> {
  if (!isCoreModule(module) || typeof enabled !== "boolean") return fail("validation");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const { data, error: readError } = await supabase.from("profiles").select("modules_off").eq("id", user.id).single();
  if (readError) return modulesFail(readError);
  const { error } = await supabase.from("profiles").update({ modules_off: withModule(parseModulesOff(data.modules_off), module, enabled) }).eq("id", user.id);
  if (error) return modulesFail(error);
  revalidatePath("/", "layout");
  return ok;
}

/**
 * The order of the modules in the menus. Nothing is refreshed: the menu already shows it, and it is
 * read again with the next page loaded from the server.
 */
export async function setModulesOrder(order: unknown): Promise<ActionResult> {
  if (!Array.isArray(order) || order.length !== MENU_MODULES.length || readModulesOrder(order).join() !== order.join()) return fail("validation");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("auth");
  const { error } = await supabase.from("profiles").update({ modules_order: readModulesOrder(order) }).eq("id", user.id);
  return error ? modulesFail(error) : ok;
}
