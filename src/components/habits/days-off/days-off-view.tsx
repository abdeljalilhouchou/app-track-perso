"use client";

import { useOptimistic, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useActionToast } from "@/components/toast/use-action-toast";
import { EmojiIcon, Icon } from "@/components/ui/icon";
import { useDaysOffText } from "@/components/habits/days-off/use-days-off-text";
import { saveDaysOff } from "@/lib/actions/days-off";
import { changeDaysOff, COUNTRIES, MAX_BREAK_DAYS, MAX_BREAK_NAME, MAX_SHIFT, nextHolidays, type Break, type Country, type DaysOff, type DaysOffChange, type Holiday } from "@/lib/days-off";
import { addDays } from "@/lib/habits-v2";
import { useOnline } from "@/lib/offline/outbox";

const SHOWN = 4;
export type RestingHabit = { id: string; name: string; icon: string; color: string };

/** The country to start with, from the phone's time zone. */
function guessCountry(): Country | null {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone === "Africa/Casablanca" || zone === "Africa/El_Aaiun" ? "MA" : zone === "Europe/Paris" ? "FR" : null;
}

/** Habits > Manage > Days off, as on the approved mockup: who rests, public holidays, vacations. */
export function DaysOffView({ habits, settings: saved, today }: { habits: RestingHabit[]; settings: DaysOff | null; today: string }) {
  const { o } = useDaysOffText();
  return (
    <div className="page-shell mx-auto max-w-xl space-y-8 animate-fade-in" data-days-off>
      <header className="flex items-start gap-2">
        <Link href="/habits" aria-label={o("back")} className="hd-icon -ms-2 rtl:rotate-180" data-days-off-back><Icon name="caret-left" size={22} /></Link>
        <div className="min-w-0 pt-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{o("title")}</h1>
          <p className="mt-1 text-sm text-foreground-muted">{o("lead")}</p>
        </div>
      </header>
      {saved ? <Settings habits={habits} saved={saved} today={today} /> : <p className="rounded-3xl border border-dashed border-border p-6 text-center text-sm text-foreground-muted" data-days-off-schema>{o("schema")}</p>}
    </div>
  );
}

function Settings({ habits, saved, today }: { habits: RestingHabit[]; saved: DaysOff; today: string }) {
  const { o, short } = useDaysOffText();
  const run = useActionToast();
  const online = useOnline();
  const [, startTransition] = useTransition();
  const ids = habits.map((habit) => habit.id);
  // A tap shows at once; what the server answers takes over, and an error puts it back.
  const [settings, showNow] = useOptimistic(saved, (current, change: DaysOffChange) => changeDaysOff(current, change, [...new Set([...ids, ...current.rest, ...Object.keys(current.days)])]) ?? current);
  const [all, setAll] = useState(false);
  // null: closed; a break without id: a new one.
  const [form, setForm] = useState<Break | "new" | null>(null);
  const save = (change: DaysOffChange, success?: string) => startTransition(async () => {
    showNow(change);
    await run(() => saveDaysOff(change), success ? { success } : undefined);
  });
  const holidays = nextHolidays(settings, today);

  return (
    <>
      <section aria-labelledby="off-who" className="space-y-3">
        <h2 id="off-who" className="font-semibold">{o("who")}</h2>
        {habits.length ? (
          <ul className="flex flex-wrap gap-2">
            {habits.map((habit) => {
              const rests = settings.rest.includes(habit.id);
              return (
                <li key={habit.id} className="max-w-full">
                  <button type="button" aria-pressed={rests} disabled={!online} onClick={() => save({ type: "habit", id: habit.id, rests: !rests, country: guessCountry() })} className="off-chip" data-off-habit={habit.id}>
                    <EmojiIcon emoji={habit.icon} color={habit.color} /><span className="truncate">{habit.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-foreground-muted">{o("whoEmpty")}</p>}
      </section>

      <section aria-labelledby="off-holidays" className="space-y-3">
        <h2 id="off-holidays" className="font-semibold">{o("publicHolidays")}</h2>
        <div role="group" aria-labelledby="off-holidays" className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1">
          {([...COUNTRIES, null] as const).map((country) => (
            <button key={country ?? "none"} type="button" aria-pressed={settings.country === country} disabled={!online} onClick={() => save({ type: "country", country })} className="off-tab" data-off-country={country ?? "none"}>{o(`countries.${country ?? "none"}`)}</button>
          ))}
        </div>
        {holidays.length ? (
          <>
            <ul className="divide-y divide-border" data-off-holidays>
              {(all ? holidays : holidays.slice(0, SHOWN)).map((day) => (
                <HolidayRow key={day.id} day={day} off={!settings.skipped.includes(day.id)} shift={settings.moved[day.id] ?? 0} disabled={!online} onSave={save} />
              ))}
            </ul>
            {holidays.length > SHOWN && <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-11 text-sm font-semibold text-habit" data-off-all>{o(all ? "showLess" : "showAll")}</button>}
          </>
        ) : <p className="text-sm text-foreground-muted">{o("noCountry")}</p>}
      </section>

      <section aria-labelledby="off-breaks" className="space-y-3">
        <h2 id="off-breaks" className="font-semibold">{o("breaks")}</h2>
        {settings.breaks.length ? (
          <ul className="divide-y divide-border" data-off-breaks>
            {settings.breaks.map((item) => (
              <li key={item.id} className="off-row" data-off-break={item.name}>
                <button type="button" onClick={() => setForm(item)} aria-label={o("edit", { name: item.name })} className="min-w-0 flex-1 py-2.5 text-start">
                  <span className="block font-semibold break-words">{item.name}</span>
                  <span className="block text-sm text-foreground-muted">{item.from === item.to ? short(item.from) : o("range", { from: short(item.from), to: short(item.to) })}{item.from.slice(0, 4) !== today.slice(0, 4) || item.to.slice(0, 4) !== today.slice(0, 4) ? ` ${item.to.slice(0, 4)}` : ""}</span>
                </button>
                <button type="button" role="switch" aria-checked={item.on} aria-label={item.name} disabled={!online} onClick={() => save({ type: "break", item: { ...item, on: !item.on } })} className="bk-switch off-switch disabled:opacity-50" />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-foreground-muted">{o("breaksEmpty")}</p>}
        {form ? (
          <BreakForm key={form === "new" ? "new" : form.id} item={form === "new" ? null : form} today={today} disabled={!online} onClose={() => setForm(null)}
            onSave={(item) => { save({ type: "break", item }, o("saved")); setForm(null); }}
            onRemove={(id) => { save({ type: "removeBreak", id }, o("removed")); setForm(null); }} />
        ) : (
          <button type="button" disabled={!online} onClick={() => setForm("new")} className="min-h-12 w-full rounded-2xl border border-border bg-surface-muted text-sm font-semibold transition active:scale-[.98] disabled:opacity-50" data-off-add>{o("add")}</button>
        )}
      </section>

      <p className="text-sm text-foreground-muted">{o("footnote")}</p>
    </>
  );
}

function HolidayRow({ day, off, shift, disabled, onSave }: { day: Holiday; off: boolean; shift: number; disabled: boolean; onSave: (change: DaysOffChange) => void }) {
  const { o, long, short } = useDaysOffText();
  const name = o(`holidays.${day.key}`);
  return (
    <li className="off-row" data-off-holiday={day.id} data-off={off || undefined}>
      <div className="min-w-0 flex-1 py-2.5">
        <p className="font-semibold break-words">{name}</p>
        <p className="text-sm text-foreground-muted">{day.from === day.to ? long(day.from) : o("range", { from: short(day.from), to: short(day.to) })}{!off && <span className="block">{o("worked")}</span>}</p>
        {/* The moon decides: the computed date can be moved once the feast is announced. */}
        {day.moon && off && (
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-foreground-muted">
            {o("moonHint")}
            <span className="flex gap-1.5">
              <button type="button" aria-label={o("earlier")} disabled={disabled || shift <= -MAX_SHIFT} onClick={() => onSave({ type: "move", id: day.id, by: shift - 1 })} className="off-step" data-off-earlier><Icon name="minus" inline /></button>
              <button type="button" aria-label={o("later")} disabled={disabled || shift >= MAX_SHIFT} onClick={() => onSave({ type: "move", id: day.id, by: shift + 1 })} className="off-step" data-off-later><Icon name="plus" inline /></button>
            </span>
          </p>
        )}
      </div>
      <button type="button" role="switch" aria-checked={off} aria-label={name} disabled={disabled} onClick={() => onSave({ type: "holiday", id: day.id, on: !off })} className="bk-switch off-switch disabled:opacity-50" />
    </li>
  );
}

function BreakForm({ item, today, disabled, onClose, onSave, onRemove }: { item: Break | null; today: string; disabled: boolean; onClose: () => void; onSave: (item: Break) => void; onRemove: (id: string) => void }) {
  const { o } = useDaysOffText();
  const [name, setName] = useState(item?.name ?? "");
  const [from, setFrom] = useState(item?.from ?? today);
  const [to, setTo] = useState(item?.to ?? addDays(today, 6));
  const [wrong, setWrong] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!from || !to || to < from || to > addDays(from, MAX_BREAK_DAYS - 1)) return setWrong(true);
    onSave({ id: item?.id ?? crypto.randomUUID(), name: name.trim() || o("defaultName"), from, to, on: item?.on ?? true });
  };
  const field = "mt-1 min-h-12 w-full min-w-0 rounded-[14px] border border-border bg-background px-3 text-base outline-none focus:border-accent";
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-2 gap-3 rounded-[20px] border border-border bg-surface p-4" data-off-form>
      <label className="col-span-2 text-sm text-foreground-muted">{o("name")}<input value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_BREAK_NAME} placeholder={o("namePlaceholder")} className={`${field} text-foreground`} data-off-name /></label>
      <label className="min-w-0 text-sm text-foreground-muted">{o("from")}<input type="date" required value={from} onChange={(event) => { setWrong(false); setFrom(event.target.value); if (to < event.target.value) setTo(event.target.value); }} className={`${field} text-foreground`} data-off-from /></label>
      <label className="min-w-0 text-sm text-foreground-muted">{o("to")}<input type="date" required value={to} min={from} onChange={(event) => { setWrong(false); setTo(event.target.value); }} className={`${field} text-foreground`} data-off-to /></label>
      {wrong && <p role="alert" className="col-span-2 text-sm text-danger">{o("badRange")}</p>}
      <button type="button" onClick={onClose} className="min-h-12 rounded-2xl bg-surface-muted text-sm font-semibold">{o("cancel")}</button>
      <button type="submit" disabled={disabled} className="min-h-12 rounded-2xl text-sm font-bold disabled:opacity-50" style={{ background: "var(--habit)", color: "#0b0b10" }} data-off-save>{o("save")}</button>
      {item && <button type="button" disabled={disabled} onClick={() => onRemove(item.id)} className="col-span-2 min-h-11 text-sm font-semibold text-danger" data-off-remove>{o("remove")}</button>}
    </form>
  );
}
