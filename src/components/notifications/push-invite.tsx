"use client";

import { track } from "@/lib/analytics";
import { useEffect, useState, useTransition, type CSSProperties } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { savePushSubscription } from "@/lib/actions/notifications";
import { currentSubscription, deviceTimezone, pushSupport, subscribePush } from "@/lib/push-client";
import { Icon } from "@/components/ui/icon";

const DISMISS_KEY = "track-perso:push-invite";

function dismissed() {
  try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return true; }
}

/**
 * Shown once on the home page of an installed app that can receive notifications and has
 * not been asked yet. "Later" hides it for good; settings stay reachable from the profile.
 */
export function PushInvite() {
  const { t } = useLanguage();
  const n = (key: string) => t(`notify.invite.${key}`);
  const toast = useToast();
  const [show, setShow] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(async () => {
      if (dismissed() || pushSupport() !== "ok" || Notification.permission !== "default") return;
      const existing = await currentSubscription();
      if (alive && !existing) setShow(true);
    }, 600);
    return () => { alive = false; window.clearTimeout(timer); };
  }, []);

  const hide = () => {
    try { localStorage.setItem(DISMISS_KEY, "1"); } catch { /* private mode */ }
    setShow(false);
  };

  const enable = () => startTransition(async () => {
    const result = await subscribePush();
    if ("error" in result) {
      if (result.error === "denied") { toast.error(n("denied")); hide(); } else toast.error(t("notify.error"));
      return;
    }
    const saved = await savePushSubscription(result.subscription as never, deviceTimezone());
    if (saved.error) { toast.error(t(saved.error === "schema" ? "notify.schema" : "notify.error")); return; }
    toast.success(n("done"));
    track("push_enabled", { from: "invite" });
    hide();
  });

  if (!show) return null;
  return (
    <section className="hm-card p-4" style={{ "--c": "var(--accent)" } as CSSProperties} data-push-invite>
      <div className="flex items-start gap-3.5">
        <span className="hm-icon push-bell" aria-hidden><Icon name="bell" /></span>
        <div className="min-w-0 flex-1"><h2 className="font-semibold leading-tight">{n("title")}</h2><p className="mt-1 text-sm leading-snug text-foreground-muted">{n("body")}</p></div>
      </div>
      <div className="hm-acts !mt-3.5">
        <button type="button" onClick={enable} disabled={pending} className="hm-big text-[15px]" data-push-enable>{n("enable")}</button>
        <button type="button" onClick={hide} className="hm-alt flex-auto text-[15px]" data-push-later>{n("later")}</button>
      </div>
    </section>
  );
}
