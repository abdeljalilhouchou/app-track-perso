import { useCallback, useTransition } from "react";
import { useActionToast } from "@/components/toast/use-action-toast";
import { isNetworkFailure } from "@/lib/offline/outbox";
import type { Goal } from "@/lib/goals";
import { COLOR_OF, useGoalText } from "./goal-text";

type Outcome = { error: string | null };

/** Runs a change on a goal: says what happened in the goal's colour, offers to undo it, and explains a refusal. */
export function useGoalAction() {
  const f = useGoalText(), run = useActionToast(), [pending, startTransition] = useTransition();
  const act = useCallback((goal: Pick<Goal, "color" | "icon"> | null, call: () => Promise<Outcome>, { success, undo, then }: { success?: string; undo?: () => Promise<Outcome>; then?: () => void } = {}) => {
    const spoken = (job: () => Promise<Outcome>) => async () => {
      try {
        if (!navigator.onLine) return { error: f.error("offline") };
        const result = await job();
        return result.error ? { error: f.error(result.error) } : { error: null };
      } catch (error) { return { error: f.error(isNetworkFailure(error) ? "offline" : "generic") }; }
    };
    startTransition(async () => {
      const result = await run(spoken(call), {
        success, look: goal ? { icon: goal.icon, color: COLOR_OF[goal.color] } : undefined,
        undo: undo ? { label: f.g("toast.undo"), run: spoken(undo) } : undefined,
      });
      if (result && !result.error) then?.();
    });
  }, [f, run]);
  return { act, pending };
}
