"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";
import { useActionToast } from "@/components/toast/use-action-toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Icon } from "@/components/ui/icon";
import { mergeExercises } from "@/lib/actions/strength";
import { demonstrationFor } from "@/lib/exercises/motion/catalog";
import { mergeTargets, twinOf } from "@/lib/exercises/twins";
import type { LibraryExercise } from "@/lib/exercises/types";
import { Exercise3DStill } from "./exercise-3d-still";

type Twin = { mine: LibraryExercise; base: LibraryExercise };
const KEPT = "exercise-twins-kept", EVENT = "exercise-twins-kept";
const readKept = () => { try { return localStorage.getItem(KEPT) ?? "[]"; } catch { return "[]"; } };
const listen = (notify: () => void) => { window.addEventListener(EVENT, notify); window.addEventListener("storage", notify); return () => { window.removeEventListener(EVENT, notify); window.removeEventListener("storage", notify); }; };
const parse = (text: string): string[] => { try { const list: unknown = JSON.parse(text); return Array.isArray(list) ? list.map(String) : []; } catch { return []; } };
const pairKey = ({ mine, base }: Twin) => `${mine.databaseId}:${base.key}`;

/** What the server needs to find the exercise to keep: the row of the person, or the key of an exercise of the app. */
const targetOf = (item: LibraryExercise) => (item.origin === "builtin" ? item.key : item.databaseId!);

function useMerge(onDone?: () => void) {
  const { t } = useLanguage(), router = useRouter(), run = useActionToast(), [pending, startTransition] = useTransition();
  const merge = (mine: LibraryExercise, target: LibraryExercise, onError?: (message: string) => void) => startTransition(async () => {
    const result = await run(() => mergeExercises(mine.databaseId!, targetOf(target)), { success: t("sport.library.v2.mergedToast", { target: target.name }), failure: t("sport.library.v2.mergeFailed") });
    if (!result || result.error) { onError?.(result?.error ?? t("sport.library.v2.mergeFailed")); return; }
    onDone?.(); router.refresh();
  });
  return { merge, pending };
}

function Thumb({ item }: { item: LibraryExercise }) {
  return <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-muted text-foreground-muted">{item.origin === "builtin" && demonstrationFor(item.key) ? <Exercise3DStill exerciseKey={item.key} alt="" /> : <Icon name="barbell" size={20} />}</span>;
}

/** The person's exercises that the app now has too: merged in one tap, or kept apart for good. */
export function ExerciseTwins({ mine, library }: { mine: LibraryExercise[]; library: LibraryExercise[] }) {
  const { t } = useLanguage(), v = (key: string, vars?: Record<string, string | number>) => t(`sport.library.v2.${key}`, vars);
  const keptText = useSyncExternalStore(listen, readKept, () => null), [asked, setAsked] = useState<Twin | null>(null), { merge, pending } = useMerge();
  if (keptText === null) return null;
  const kept = parse(keptText);
  const twins = mine.flatMap((item): Twin[] => { const base = item.databaseId && item.discipline === "musculation" ? twinOf(item.name, library) : null; return base ? [{ mine: item, base }] : []; }).filter((twin) => !kept.includes(pairKey(twin)));
  if (!twins.length) return null;
  const keepBoth = (twin: Twin) => { try { localStorage.setItem(KEPT, JSON.stringify([...kept, pairKey(twin)])); } catch { /* kept until the page is closed */ } window.dispatchEvent(new Event(EVENT)); };
  return <section aria-labelledby="exercise-twins" className="space-y-3 rounded-[20px] border p-3.5" style={{ borderColor: "color-mix(in srgb, var(--accent) 40%, var(--border))", background: "color-mix(in srgb, var(--accent) 8%, var(--surface))" }} data-exercise-twins>
    <div>
      <h2 id="exercise-twins" className="text-[15px] font-bold">{v(twins.length > 1 ? "twinsTitleMany" : "twinsTitle", { count: twins.length })}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-foreground-muted">{v("twinsBody")}</p>
    </div>
    <ul className="space-y-2">
      {twins.slice(0, 3).map((twin) => <li key={pairKey(twin)} className="space-y-2.5 rounded-2xl border border-border bg-surface p-3" data-exercise-twin={twin.base.key}>
        <div className="flex items-center gap-3">
          <Thumb item={twin.base} />
          <p className="min-w-0 flex-1 text-sm"><span className="block break-words text-[13px] text-foreground-muted" dir="auto">{v("twinMine", { name: twin.mine.name })}</span><span className="block break-words font-bold">{twin.base.name}</span></p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={pending} onClick={() => keepBoth(twin)} className="min-h-11 rounded-xl border border-border px-2 text-[13px] font-semibold transition hover:bg-surface-muted disabled:opacity-50" data-twin-keep>{v("keepBoth")}</button>
          <button type="button" disabled={pending} onClick={() => setAsked(twin)} className="min-h-11 rounded-xl px-2 text-[13px] font-bold text-[#062016] transition disabled:opacity-50" style={{ background: "var(--sport)" }} data-twin-merge>{v("mergeButton")}</button>
        </div>
      </li>)}
    </ul>
    <ConfirmDialog open={!!asked} danger={false} title={v("mergeAsk", { target: asked?.base.name ?? "" })} message={v("mergeConfirm", { name: asked?.mine.name ?? "", target: asked?.base.name ?? "" })} confirmLabel={v("mergeButton")} cancelLabel={t("common.cancel")} onCancel={() => setAsked(null)} onConfirm={() => { const twin = asked; setAsked(null); if (twin) merge(twin.mine, twin.base); }} />
  </section>;
}

/** In the sheet of an exercise: any other exercise can receive its history, those with a close name come first. */
export function MergePicker({ exercise, targets, onDone, onError }: { exercise: LibraryExercise; targets: LibraryExercise[]; onDone: () => void; onError: (message: string) => void }) {
  const { t } = useLanguage(), v = (key: string, vars?: Record<string, string | number>) => t(`sport.library.v2.${key}`, vars);
  const [search, setSearch] = useState(""), [target, setTarget] = useState<LibraryExercise | null>(null), [asking, setAsking] = useState(false), { merge, pending } = useMerge(onDone);
  const found = mergeTargets(exercise.name, exercise.primary[0] ?? "", targets, search), list = target && !found.some((item) => item.key === target.key) ? [target, ...found] : found;
  return <div className="space-y-2.5 rounded-2xl border border-border p-3" data-exercise-merge>
    <p className="text-[13px] font-semibold">{v("mergeTitle")}</p>
    <p className="text-xs text-foreground-muted">{v("mergeHint")}</p>
    <input type="search" value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} placeholder={v("mergeSearch")} aria-label={v("mergeSearch")} className="h-11 w-full rounded-xl border border-border bg-surface-muted px-3 text-sm outline-none focus:border-sport" data-exercise-merge-search />
    {list.length > 0 && <ul className="space-y-1" aria-label={v(search.trim() ? "mergePick" : "mergeAlike")}>
      {!search.trim() && <li aria-hidden className="text-xs text-foreground-muted">{v("mergeAlike")}</li>}
      {list.map((item) => { const active = target?.key === item.key; return <li key={item.key}>
        <button type="button" aria-pressed={active} onClick={() => setTarget(active ? null : item)} className="flex min-h-14 w-full items-center gap-3 rounded-xl p-1.5 text-start text-sm transition hover:bg-surface-muted" style={{ border: active ? "1.5px solid var(--sport)" : "1.5px solid transparent" }} data-exercise-merge-target={item.key}>
          <Thumb item={item} /><span className="min-w-0 flex-1 break-words font-semibold">{item.name}</span>{active && <Icon name="check" size={18} />}
        </button>
      </li>; })}
    </ul>}
    {search.trim() && !list.length && <p className="text-xs text-foreground-muted">{t("sport.library.noResults")}</p>}
    <button type="button" disabled={!target || pending} onClick={() => setAsking(true)} className="min-h-11 w-full rounded-xl border border-border px-3 text-sm font-semibold disabled:opacity-50" data-exercise-merge-button>{v("mergeButton")}</button>
    <ConfirmDialog open={asking && !!target} danger={false} title={v("mergeAsk", { target: target?.name ?? "" })} message={v("mergeConfirm", { name: exercise.name, target: target?.name ?? "" })} confirmLabel={v("mergeButton")} cancelLabel={t("common.cancel")} onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); if (target) merge(exercise, target, onError); }} />
  </div>;
}

/** While creating: the app already has it, no need for a second one. */
export function AlreadyThere({ name, library }: { name: string; library: LibraryExercise[] }) {
  const { t } = useLanguage(), twin = twinOf(name, library);
  return <div aria-live="polite">{twin && <Link href={`/sport/exercises/${encodeURIComponent(twin.key)}`} prefetch={false} className="flex items-center gap-3 rounded-2xl border p-2.5" style={{ borderColor: "color-mix(in srgb, var(--accent) 40%, var(--border))", background: "color-mix(in srgb, var(--accent) 8%, var(--surface))" }} data-exercise-exists={twin.key}>
    <Thumb item={twin} /><span className="min-w-0 flex-1 text-sm"><span className="block text-xs text-foreground-muted">{t("sport.library.v2.alreadyThere")}</span><span className="block break-words font-bold">{twin.name}</span></span>
  </Link>}</div>;
}
