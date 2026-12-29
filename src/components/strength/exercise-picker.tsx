"use client";

import { useState } from "react";
import { useT } from "@/components/language-provider";
import { findExercises } from "@/lib/exercises/picking";
import { MUSCLE_GROUPS, exerciseKey, muscleColor, muscleGroupI18nPath } from "@/lib/strength";
import type { CatalogItem } from "@/components/strength/types";
import { ExerciseGuideButton } from "@/components/sport/exercises/exercise-guide-button";

/** Search the exercise catalog, or create a new exercise on the fly with its muscle group. */
export function ExercisePicker({
  catalog,
  excludedKeys = [],
  defaultMuscle = "Pectoraux",
  label,
  onPick,
}: {
  catalog: CatalogItem[];
  excludedKeys?: string[];
  defaultMuscle?: string;
  label?: string;
  onPick: (name: string, muscle: string) => void;
}) {
  const t = useT();
  const muscleLabel = (group: string) => {
    const path = muscleGroupI18nPath(group);
    return path ? t(path) : group;
  };
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState(defaultMuscle);

  const q = query.trim();
  const matches = findExercises(catalog, query, excludedKeys);
  const exact = catalog.some((c) => exerciseKey(c.name) === exerciseKey(query));

  function pick(name: string, m: string) {
    onPick(name.trim(), m);
    setQuery("");
  }

  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground-muted">{label ?? t("sport.exercisePicker.label")}</p>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("sport.exercisePicker.searchPlaceholder")}
        className="w-full rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-sm outline-none focus:border-sport focus:ring-2 focus:ring-sport/30"
      />
      {q && (
        <ul className="mt-2 space-y-1 rounded-xl border border-sport/40 bg-surface p-1.5">
          {matches.map((c) => (
            <li key={c.name} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => pick(c.name, c.muscle)}
                className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition hover:bg-surface-muted"
              >
                <span className="min-w-0">
                  {c.alias ?? c.name}
                  {c.alias && <span className="block text-xs text-foreground-muted" dir="auto">{c.name}</span>}
                </span>
                <span className="shrink-0 text-xs" style={{ color: muscleColor(c.muscle) }}>
                  {muscleLabel(c.muscle)}
                </span>
              </button>
              <ExerciseGuideButton name={c.name} />
            </li>
          ))}
          {!exact && (
            <li className="flex items-center gap-2 px-1.5 py-1">
              <select
                value={muscle}
                onChange={(e) => setMuscle(e.target.value)}
                aria-label={t("sport.exercisePicker.muscleGroupAria")}
                className="rounded-lg border border-border bg-surface-muted px-2 py-1.5 text-xs outline-none"
              >
                {MUSCLE_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {muscleLabel(g)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => pick(query, muscle)}
                className="flex-1 rounded-lg border border-dashed border-sport/50 px-2.5 py-1.5 text-left text-sm text-sport transition hover:bg-sport-soft"
              >
                {t("sport.exercisePicker.createButton", { name: query.trim() })}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
