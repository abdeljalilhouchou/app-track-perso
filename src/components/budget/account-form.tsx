"use client";

import { useState, useTransition, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { BankCard, NetworkLogo } from "@/components/budget/bank-card";
import { deleteAccount, saveAccount } from "@/lib/actions/budget";
import { useOnline } from "@/lib/offline/outbox";
import {
  ACCOUNT_KINDS, CARD_NETWORKS, CARD_STYLES, CURRENCIES, DEFAULT_STYLE, MAX_NAME, parseBalance,
  type Account, type AccountKind, type CardNetwork, type CardStyle, type Currency,
} from "@/lib/budget";
import { Icon } from "@/components/ui/icon";

const round2 = (value: number) => Math.round(value * 100) / 100;
const asText = (value: number) => String(value).replace(".", ",");

/** Creates an account, or edits one (`account`). The balance typed is today's balance. */
export function AccountForm({ account, currentBalance, defaultCurrency }: { account: Account | null; currentBalance: number | null; defaultCurrency: Currency }) {
  const { t } = useLanguage();
  const a = (key: string, vars?: Record<string, string | number>) => t(`budget.account.${key}`, vars);
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const [name, setName] = useState(account?.name ?? "");
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? "current");
  const [currency, setCurrency] = useState<Currency>(account?.currency ?? defaultCurrency);
  const [balanceText, setBalanceText] = useState(currentBalance === null ? "" : asText(currentBalance));
  const [last4, setLast4] = useState(account?.last4 ?? "");
  const [style, setStyle] = useState<CardStyle>(account?.style ?? DEFAULT_STYLE.current);
  const [styleTouched, setStyleTouched] = useState(!!account);
  const [network, setNetwork] = useState<CardNetwork | null>(account?.network ?? null);
  const [pending, startTransition] = useTransition();

  const balance = parseBalance(balanceText);
  const preview: Account = {
    id: account?.id ?? "preview", name: name.trim() || t(`budget.kinds.${kind}`), kind, currency, opening_balance: balance ?? 0,
    last4: /^\d{4}$/.test(last4) ? last4 : null, style, network: kind === "cash" ? null : network, position: 0, archived: false, created_at: "",
  };
  const valid = name.trim().length > 0 && balance !== null && (last4 === "" || /^\d{4}$/.test(last4));

  const chooseKind = (next: AccountKind) => { setKind(next); if (!styleTouched) setStyle(DEFAULT_STYLE[next]); };

  const save = () => startTransition(async () => {
    if (balance === null) return;
    // The database keeps the starting balance: today's balance minus everything recorded since.
    const opening = account && currentBalance !== null ? round2(balance - (currentBalance - account.opening_balance)) : balance;
    try {
      const result = await saveAccount({ id: account?.id, name, kind, currency, opening, last4, style, network: kind === "cash" ? null : network });
      if (result.error) { toast.error(result.error === "schema" ? t("budget.schema") : a(result.error === "validation" ? "invalid" : "error")); return; }
      toast.success(a(account ? "savedEdit" : "saved"));
      router.push(account ? `/budget/compte/${account.id}` : "/budget");
    } catch {
      toast.error(a("error"));
    }
  });

  const remove = () => {
    if (!account || !window.confirm(a("removeConfirm", { name: account.name }))) return;
    startTransition(async () => {
      const result = await deleteAccount(account.id);
      if (result.error) { toast.error(a("error")); return; }
      toast.success(a("removed"));
      router.push("/budget");
    });
  };

  const label = "text-xs font-bold uppercase tracking-[.08em] text-foreground-muted";
  const input = "min-h-12 w-full rounded-2xl border border-border bg-surface px-4 text-base outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30";
  const pill = (active: boolean) => `min-h-11 rounded-2xl border px-3 text-sm font-semibold transition active:scale-[.97] ${active ? "border-accent bg-accent-soft text-foreground" : "border-border bg-surface text-foreground-muted"}`;

  return <div className="budget-page mx-auto max-w-xl space-y-6" data-budget-account-form>
    <div>
      <Link href={account ? `/budget/compte/${account.id}` : "/budget"} className="-ms-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent">
        <Icon name="caret-left" inline className="rtl:rotate-180" />{account ? account.name : t("budget.wallet")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{a(account ? "editTitle" : "newTitle")}</h1>
    </div>

    <div className="bk-in" aria-label={a("preview")} role="img" style={{ perspective: "900px" }}>
      <BankCard account={preview} balance={balance ?? 0} hidden={false} className="mx-auto max-w-[380px]" topAmount={false} />
    </div>

    <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); if (valid && online) save(); }}>
      <label className="block space-y-1.5"><span className={label}>{a("name")}</span>
        <input required maxLength={MAX_NAME} value={name} onChange={(event) => setName(event.target.value)} placeholder={a("namePlaceholder")} className={input} data-budget-name /></label>

      <fieldset className="space-y-1.5"><legend className={label}>{a("kind")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ACCOUNT_KINDS.map((item) => <button key={item} type="button" aria-pressed={kind === item} onClick={() => chooseKind(item)} className={pill(kind === item)} data-budget-kind-choice={item}>{t(`budget.kinds.${item}`)}</button>)}
        </div>
      </fieldset>

      <fieldset className="space-y-1.5"><legend className={label}>{a("currency")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {CURRENCIES.map((code) => <button key={code} type="button" aria-pressed={currency === code} disabled={!!account && account.currency !== code} onClick={() => setCurrency(code)} className={`${pill(currency === code)} disabled:opacity-40`}>{t(`budget.currencies.${code}`)}</button>)}
        </div>
      </fieldset>

      <label className="block space-y-1.5"><span className={label}>{a("opening")}</span>
        <input inputMode="decimal" value={balanceText} onChange={(event) => setBalanceText(event.target.value)} placeholder="0,00" aria-invalid={balance === null} aria-describedby="budget-opening-hint" className={`${input} text-lg font-bold`} data-budget-opening />
        <span id="budget-opening-hint" className="block text-xs text-foreground-muted">{a("openingHint")}</span></label>

      <label className="block space-y-1.5"><span className={label}>{a("last4")}</span>
        <input inputMode="numeric" maxLength={4} value={last4} onChange={(event) => setLast4(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="4821" aria-describedby="budget-last4-hint" className={`${input} bk-mono tracking-[.2em]`} data-budget-last4 />
        <span id="budget-last4-hint" className="block text-xs text-foreground-muted">{a("last4Hint")}</span></label>

      <fieldset className="space-y-2"><legend className={`${label} flex w-full items-baseline justify-between gap-2`}><span>{a("style")}</span><span className="text-xs font-semibold normal-case tracking-normal text-foreground-muted">{t(`budget.styles.${style}`)}</span></legend>
        <div className="grid grid-cols-6 gap-2">
          {CARD_STYLES.map((item, index) => <button key={item} type="button" aria-pressed={style === item} aria-label={t(`budget.styles.${item}`)} title={t(`budget.styles.${item}`)} onClick={() => { setStyle(item); setStyleTouched(true); }}
            className={`bk-${item} bk-swatch bk-pop-in aspect-[1.586] w-full rounded-lg transition ${style === item ? "ring-2 ring-accent ring-offset-2 ring-offset-background scale-[1.04]" : "opacity-85 hover:opacity-100"}`} style={{ ["--i" as string]: index } as CSSProperties} data-budget-style={item} />)}
        </div>
      </fieldset>

      {kind !== "cash" && <fieldset className="space-y-2"><legend className={label}>{a("network")}</legend>
        <div className="grid grid-cols-5 gap-2">
          <button type="button" aria-pressed={network === null} onClick={() => setNetwork(null)} className={`grid h-12 place-items-center rounded-xl border text-xs font-semibold transition ${network === null ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface text-foreground-muted"}`} data-budget-network="none">{a("networkNone")}</button>
          {CARD_NETWORKS.map((item) => <button key={item} type="button" aria-pressed={network === item} onClick={() => setNetwork(item)}
            className={`grid h-12 place-items-center rounded-xl border px-1.5 transition ${network === item ? "border-accent bg-accent-soft" : "border-border bg-surface"}`} data-budget-network={item}>
            <NetworkLogo network={item} className="h-6 max-w-full text-foreground" />
          </button>)}
        </div>
      </fieldset>}

      {!online && <p className="text-sm text-[#d97706]">{t("budget.offline")}</p>}
      <button type="submit" disabled={pending || !valid || !online} className="min-h-14 w-full rounded-[18px] bg-accent text-base font-extrabold text-on-accent transition active:scale-[.98] disabled:opacity-50" data-budget-account-save>
        {pending ? a("saving") : a(account ? "saveEdit" : "save")}
      </button>
      {account && <button type="button" onClick={remove} disabled={pending || !online} className="min-h-12 w-full rounded-2xl border border-border text-sm font-semibold text-[var(--bk-out)] disabled:opacity-50" data-budget-account-delete>{a("remove")}</button>}
    </form>
  </div>;
}
