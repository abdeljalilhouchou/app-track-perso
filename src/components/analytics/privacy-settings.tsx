"use client";

import { useState, useTransition } from "react";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { eraseMyAnalytics } from "@/lib/actions/privacy";
import { setConsent, stopAnalytics, useConsent } from "@/lib/analytics";
import { Icon, type IconName } from "@/components/ui/icon";

/** Profile › Settings › Privacy: the switch, what is and is not recorded, and erasing it all. */
export function PrivacySettings({ erasable }: { erasable: boolean }) {
  const { t } = useLanguage();
  const p = (key: string) => t(`privacy.${key}`);
  const toast = useToast();
  const consent = useConsent();
  const on = consent === "yes";
  const [erased, setErased] = useState(false);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    if (on) { setConsent("no"); stopAnalytics(); } else setConsent("yes");
  };
  const erase = () => {
    if (!window.confirm(p("eraseConfirm"))) return;
    startTransition(async () => {
      const result = await eraseMyAnalytics();
      if (result.error) { toast.error(p("eraseError")); return; }
      setErased(true);
      toast.success(p("eraseDone"));
    });
  };

  const item = (mark: IconName, color: string, text: string) => <li key={text} className="flex gap-2"><Icon name={mark} color={color} className="mt-[3px]" />{text}</li>;
  return (
    <div className="space-y-3" data-privacy-settings>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{p("setting")}</p>
          <p className="mt-0.5 text-xs text-foreground-muted" data-privacy-state>{on ? p("on") : p("off")}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={p("setting")} onClick={toggle} disabled={consent === "pending"}
          className={`flex h-8 w-[52px] shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "justify-end bg-accent" : "justify-start bg-[color-mix(in_srgb,var(--foreground)_18%,transparent)]"}`} data-privacy-switch>
          <span className="h-[26px] w-[26px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.3)]" />
        </button>
      </div>
      <div className="space-y-2 border-t border-border pt-3 text-[13px]">
        <p className="font-bold">{p("notedTitle")}</p>
        <ul className="space-y-1.5">{[0, 1, 2].map((i) => item("check", "var(--success)", t(`privacy.noted.${i}`)))}</ul>
        <p className="pt-1 font-bold">{p("neverTitle")}</p>
        <ul className="space-y-1.5">{[0, 1, 2, 3].map((i) => item("x", "var(--nutrition)", t(`privacy.never.${i}`)))}</ul>
      </div>
      {erasable && <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
        <div>
          <p className="text-sm font-semibold">{p("erase")}</p>
          <p className="text-xs text-foreground-muted">{p("eraseHint")}</p>
        </div>
        <button type="button" onClick={erase} disabled={pending || erased} className="min-h-10 shrink-0 rounded-xl border border-danger/45 px-3.5 text-[13px] font-bold text-danger disabled:opacity-60" data-privacy-erase>
          {erased ? p("erased") : p("eraseButton")}
        </button>
      </div>}
      <p className="text-xs leading-relaxed text-foreground-muted">{p("footer")}</p>
    </div>
  );
}
