"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { useActionToast } from "@/components/toast/use-action-toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { mergeHabits, resumeHabit } from "@/lib/actions/habits";
import { SUGGESTED_HABITS, categorySlug, type HabitIdea } from "@/lib/habit-categories";
import type { Habit } from "@/types/database";
import { EmojiIcon, Icon } from "@/components/ui/icon";

/** Ideas to start from, paused habits to resume, and how automatic check-ins work. */
export function HabitsManage({ habits, paused, today, restingCount, onIdea }: { habits: Habit[]; paused: Habit[]; today: string; restingCount: number | null; onIdea: (idea: HabitIdea) => void }) {
  const { t } = useLanguage();
  const run = useActionToast();
  const [pending, startTransition] = useTransition();
  const m = (key: string, vars?: Record<string, string | number>) => t(`habits.v2.manage.${key}`, vars);
  const names = new Set([...habits, ...paused].map((habit) => habit.name.toLowerCase()));
  const ideas = SUGGESTED_HABITS.filter((idea) => !names.has(t(`habits.suggestedItems.${idea.key}`).toLowerCase()) && !names.has(idea.name.toLowerCase()));
  const [merging, setMerging] = useState<{ source: Habit; target: Habit } | null>(null);
  const activeByName = new Map(habits.map((habit) => [habit.name.trim().toLowerCase(), habit]));
  const daysSince = (iso: string | null) => (iso ? Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(iso)) / 86_400_000)) : null);

  return (
    <div className="space-y-6" data-habits-manage>
      <p className="text-sm text-foreground-muted">{m("summary", { active: habits.length, paused: paused.length })}</p>

      <Link href="/habits/jours-off" className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 transition hover:bg-surface-muted" data-days-off-link>
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px]" style={{ background: "color-mix(in srgb, var(--habit) 18%, var(--surface))" }}><Icon name="calendar-dots" size={22} color="var(--habit)" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("daysOff.open")}</span>
          <span className="block text-sm text-foreground-muted">{restingCount ? t(`daysOff.openCount.${restingCount === 1 ? "one" : "many"}`, { count: restingCount }) : t("daysOff.openHint")}</span>
        </span>
        <Icon name="caret-right" inline className="shrink-0 text-foreground-muted rtl:rotate-180" />
      </Link>

      {ideas.length > 0 && (
        <section aria-labelledby="habits-ideas" className="space-y-3">
          <div>
            <h2 id="habits-ideas" className="font-semibold">{m("ideasTitle")}</h2>
            <p className="mt-1 text-sm text-foreground-muted">{m("ideasHint")}</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {ideas.map((idea) => (
              <button key={idea.key} type="button" onClick={() => onIdea(idea)} className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-surface p-3.5 text-start transition hover:bg-surface-muted" data-habit-idea-card={idea.key}>
                <span aria-hidden className="text-2xl"><EmojiIcon emoji={idea.icon} color={idea.color} /></span>
                <span className="text-sm font-semibold">{t(`habits.suggestedItems.${idea.key}`)}</span>
                <span className="text-xs text-foreground-muted">
                  {t(`habits.categories.${categorySlug(idea.category)}`)} · {idea.kind ? t(`habits.v2.sheet.types.${idea.kind}.title`) : idea.weekly ? t("habits.v2.sheet.timesPerWeek", { count: idea.weekly }) : t("habits.v2.sheet.daily.title")}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="habits-paused" className="space-y-3">
        <h2 id="habits-paused" className="font-semibold">{m("pausedTitle", { count: paused.length })}</h2>
        {paused.length ? (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {paused.map((habit) => {
              const days = daysSince(habit.paused_at);
              const twin = activeByName.get(habit.name.trim().toLowerCase());
              return (
                <li key={habit.id} className="flex items-center gap-3 p-3.5" data-habit-paused={habit.name}>
                  <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-xl opacity-70"><EmojiIcon emoji={habit.icon} color={habit.color} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground-muted">{habit.name}</p>
                    {days !== null && <p className="text-xs text-foreground-muted">{m("pausedSince", { days })}</p>}
                    {twin && <p className="text-xs" style={{ color: "var(--warning, var(--habit))" }}>{m("duplicate")}</p>}
                  </div>
                  {twin ? (
                    <button type="button" disabled={pending} onClick={() => setMerging({ source: habit, target: twin })} className="min-h-10 rounded-xl border border-border px-3 text-sm font-semibold" style={{ color: "var(--habit)" }} data-habit-merge>
                      {m("merge")}
                    </button>
                  ) : <button type="button" disabled={pending} onClick={() => startTransition(async () => void (await run(() => resumeHabit(habit.id), { success: t("habits.paused.resumeSuccess", { name: habit.name }) })))} className="min-h-10 rounded-xl border border-border px-3 text-sm font-semibold" style={{ color: "var(--habit)" }}>
                    {m("resume")}
                  </button>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-foreground-muted">{m("noPaused")}</p>
        )}
      </section>

      <ConfirmDialog
        open={!!merging}
        title={m("mergeTitle", { name: merging?.target.name ?? "" })}
        message={m("mergeMessage")}
        confirmLabel={m("merge")}
        cancelLabel={t("common.cancel")}
        danger={false}
        onCancel={() => setMerging(null)}
        onConfirm={() => {
          const pair = merging;
          setMerging(null);
          if (pair) startTransition(async () => void (await run(() => mergeHabits(pair.source.id, pair.target.id), { success: m("mergeSuccess", { name: pair.target.name }) })));
        }}
      />

      <p className="flex gap-3 rounded-3xl p-4 text-sm leading-relaxed" style={{ background: "color-mix(in srgb, var(--sport) 12%, var(--surface))" }}>
        <Icon name="link" size={22} color="var(--sport)" className="mt-0.5 shrink-0" />
        {m("autoInfo")}
      </p>
    </div>
  );
}
