import { useCallback, useTransition } from "react";
import { useActionToast } from "@/components/toast/use-action-toast";
import { isNetworkFailure } from "@/lib/offline/outbox";
import { useFriendText } from "./friend-text";

/** Runs a change and explains a refusal in words. `then` runs only when it worked. */
export function useFriendAction() {
  const { error } = useFriendText(), run = useActionToast(), [pending, startTransition] = useTransition();
  const act = useCallback(<T extends { error: string | null }>(call: () => Promise<T>, { success, then, failed }: { success?: string; then?: (result: T) => void; failed?: () => void } = {}) => {
    startTransition(async () => {
      const result = await run(async () => {
        try {
          if (!navigator.onLine) return { error: error("offline") } as T;
          const answer = await call();
          return answer.error ? { ...answer, error: error(answer.error) } : answer;
        } catch (problem) { return { error: error(isNetworkFailure(problem) ? "offline" : "generic") } as T; }
      }, { success });
      if (result && !result.error) then?.(result); else failed?.();
    });
  }, [error, run]);
  return { act, pending };
}
