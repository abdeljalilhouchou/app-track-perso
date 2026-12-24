"use client";

import { useCallback } from "react";
import { useToast, type ToastOptions } from "@/components/toast/toast-provider";
import { useT } from "@/components/language-provider";

type Outcome = { error: string | null; notice?: string; queued?: boolean } | void | undefined;

type Messages<T> = {
  /** Shown when the action succeeds. Omit to stay silent on success. */
  success?: string | ((result: T) => string);
  /** Title shown on failure (the server's reason is used as the message). */
  failure?: string;
  /** Adds an "Undo" button to the success toast; a failed undo says so. */
  undo?: { label?: string; run: () => Promise<Outcome> };
  /** How the success looks: second line, icon, colour, ring. */
  look?: Pick<ToastOptions, "detail" | "icon" | "emoji" | "color" | "ring">;
};

/**
 * Runs a server action and turns its outcome into a toast: green on success,
 * red with the reason on failure (returned error or thrown exception).
 */
export function useActionToast() {
  const toast = useToast();
  const t = useT();

  return useCallback(
    async function run<T extends Outcome>(fn: () => Promise<T>, messages: Messages<T> = {}): Promise<T | null> {
      try {
        const result = await fn();
        const error = result && typeof result === "object" ? result.error : null;

        if (error) {
          toast.error(error, { title: messages.failure ?? t("toast.failed") });
          return result;
        }

        // Kept on the phone for later (no network): say so instead of the usual success.
        if (result && typeof result === "object" && result.queued) {
          toast.info(t("offline.queued"), { icon: "wifi-slash" });
          return result;
        }

        if (messages.success) {
          const text = typeof messages.success === "function" ? messages.success(result) : messages.success;
          const undo = messages.undo;
          toast.success(text, { ...messages.look, ...(undo ? { action: { label: undo.label ?? t("toast.undo"), onClick: () => run(undo.run) } } : {}) });
        }

        const notice = result && typeof result === "object" ? result.notice : undefined;
        if (notice) toast.info(notice);

        return result;
      } catch (e) {
        toast.error(e instanceof Error && e.message ? e.message : t("toast.unexpected"), {
          title: messages.failure ?? t("toast.failed"),
        });
        return null;
      }
    },
    [toast, t]
  );
}
