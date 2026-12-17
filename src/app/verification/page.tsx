"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { signOut } from "@/lib/actions/auth";
import { AuthError, AuthLayout, authField, authPrimary, authSecondary } from "@/components/auth/auth-layout";
import { useAuthT } from "@/lib/i18n/use-auth-t";

/**
 * Second step of sign-in for people who turned on two-factor authentication: the 6-digit code
 * of their authenticator app. The proxy sends every page here until the code is given.
 */
export default function VerificationPage() {
  const t = useAuthT();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const factorId = useRef<string | null>(null);

  useEffect(() => {
    void createClient().auth.mfa.listFactors().then(({ data }) => {
      factorId.current = data?.totp.find((factor) => factor.status === "verified")?.id ?? null;
      // No verified factor any more (turned off elsewhere): nothing to check.
      if (data && !factorId.current) window.location.replace("/dashboard");
    });
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!factorId.current || code.length !== 6) { setError(true); return; }
    setPending(true);
    setError(false);
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId: factorId.current, code });
    if (verifyError) { setPending(false); setError(true); setCode(""); return; }
    // A full load, so the proxy and the server read the upgraded session.
    window.location.replace("/dashboard");
  };

  return (
    <AuthLayout title={t("auth.mfa.title")} subtitle={t("auth.mfa.subtitle")}>
      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="mfa-code" className="text-sm font-medium">{t("auth.mfa.code")}</label>
          <input id="mfa-code" name="code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus dir="ltr"
            aria-invalid={error || undefined} aria-describedby={error ? "mfa-error" : undefined}
            className={`${authField} text-center text-2xl tracking-[.4em]`} placeholder="123456" />
        </div>
        {error && <AuthError id="mfa-error">{t("auth.mfa.invalid")}</AuthError>}
        <button type="submit" disabled={pending || code.length !== 6} className={authPrimary}>
          {pending ? t("auth.mfa.submitting") : t("auth.mfa.submit")}
        </button>
      </form>
      <form action={signOut} className="mt-4">
        <button type="submit" className={authSecondary}>{t("auth.mfa.signOut")}</button>
      </form>
    </AuthLayout>
  );
}
