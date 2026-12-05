"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useToast } from "@/components/toast/toast-provider";
import { Amount, useHiddenAmounts } from "@/components/budget/bank-card";
import { Odometer } from "@/components/budget/wallet-view";
import { CategoryIcon } from "@/components/budget/category-ui";
import { CountUp, useMonthLabel } from "@/components/budget/plan-ui";
import { useLocalToday } from "@/lib/offline/outbox";
import { formatMoney, type Account, type BudgetSettings, type Movement } from "@/lib/budget";
import { shiftMonth } from "@/lib/budget-plan";
import { monthRecap, recapShareText } from "@/lib/budget-more";

type Slide = "saved" | "where" | "numbers" | "end";
const GLOW: Record<Slide, [string, string]> = { saved: ["#34d399", "#818cf8"], where: ["#a78bfa", "#f59e0b"], numbers: ["#38bdf8", "#34d399"], end: ["#818cf8", "#e879f9"] };
const RANK_COLOR = ["#fcd34d", "#e5e7eb", "#fdba74"];

/** The month told as full-screen stories: what was put aside, where the money went, the numbers, then the new month. */
export function RecapView({ settings, accounts, movements, month: chosen, serverToday }: { settings: BudgetSettings; accounts: Account[]; movements: Movement[]; month: string | null; serverToday: string }) {
  const { t, language } = useLanguage();
  const r = (key: string, vars?: Record<string, string | number>) => t(`budgetMore.recap.${key}`, vars);
  const toast = useToast();
  const router = useRouter();
  const [hidden] = useHiddenAmounts();
  const today = useLocalToday() || serverToday;
  const month = chosen ?? shiftMonth(today.slice(0, 7), -1);
  const label = useMonthLabel();
  const recap = useMemo(() => monthRecap(movements, accounts, month, settings.currency, settings.rates), [movements, accounts, month, settings]);
  const slides: Slide[] = recap.hasData ? (recap.top.length ? ["saved", "where", "numbers", "end"] : ["saved", "numbers", "end"]) : ["end"];
  const [index, setIndex] = useState(0);
  const slide = slides[Math.min(index, slides.length - 1)];
  const last = index >= slides.length - 1;
  const closeRef = useRef<HTMLAnchorElement>(null);
  const monthName = label.short(month);
  const previousName = label.short(shiftMonth(month, -1));
  const nextMonth = shiftMonth(month, 1);
  const money = (value: number) => formatMoney(value, settings.currency, language, { decimals: false });
  const categoryName = (category: string) => t(`budget.categories.${category}`);

  useEffect(() => {
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const go = (step: number) => setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + step)));
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Escape") router.push("/budget");
    const forward = document.documentElement.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    if (event.key === forward) go(1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") go(-1);
  };
  const share = async () => {
    const text = recapShareText(recap, { title: r("shareTitle", { month: label.long(month) }), rate: (rate) => r("shareRate", { rate }), top: (names) => r("shareTop", { names }), footer: r("shareFooter") }, categoryName);
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast.success(r("shared"));
    } catch (error) { if ((error as Error)?.name !== "AbortError") toast.error(t("budgetMore.error")); }
  };

  const first = recap.top[0];
  const moved = recap.top.slice(1).find((item) => item.change !== null && item.change !== 0) ?? (first?.change ? first : undefined);
  const rate = recap.rate ?? 0;
  const R = 84, C = 2 * Math.PI * R;
  const [glow, glow2] = GLOW[slide];
  const savedKind = recap.saved > 0 && recap.saved !== Math.max(0, recap.kept) ? "savedIntro" : recap.kept > 0 ? "keptIntro" : "savedIntro";

  return <div role="dialog" aria-modal="true" aria-label={r("title", { month: label.long(month) })} onKeyDown={keys} className="bk-recap" style={{ ["--glow" as string]: glow, ["--glow2" as string]: glow2 } as CSSProperties} data-budget-recap={slide}>
    <span aria-hidden className="bk-recap-aurora" />
    <div className="absolute inset-x-4 top-[max(16px,env(safe-area-inset-top))] z-[3]">
      <div className="grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${slides.length}, minmax(0, 1fr))` }} aria-hidden>
        {slides.map((item, i) => <span key={item} className="h-[3px] overflow-hidden rounded-[3px] bg-white/25">{i <= index && <span key={`${item}-${index}`} className={`block h-full bg-white ${i === index ? "bk-story-fill" : ""}`} />}</span>)}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="flex items-center gap-1">
          <Link href={`/budget/bilan?m=${shiftMonth(month, -1)}`} aria-label={r("previous")} className="-ms-2 grid h-9 w-9 place-items-center rounded-full text-white/70" data-budget-recap-prev-month>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M15 5l-7 7 7 7" /></svg>
          </Link>
          <h1 className="text-[13px] font-bold text-white/85">{r("title", { month: label.long(month) })}</h1>
          {nextMonth < today.slice(0, 7) && <Link href={`/budget/bilan?m=${nextMonth}`} aria-label={r("next")} className="grid h-9 w-9 place-items-center rounded-full text-white/70">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180"><path d="M9 5l7 7-7 7" /></svg>
          </Link>}
        </span>
        <Link ref={closeRef} href="/budget" aria-label={t("budgetMore.close")} className="-me-3 grid h-11 w-11 place-items-center rounded-full text-white" data-budget-recap-close>
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </Link>
      </div>
    </div>

    <section key={slide} className="review-story-slide" aria-live="polite">
      {slide === "saved" && <div className="flex flex-1 flex-col">
        <p className="story-rise text-[16px] text-white/80">{r(savedKind, { month: monthName })}</p>
        <Amount hidden={hidden} className="story-rise mt-1 flex items-baseline gap-2 whitespace-nowrap">
          <span className="text-[60px] font-black leading-none tracking-tight"><Odometer text={formatMoney(savedKind === "keptIntro" ? recap.kept : recap.saved, settings.currency, language, { decimals: false, symbol: false })} /></span>
          <span className="text-xl font-extrabold text-[#6ee7b7]">{settings.currency}</span>
        </Amount>
        {recap.rate !== null && <div className="story-pop relative mx-auto mt-9 grid h-[200px] w-[200px] place-items-center">
          <svg width="200" height="200" viewBox="0 0 200 200" className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx="100" cy="100" r={R} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="16" />
            <circle className="bk-ring-fill" cx="100" cy="100" r={R} fill="none" stroke="#34d399" strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(Math.min(100, Math.max(0, rate)) / 100) * C} ${C}`} style={{ ["--len" as string]: C, filter: "drop-shadow(0 0 14px rgba(52,211,153,.6))" } as CSSProperties} />
          </svg>
          <span className="text-center"><span className="block text-[46px] font-black leading-none text-[#6ee7b7]"><CountUp value={Math.max(0, rate)} suffix=" %" /></span><span className="mt-1 block text-[13px] text-white/75">{r("ofIncome")}</span></span>
        </div>}
        <div className="story-rise3 mt-8 flex flex-wrap justify-center gap-2">
          {recap.previousSaved > 0 && recap.savedChange !== 0 && <Amount hidden={hidden} className={`rounded-full px-3 py-1.5 text-[13px] font-bold ${recap.savedChange > 0 ? "bg-[#34d399]/15 text-[#6ee7b7]" : "bg-[#fb7185]/15 text-[#fda4af]"}`}>
            {recap.savedChange > 0 ? "↑ " : "↓ "}{r("vsPrevious", { value: formatMoney(recap.savedChange, settings.currency, language, { decimals: false, sign: true, symbol: false }), month: previousName })}</Amount>}
          {recap.rank !== null && recap.rank <= 3 && (savedKind === "keptIntro" ? recap.kept : recap.saved) > 0 && <span className="rounded-full bg-white/10 px-3 py-1.5 text-[13px] font-bold" data-budget-recap-rank>{recap.rank === 1 ? r("rankFirst") : r("rank", { rank: recap.rank })}</span>}
        </div>
      </div>}

      {slide === "where" && first && <div className="flex flex-1 flex-col">
        <p className="story-rise text-[16px] text-white/80">{r("whereIntro")}</p>
        <h2 className="story-rise mt-2 text-[34px] font-black leading-[1.08]">{r("whereTitle", { first: categoryName(first.category) })}{moved && moved !== first ? <>,<br />{r((moved.change ?? 0) < 0 ? "whereDown" : "whereUp", { name: categoryName(moved.category) })}</> : null}.</h2>
        <ol className="story-rise2 mt-7 space-y-4">
          {recap.top.map((item, i) => <li key={item.category} className="flex items-center gap-3.5" data-budget-recap-top={item.category}>
            <span className="w-5 text-center text-[22px] font-black" style={{ color: RANK_COLOR[i] }}>{i + 1}</span>
            <CategoryIcon category={item.category} size={44} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2"><span className="truncate text-[15.5px] font-bold">{categoryName(item.category)}</span><Amount hidden={hidden} className="shrink-0 text-[14.5px] font-extrabold">{money(item.amount)}</Amount></span>
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/10" aria-hidden><span className="bk-grow block h-full rounded-full" style={{ ["--i" as string]: i, width: `${Math.max(6, (item.amount / first.amount) * 100)}%`, background: ["#a78bfa", "#f59e0b", "#fb7185"][i] } as CSSProperties} /></span>
              {item.change !== null && item.change !== 0 && <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${item.change < 0 ? "bg-[#34d399]/15 text-[#6ee7b7]" : "bg-[#fb7185]/15 text-[#fda4af]"}`}>
                {r("change", { change: item.change < 0 ? `−${Math.abs(item.change)}` : `+${item.change}`, month: previousName })}{item.change < 0 ? ` · ${r("bravo")}` : ""}</span>}
            </span>
          </li>)}
        </ol>
        {recap.calmest && <p className="story-rise3 mt-7 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.06] p-4 text-[14px] leading-snug">
          <span className="mt-0.5 text-[#fcd34d]" aria-hidden>✺</span>
          <Amount hidden={hidden}>{r("calm", { weekday: r(`weekdays.${recap.calmest.weekday}`), value: money(recap.calmest.average) })}</Amount>
        </p>}
      </div>}

      {slide === "numbers" && <div className="flex flex-1 flex-col">
        <p className="story-rise text-[16px] text-white/80">{r("numbersIntro")}</p>
        <div className="story-rise2 mt-6 grid grid-cols-2 gap-2.5">
          {([["received", recap.income, "#34d399"], ["spent", recap.expense, "#fb7185"]] as const).map(([key, value, color]) => <div key={key} className="rounded-[20px] p-4" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 30%, transparent)` }}>
            <span className="block text-xs text-white/75">{r(key)}</span>
            <Amount hidden={hidden} className="mt-1.5 block text-[24px] font-black" style={{ color }}>{money(value)}</Amount>
          </div>)}
        </div>
        <div className="story-rise3 mt-3 rounded-[20px] border border-white/10 bg-white/[.06] p-4">
          <span className="block text-xs text-white/75">{r("keptIntro", { month: monthName })}</span>
          <Amount hidden={hidden} className={`mt-1 block text-[34px] font-black ${recap.kept >= 0 ? "text-white" : "text-[#fda4af]"}`}>{formatMoney(recap.kept, settings.currency, language, { decimals: false, sign: true })}</Amount>
          <span className="mt-3 flex h-3 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <span className="bk-grow h-full bg-[#fb7185]" style={{ width: `${recap.income > 0 ? Math.min(100, (recap.expense / recap.income) * 100) : 100}%` }} />
          </span>
        </div>
        {recap.biggest && <div className="story-rise3 mt-3 flex items-center gap-3 rounded-[20px] border border-white/10 bg-white/[.06] p-4">
          <CategoryIcon category={recap.biggest.category} size={42} />
          <span className="min-w-0 flex-1"><span className="block text-xs text-white/70">{r("biggest")}</span><span className="block truncate text-[15px] font-bold">{recap.biggest.note || categoryName(recap.biggest.category)}</span></span>
          <Amount hidden={hidden} className="shrink-0 text-[15px] font-extrabold text-[#fda4af]">{money(-recap.biggest.amount)}</Amount>
        </div>}
      </div>}

      {slide === "end" && <div className="flex flex-1 flex-col">
        {recap.hasData ? <>
          <p className="story-rise text-[16px] text-white/80">{r("endIntro")}</p>
          <h2 className="story-rise mt-2 text-[38px] font-black leading-[1.05]">{r("endTitle", { month: label.long(nextMonth) })}</h2>
          <p className="story-rise2 mt-3 text-[16px] leading-normal text-white/80">{r("endText")}</p>
          <span className="story-pop mx-auto mt-10 grid h-32 w-32 place-items-center rounded-[36px] bg-[linear-gradient(135deg,#818cf8,#4338ca)] shadow-[0_30px_60px_-20px_rgba(99,102,241,.9)]" aria-hidden>
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8-5-3.6-5 3.6 1.9-5.8L4 8.8h6.1z" /></svg>
          </span>
        </> : <>
          <h2 className="story-rise mt-6 text-[30px] font-black leading-tight" data-budget-recap-empty>{r("empty", { month: monthName })}</h2>
          <p className="story-rise2 mt-3 text-[16px] text-white/75">{r("emptyHint")}</p>
        </>}
        <div className="flex-1" />
        <div className="story-rise3 relative z-[4] grid grid-cols-2 gap-2.5">
          <button type="button" onClick={share} disabled={!recap.hasData} className="bk-press flex min-h-14 items-center justify-center gap-2 rounded-[18px] bg-white/10 px-3 text-start text-[14px] font-extrabold disabled:opacity-40" data-budget-recap-share>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg>
            <span className="flex flex-col leading-tight">{r("share")}<small className="text-[11px] font-semibold text-white/65">{r("shareHint")}</small></span>
          </button>
          <Link href={`/budget/mois?m=${month}`} className="bk-press grid min-h-14 place-items-center rounded-[18px] bg-[#ededf2] px-2 text-center text-[14px] font-extrabold text-[#0a0a12]" data-budget-recap-month>{r("seeMonth", { month: monthName })}</Link>
        </div>
      </div>}
    </section>

    {!last && <>
      <button type="button" aria-label={r("previous")} onClick={() => go(-1)} className="absolute bottom-0 start-0 top-24 z-[2] w-[35%] cursor-default" data-budget-recap-back />
      <button type="button" aria-label={r("next")} onClick={() => go(1)} className="absolute bottom-0 end-0 top-24 z-[2] w-[65%] cursor-default" data-budget-recap-next />
      <p aria-hidden className="absolute inset-x-0 bottom-[max(24px,env(safe-area-inset-bottom))] z-[1] text-center text-xs text-white/60">{r("tapHint")}</p>
    </>}
    {last && index > 0 && <button type="button" aria-label={r("previous")} onClick={() => go(-1)} className="absolute start-0 top-24 z-[2] h-40 w-[30%] cursor-default" />}
  </div>;
}
