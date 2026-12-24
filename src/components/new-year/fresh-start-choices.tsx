"use client";

import { useLanguage } from "@/components/language-provider";
import type { FreshStartItem } from "@/lib/new-year";
import { EmojiIcon } from "@/components/ui/icon";

/** The name of a line: a habit's own, or the module's in the person's language. */
export function useItemName() {
  const { t } = useLanguage();
  return (item: FreshStartItem) => item.name ?? t(`newYear.choose.${item.key}`);
}

/** One switch per habit, then meals and mood: on, it carries on; off, it starts afresh. */
export function FreshStartChoices({ items, carryOn, onChange, disabled, className = "" }: {
  items: FreshStartItem[];
  carryOn: Record<string, boolean>;
  onChange: (key: string, carriesOn: boolean) => void;
  disabled: boolean;
  className?: string;
}) {
  const { t } = useLanguage();
  const n = (key: string, vars?: Record<string, string | number>) => t(`newYear.${key}`, vars);
  const nameOf = useItemName();
  return (
    <ul className={`divide-y divide-border rounded-2xl border border-border ${className}`} data-fresh-start-choices>
      {items.map((item) => {
        const on = carryOn[item.key] === true;
        return (
          <li key={item.key}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2">
              <span aria-hidden className="text-xl"><EmojiIcon emoji={item.icon} color={item.color} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold break-words">{nameOf(item)}</span>
                <span className="block text-xs text-foreground-muted">
                  {n(on ? "choose.carriesOn" : "choose.startsAfresh")}
                  {item.streak ? <> · <EmojiIcon emoji="🔥" inline /> <bdi>{n(item.weekly ? "weeks" : "days", { count: item.streak })}</bdi></> : null}
                </span>
              </span>
              <button type="button" role="switch" aria-checked={on} aria-label={n("choose.keep", { name: nameOf(item) })} disabled={disabled} onClick={() => onChange(item.key, !on)} className="bk-switch disabled:opacity-50" data-fresh-start-choice={item.key} />
            </label>
          </li>
        );
      })}
    </ul>
  );
}
