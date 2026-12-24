"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { useActionToast } from "@/components/toast/use-action-toast";
import { waterLook } from "@/components/toast/water-look";
import { streakLine } from "@/components/habits/streak-line";
import { toggleHabitLog } from "@/lib/actions/habits";
import { addWater } from "@/lib/actions/nutrition";
import { localToday, queueable } from "@/lib/offline/outbox";
import { nextActions, type NextAction, type PendingHabit } from "@/lib/home";
import { orderedTiles } from "@/lib/onboarding";
import { useModulesOff } from "@/components/modules/modules-provider";
import { EmojiIcon, EmojiText, Icon, type IconName } from "@/components/ui/icon";
import { useOnboarding } from "@/components/onboarding/onboarding-root";

const card = "rounded-3xl border border-border bg-surface";
const formatL = (ml: number, locale: string) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ml / 1000)} L`;
const localeOf = (language: string) => (language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR");

// The reader's hour, not the server's: the server renders with midday, the phone then corrects it.
const subscribeHour = (callback: () => void) => {
  const timer = window.setInterval(callback, 60_000);
  return () => window.clearInterval(timer);
};
const useHour = () => useSyncExternalStore(subscribeHour, () => new Date().getHours(), () => 12);

export type DayBar = { key: "habits" | "meals" | "water" | "mood"; share: number; value: string; muted?: boolean };

export function NextActions({ today, habits, moodLogged, waterMl, waterGoal, mealsLogged, sportDone, sportGoal, isoWeekday }: {
  today: string;
  habits: PendingHabit[];
  moodLogged: boolean;
  waterMl: number;
  waterGoal: number;
  mealsLogged: number;
  sportDone: number;
  sportGoal: number;
  isoWeekday: number;
}) {
  const { t, language } = useLanguage();
  const run = useActionToast();
  const [pending, startTransition] = useTransition();
  const hour = useHour();
  const off = useModulesOff();
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const [extraWater, setExtraWater] = useState(0);
  const water = waterMl + extraWater;
  const actions = nextActions({ hour, isoWeekday, habits: habits.filter((habit) => !doneIds.includes(habit.id)), moodLogged, waterMl: water, waterGoal, mealsLogged, sportDone, sportGoal, off });
  const locale = localeOf(language);

  const checkHabit = (habit: PendingHabit) => {
    setDoneIds((ids) => [...ids, habit.id]);
    startTransition(async () => {
      const result = await run(queueable({ kind: "habit", habitId: habit.id, date: today }, () => toggleHabitLog(habit.id, today)), {
        success: habit.name,
        look: { emoji: habit.icon, color: habit.color, detail: habit.weekly ? t("toast.habit.done") : streakLine(t, habit.streak + 1, false) },
        undo: { run: async () => { const back = await toggleHabitLog(habit.id, today); if (!back.error) setDoneIds((ids) => ids.filter((id) => id !== habit.id)); return back; } },
      });
      if (!result || result.error) setDoneIds((ids) => ids.filter((id) => id !== habit.id));
    });
  };
  const drink = () => {
    setExtraWater((ml) => ml + 250);
    startTransition(async () => {
      const result = await run(queueable({ kind: "water", date: today, ml: 250 }, () => addWater(250)), {
        success: t("home.todo.waterAdded"),
        look: waterLook(t, locale, water, water + 250, waterGoal),
        undo: { run: async () => { const back = await addWater(-250); if (!back.error) setExtraWater((ml) => ml - 250); return back; } },
      });
      if (!result || result.error) setExtraWater((ml) => ml - 250);
    });
  };

  const row = (action: NextAction) => {
    const button = "inline-flex min-h-10 shrink-0 items-center rounded-full border border-border px-4 text-sm font-semibold";
    if (action.type === "habit") {
      const { habit } = action;
      return (
        <Row key={`h-${habit.id}`} icon={habit.icon} tint={habit.color} title={habit.name} hint={`${t("home.todo.habitHint", { moment: t(`home.moments.${habit.moment}`) })}${habit.streak > 1 ? ` · ${t("home.todo.streak", { count: habit.streak })}` : ""}`}>
          {habit.kind === "check"
            ? <button type="button" disabled={pending} onClick={() => checkHabit(habit)} className={button} data-home-habit-done={habit.id}>{t("home.todo.done")}</button>
            : <Link href="/habits" className={button}>{t("home.todo.open")}</Link>}
        </Row>
      );
    }
    if (action.type === "mood") return <Row key="mood" icon="🙂" tint="var(--mood)" title={t("home.todo.moodTitle")} hint={t("home.todo.moodHint")}><Link href="/humeur#checkin" className={button}>{t("home.todo.moodCta")}</Link></Row>;
    if (action.type === "water") return <Row key="water" icon="💧" tint="var(--water)" title={t("home.todo.waterTitle", { ml: new Intl.NumberFormat(locale).format(action.missingMl) })} hint={t("home.todo.waterHint", { current: formatL(water, locale), goal: formatL(waterGoal, locale) })}><button type="button" disabled={pending} onClick={drink} className="inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-bold" style={{ background: "var(--water)", color: "#0b0b10" }} data-home-water>{t("home.todo.waterCta")}</button></Row>;
    if (action.type === "meals") return <Row key="meals" icon="🍽️" tint="var(--nutrition)" title={t("home.todo.mealsTitle")} hint={t("home.todo.mealsHint")}><Link href="/nutrition" className={button}>{t("home.todo.mealsCta")}</Link></Row>;
    return <Row key="sport" icon="🏃" tint="var(--sport)" title={t("home.todo.sportTitle", { count: action.missing })} hint={t("home.todo.sportHint", { done: sportDone, goal: sportGoal })}><Link href="/sport" className={button}>{t("home.todo.sportCta")}</Link></Row>;
  };

  return (
    <section aria-labelledby="home-todo" className="space-y-2.5" data-home-todo>
      <h2 id="home-todo" className="font-semibold">{t("home.todo.title")}</h2>
      {actions.length ? <ul className={`${card} divide-y divide-border`}>{actions.map(row)}</ul> : <p className={`${card} p-4 text-sm text-foreground-muted`}><EmojiText>{t("home.todo.allDone")}</EmojiText></p>}
    </section>
  );
}

function Row({ icon, tint, title, hint, children }: { icon: string; tint: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3" data-home-action>
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: `color-mix(in srgb, ${tint} 16%, var(--surface))` }}><EmojiIcon emoji={icon} color={tint} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title}</p>
        <p className="truncate text-xs text-foreground-muted">{hint}</p>
      </div>
      {children}
    </li>
  );
}

// A module's colour, softened for a background or deepened enough to read as text.
const tint = (v: string, share = 13) => `color-mix(in srgb, var(${v}) ${share}%, transparent)`;
const ink = (v: string) => `color-mix(in srgb, var(${v}) 78%, var(--foreground))`;
const halo = (v: string) => ({ backgroundImage: `linear-gradient(160deg, ${tint(v, 17)}, transparent 58%)` });

export function QuickActions() {
  const { t } = useLanguage();
  const run = useActionToast();
  const [pending, startTransition] = useTransition();
  const off = useModulesOff();
  const meals = !off.includes("nutrition");
  const icon = (name: IconName) => <Icon name={name} size={22} />;
  const wide = "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[18px] text-sm font-extrabold transition active:scale-[.98]";
  const round = "grid h-12 w-12 shrink-0 place-items-center rounded-[18px] transition active:scale-95 disabled:opacity-60";
  const colors = (v: string) => ({ background: tint(v), color: ink(v) });
  return (
    <section aria-label={t("home.quick.label")} className="flex gap-2 rounded-3xl border border-border bg-surface p-1.5" data-home-quick>
      {meals && <Link href="/nutrition" className={wide} style={colors("--nutrition")}>{icon("fork-knife")}{t("home.quick.meal")}</Link>}
      {!off.includes("humeur") && <Link href="/humeur#checkin" className={round} style={colors("--mood")} aria-label={t("home.quick.mood")} title={t("home.quick.mood")}>{icon("smiley")}</Link>}
      {/* Without Meals, sport takes the wide place. */}
      <Link href="/sport" className={meals ? round : wide} style={colors("--sport")} aria-label={t("home.quick.sport")} title={t("home.quick.sport")}>{icon("barbell")}{!meals && t("home.quick.sport")}</Link>
      {meals && <button type="button" disabled={pending} onClick={() => startTransition(async () => void (await run(queueable({ kind: "water", date: localToday(), ml: 250 }, () => addWater(250)), { success: t("home.todo.waterAdded"), look: { icon: "drop", color: "var(--water)" }, undo: { run: () => addWater(-250) } })))} className={round} style={colors("--water")} aria-label={t("home.quick.water")} title={t("home.quick.water")}>{icon("drop")}</button>}
    </section>
  );
}

/** The colour of a mood score, as in the Journal: red for a hard day, gold for an excellent one. */
const MOOD_COLORS = ["#fb7185", "#fb923c", "#94a3b8", "#34d399", "#fbbf24"];

export type TilesData = {
  habits: { done: number; total: number; joker: boolean };
  meals: { kcal: number; goal: number | null; protein: number; proteinGoal: number | null; logged: number };
  sport: { done: number; goal: number; days: boolean[]; last: string | null };
  mood: { average: number | null; days: (number | null)[] };
};

export function ModuleTiles({ data }: { data: TilesData }) {
  const { t, language } = useLanguage();
  const off = useModulesOff();
  const number = (value: number) => new Intl.NumberFormat(localeOf(language), { maximumFractionDigits: 1 }).format(value);
  const tile = "flex min-w-0 flex-col gap-2.5 rounded-3xl border border-border bg-surface p-4 transition hover:bg-surface-muted";
  const locale = localeOf(language);
  // Monday first, as the week of the sport tile (1 January 2024 was a Monday).
  const weekday = (i: number) => new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)));
  const empty = "flex min-w-0 flex-col gap-2 rounded-3xl border border-dashed border-border p-4";
  const head = (label: string, v: string) => <span className="flex items-center justify-between text-xs font-extrabold" style={{ color: ink(v) }}>{label}<Icon name="caret-right" inline className="text-foreground-muted rtl:rotate-180" /></span>;
  const left = data.meals.goal ? data.meals.goal - data.meals.kcal : null;
  // The modules chosen in the welcome screens come first.
  const tiles = orderedTiles(["habits", "meals", "sport", "mood"] as const, useOnboarding()?.state.focus);
  const order = (tile: (typeof tiles)[number]) => tiles.indexOf(tile);
  return (
    <section aria-label={t("home.tiles.label")} className="grid grid-cols-2 gap-2.5" data-home-tiles>
      {data.habits.total ? (
        <Link href="/habits" className={tile} style={{ order: order("habits"), ...halo("--habit") }} data-home-tile="habits">
          {head(t("home.tiles.habits"), "--habit")}
          <span className="text-2xl font-bold tabular-nums">{data.habits.done}<span className="text-sm font-medium text-foreground-muted"> / {data.habits.total}</span></span>
          <span className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(data.habits.total, 8)}, minmax(0, 1fr))` }} aria-hidden>
            {Array.from({ length: Math.min(data.habits.total, 8) }, (_, i) => <span key={i} className="h-2 rounded-full" style={{ background: i < data.habits.done ? "var(--habit)" : tint("--habit", 20) }} />)}
          </span>
          {data.habits.joker && <span className="max-w-full self-start rounded-2xl px-2.5 py-1 text-[11px] font-extrabold leading-snug" style={{ background: tint("--habit", 15), color: ink("--habit") }}>{t("home.tiles.joker")}</span>}
        </Link>
      ) : (
        <Link href="/habits" className={empty} style={{ order: order("habits") }} data-home-tile="habits"><span className="text-xs text-foreground-muted">{t("home.tiles.habits")}</span><span className="text-sm font-semibold">{t("home.tiles.noHabits")}</span><span className="text-xs text-accent">{t("home.tiles.createFirst")} <Icon name="caret-right" inline className="rtl:rotate-180" /></span></Link>
      )}
      {off.includes("nutrition") ? null : data.meals.logged ? (
        <Link href="/nutrition" className={tile} style={{ order: order("meals"), ...halo("--nutrition") }} data-home-tile="meals">
          {head(t("home.tiles.meals"), "--nutrition")}
          <span className="text-2xl font-bold tabular-nums">{number(left !== null ? Math.abs(left) : data.meals.kcal)}<span className="text-sm font-medium text-foreground-muted"> kcal</span></span>
          <span className="flex flex-col gap-1.5" aria-hidden>
            <span className="h-2 overflow-hidden rounded-full" style={{ background: tint("--nutrition", 18) }}><span className="block h-full rounded-full" style={{ width: `${data.meals.goal ? Math.min(100, (data.meals.kcal / data.meals.goal) * 100) : 100}%`, background: left !== null && left < 0 ? "var(--danger)" : "var(--nutrition)" }} /></span>
            {data.meals.proteinGoal ? <span className="h-2 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, #ec4899 16%, transparent)" }}><span className="block h-full rounded-full bg-[#ec4899]" style={{ width: `${Math.min(100, (data.meals.protein / data.meals.proteinGoal) * 100)}%` }} /></span> : null}
          </span>
          <span className="truncate text-xs text-foreground-muted">{left === null ? t("home.tiles.kcalEaten") : left < 0 ? t("home.tiles.kcalOver") : t("home.tiles.kcalLeft")}{data.meals.proteinGoal ? ` · ${t("home.tiles.protein", { value: number(data.meals.protein), goal: data.meals.proteinGoal })}` : ""}</span>
        </Link>
      ) : (
        <Link href="/nutrition" className={empty} style={{ order: order("meals") }} data-home-tile="meals"><span className="text-xs text-foreground-muted">{t("home.tiles.meals")}</span><span className="text-sm font-semibold">{t("home.tiles.noMeals")}</span><span className="text-xs text-accent">{t("home.tiles.addMeal")} <Icon name="caret-right" inline className="rtl:rotate-180" /></span></Link>
      )}
      {data.sport.done || data.sport.last ? (
        <Link href="/sport" className={tile} style={{ order: order("sport"), ...halo("--sport") }} data-home-tile="sport">
          {head(t("home.tiles.sport"), "--sport")}
          <span className="text-2xl font-bold tabular-nums">{data.sport.done}<span className="text-sm font-medium text-foreground-muted"> / {data.sport.goal}</span></span>
          <span className="grid grid-cols-7 gap-0.5 text-center text-[9.5px] font-bold text-foreground-muted" aria-hidden>{data.sport.days.map((on, i) => <span key={i} className="flex flex-col items-center gap-1"><span className="h-3.5 w-3.5 rounded-full" style={{ background: on ? "var(--sport)" : tint("--sport", 16) }} />{weekday(i)}</span>)}</span>
          {data.sport.last && <span className="truncate text-xs text-foreground-muted">{t("home.tiles.lastSession", { name: data.sport.last })}</span>}
        </Link>
      ) : (
        <Link href="/sport" className={empty} style={{ order: order("sport") }} data-home-tile="sport"><span className="text-xs text-foreground-muted">{t("home.tiles.sport")}</span><span className="text-sm font-semibold">{t("home.tiles.noSport")}</span><span className="text-xs text-accent">{t("home.tiles.logSport")} <Icon name="caret-right" inline className="rtl:rotate-180" /></span></Link>
      )}
      {off.includes("humeur") ? null : data.mood.average !== null ? (
        <Link href="/humeur" className={tile} style={{ order: order("mood"), ...halo("--mood") }} data-home-tile="mood">
          {head(t("home.tiles.mood"), "--mood")}
          <span className="text-2xl font-bold tabular-nums">{number(data.mood.average)}<span className="text-sm font-medium text-foreground-muted"> / 5</span></span>
          <span className="grid h-8 grid-cols-7 items-end gap-1" aria-hidden>{data.mood.days.map((score, i) => <span key={i} className="rounded-md" style={{ height: `${score ? (score / 5) * 100 : 15}%`, background: score ? MOOD_COLORS[Math.min(5, Math.max(1, Math.round(score))) - 1] : tint("--mood", 16) }} />)}</span>
          <span className="truncate text-xs text-foreground-muted">{t("home.tiles.moodAverage")}</span>
        </Link>
      ) : (
        <Link href="/humeur#checkin" className={empty} style={{ order: order("mood") }} data-home-tile="mood"><span className="text-xs text-foreground-muted">{t("home.tiles.mood")}</span><span className="text-sm font-semibold">{t("home.tiles.noMood")}</span><span className="text-xs text-accent">{t("home.tiles.logMood")} <Icon name="caret-right" inline className="rtl:rotate-180" /></span></Link>
      )}
    </section>
  );
}

