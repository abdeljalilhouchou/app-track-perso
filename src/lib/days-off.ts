/**
 * Days off: public holidays, vacations and single days when chosen habits rest. Such a day is neither
 * done nor missed (habits-v2 reads it through `days_off`); a habit done anyway still counts.
 * Kept in profiles.days_off (migration 0043). Pure helpers, tested in scripts/days-off.test.mjs.
 */
import { isUuid, isValidIsoDate } from "@/lib/actions/validation";
import { addDays, isDayOff, isScheduled, type DayOffRange, type HabitDaysOff, type HabitLite } from "@/lib/habits-v2";

export const COUNTRIES = ["FR", "MA"] as const;
export type Country = (typeof COUNTRIES)[number];
export type Break = { id: string; name: string; from: string; to: string; on: boolean };
export type DaysOff = {
  country: Country | null;
  /** Public holidays that are worked, by id. */
  skipped: string[];
  /** Feasts that follow the moon, moved by some days once announced. */
  moved: Record<string, number>;
  breaks: Break[];
  /** The habits that rest on holidays and vacations. */
  rest: string[];
  /** Single days, habit by habit: off, or due although it is a holiday. */
  days: Record<string, { off: string[]; on: string[] }>;
};
export type Holiday = { id: string; key: string; from: string; to: string; moon: boolean };

export const NO_DAYS_OFF: DaysOff = { country: null, skipped: [], moved: {}, breaks: [], rest: [], days: {} };
export const MAX_BREAKS = 100;
export const MAX_BREAK_DAYS = 366;
export const MAX_BREAK_NAME = 40;
export const MAX_SHIFT = 2;
const MAX_DAYS = 1500;

// ---- Public holidays ----

/** Easter Sunday (Gregorian calendar, anonymous algorithm). */
export function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

/** Same date every year: [month-day, key, first year]. */
const FIXED: Record<Country, [string, string, number?][]> = {
  FR: [["01-01", "newYear"], ["05-01", "labour"], ["05-08", "victory"], ["07-14", "bastille"], ["08-15", "assumption"], ["11-01", "allSaints"], ["11-11", "armistice"], ["12-25", "christmas"]],
  MA: [["01-01", "newYear"], ["01-11", "manifesto"], ["01-14", "amazigh", 2024], ["05-01", "labour"], ["07-30", "throne"], ["08-14", "ouedEdDahab"], ["08-20", "revolution"], ["08-21", "youth"], ["10-31", "unity", 2026], ["11-06", "greenMarch"], ["11-18", "independence"]],
};
/** Days after Easter Sunday. */
const EASTER_FR: [number, string][] = [[1, "easterMonday"], [39, "ascension"], [50, "whitMonday"]];
/** Feasts of the lunar calendar: [day/month, key, days off]. */
const MOON_MA: Record<string, [string, number]> = { "1/1": ["hijra", 1], "12/3": ["mawlid", 2], "1/10": ["fitr", 2], "10/12": ["adha", 2] };

const moonCache = new Map<number, Holiday[]>();
/** Computed dates, one day after the Umm al-Qura calendar as usually in Morocco: to be confirmed each year. */
function moonFeasts(year: number): Holiday[] {
  const cached = moonCache.get(year);
  if (cached) return cached;
  const format = new Intl.DateTimeFormat("en", { calendar: "islamic-umalqura", day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
  const list: Holiday[] = [];
  // A browser without this calendar would silently answer with another one.
  if (format.resolvedOptions().calendar !== "islamic-umalqura") return list;
  for (let date = addDays(`${year}-01-01`, -1); date <= addDays(`${year}-12-31`, -1); date = addDays(date, 1)) {
    const parts = Object.fromEntries(format.formatToParts(new Date(`${date}T12:00:00Z`)).map((part) => [part.type, part.value]));
    const feast = MOON_MA[`${Number(parts.day)}/${Number(parts.month)}`];
    if (feast) list.push({ id: `${feast[0]}-${parseInt(parts.year, 10)}`, key: feast[0], from: addDays(date, 1), to: addDays(date, feast[1]), moon: true });
  }
  moonCache.set(year, list);
  return list;
}

/** A country's public holidays of a year, first to last. The moon's feasts have a two-day shift at most, given by `moved`. */
export function holidaysOf(country: Country | null, year: number, moved: Record<string, number> = {}): Holiday[] {
  if (!country) return [];
  const fixed = FIXED[country].filter(([, , since]) => !since || year >= since).map(([day, key]): Holiday => ({ id: `${key}-${year}`, key, from: `${year}-${day}`, to: `${year}-${day}`, moon: false }));
  const moving = country === "FR"
    ? EASTER_FR.map(([after, key]): Holiday => { const date = addDays(easter(year), after); return { id: `${key}-${year}`, key, from: date, to: date, moon: false }; })
    : moonFeasts(year).map((feast) => { const by = moved[feast.id] ?? 0; return by ? { ...feast, from: addDays(feast.from, by), to: addDays(feast.to, by) } : feast; });
  return [...fixed, ...moving].sort((a, b) => a.from.localeCompare(b.from) || a.key.localeCompare(b.key));
}

/** The next holidays, today's included, over a year. */
export function nextHolidays(settings: DaysOff, today: string, count = 60) {
  const year = Number(today.slice(0, 4));
  const last = addDays(today, 365);
  return [year, year + 1].flatMap((y) => holidaysOf(settings.country, y, settings.moved)).filter((day) => day.to >= today && day.from <= last).slice(0, count);
}

// ---- What is stored ----

const strings = (raw: unknown, ok: (value: string) => boolean, max: number) =>
  Array.isArray(raw) ? [...new Set(raw.filter((value): value is string => typeof value === "string" && ok(value)))].slice(0, max) : [];
const isRecord = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === "object" && !Array.isArray(raw);
const isHolidayId = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z]{3,20}-\d{4}$/.test(value);
const isShift = (value: unknown): value is number => Number.isInteger(value) && Math.abs(value as number) <= MAX_SHIFT;

function readBreak(raw: unknown): Break | null {
  if (!isRecord(raw) || !isUuid(raw.id) || typeof raw.name !== "string" || !isValidIsoDate(raw.from) || !isValidIsoDate(raw.to)) return null;
  const name = raw.name.trim().slice(0, MAX_BREAK_NAME);
  if (!name || raw.to < raw.from || raw.to > addDays(raw.from, MAX_BREAK_DAYS - 1)) return null;
  return { id: raw.id, name, from: raw.from, to: raw.to, on: raw.on !== false };
}

/** The settings kept on a profile row, whatever is in it; null before migration 0043. */
export function readDaysOff(row: object | null | undefined): DaysOff | null {
  if (!row || !("days_off" in row)) return null;
  const raw = isRecord(row.days_off) ? row.days_off : {};
  const days = isRecord(raw.days) ? raw.days : {};
  return {
    country: COUNTRIES.find((country) => country === raw.country) ?? null,
    skipped: strings(raw.skipped, isHolidayId, 500),
    moved: isRecord(raw.moved) ? Object.fromEntries(Object.entries(raw.moved).filter((entry): entry is [string, number] => isHolidayId(entry[0]) && isShift(entry[1]) && entry[1] !== 0)) : {},
    breaks: Array.isArray(raw.breaks) ? raw.breaks.map(readBreak).filter((item): item is Break => !!item).slice(0, MAX_BREAKS) : [],
    rest: strings(raw.rest, isUuid, 500),
    days: Object.fromEntries(Object.entries(days).flatMap(([id, value]) => {
      if (!isUuid(id) || !isRecord(value)) return [];
      const [off, on] = [strings(value.off, isValidIsoDate, MAX_DAYS), strings(value.on, isValidIsoDate, MAX_DAYS)];
      return off.length || on.length ? [[id, { off, on }]] : [];
    })),
  };
}

// ---- What habits read ----

/** The holidays kept off and the vacations turned on, between two years. */
export function restRanges(settings: DaysOff, fromYear: number, toYear: number): DayOffRange[] {
  const holidays: DayOffRange[] = [];
  for (let year = fromYear; year <= toYear; year++) {
    for (const day of holidaysOf(settings.country, year, settings.moved)) if (!settings.skipped.includes(day.id)) holidays.push({ from: day.from, to: day.to, holiday: day.key });
  }
  // Holidays first: "Christmas" says more than "Winter break" on that day.
  return [...holidays, ...settings.breaks.filter((item) => item.on).map((item) => ({ from: item.from, to: item.to, name: item.name }))];
}

/** Puts its days off on each habit, from the oldest one's first year to the end of next year. */
export function withDaysOff<T extends HabitLite>(habits: T[], settings: DaysOff | null | undefined, today: string): (T & { days_off: HabitDaysOff | null })[] {
  if (!settings || (!settings.rest.length && !Object.keys(settings.days).length)) return habits.map((habit) => ({ ...habit, days_off: null }));
  const thisYear = Number(today.slice(0, 4));
  const first = habits.reduce((year, habit) => Math.min(year, Number(habit.created_at.slice(0, 4)) || year), thisYear);
  const ranges = restRanges(settings, Math.max(first, thisYear - 15), thisYear + 1);
  return habits.map((habit) => {
    const rests = settings.rest.includes(habit.id);
    const own = settings.days[habit.id];
    return { ...habit, days_off: habit.kind !== "avoid" && (rests || own) ? { ranges: rests ? ranges : [], off: own?.off ?? [], on: own?.on ?? [] } : null };
  });
}

/** What makes a day off for a habit: a holiday, a vacation by name, or that single day; null when it is not off. */
export function dayOffReason(habit: HabitLite, date: string): { holiday: string } | { name: string } | "day" | null {
  if (!isDayOff(habit, date)) return null;
  const range = habit.days_off!.ranges.find((item) => date >= item.from && date <= item.to);
  return range?.holiday ? { holiday: range.holiday } : range?.name ? { name: range.name } : "day";
}

/** The next day a habit is due after `date`, within a year. */
export function nextDueDay(habit: HabitLite, date: string) {
  for (let i = 1; i <= 366; i++) {
    const day = addDays(date, i);
    if (isScheduled(habit, day) && !isDayOff(habit, day)) return day;
  }
  return null;
}

// ---- Changes ----

export type DaysOffChange =
  | { type: "country"; country: Country | null }
  | { type: "holiday"; id: string; on: boolean }
  | { type: "move"; id: string; by: number }
  /** `country`: the one to start with, when no holiday was ever set up. */
  | { type: "habit"; id: string; rests: boolean; country?: Country | null }
  | { type: "break"; item: Break }
  | { type: "removeBreak"; id: string }
  | { type: "day"; habitId: string; date: string; off: boolean };

/** The settings after a change sent by the page; null when it is not a valid one. Habits that no longer exist are forgotten. */
export function changeDaysOff(settings: DaysOff, raw: unknown, habitIds: string[]): DaysOff | null {
  if (!isRecord(raw)) return null;
  const mine = new Set(habitIds);
  const next: DaysOff = { ...settings, rest: settings.rest.filter((id) => mine.has(id)), days: Object.fromEntries(Object.entries(settings.days).filter(([id]) => mine.has(id))) };
  const set = (list: string[], value: string, present: boolean) => (present ? [...list.filter((item) => item !== value), value] : list.filter((item) => item !== value));
  const change = raw as DaysOffChange;

  if (change.type === "country") {
    if (change.country !== null && !COUNTRIES.includes(change.country)) return null;
    return { ...next, country: change.country };
  }
  if (change.type === "holiday") {
    if (!isHolidayId(change.id) || typeof change.on !== "boolean") return null;
    return { ...next, skipped: set(next.skipped, change.id, !change.on) };
  }
  if (change.type === "move") {
    if (!isHolidayId(change.id) || !isShift(change.by)) return null;
    const moved = { ...next.moved, [change.id]: change.by };
    if (!change.by) delete moved[change.id];
    return { ...next, moved };
  }
  if (change.type === "habit") {
    if (!mine.has(change.id) || typeof change.rests !== "boolean") return null;
    const untouched = !settings.country && !settings.rest.length && !settings.breaks.length;
    const country = change.rests && untouched ? COUNTRIES.find((item) => item === change.country) ?? null : next.country;
    return { ...next, country, rest: set(next.rest, change.id, change.rests) };
  }
  if (change.type === "break") {
    const item = readBreak(change.item);
    if (!item) return null;
    const known = next.breaks.some((other) => other.id === item.id);
    if (!known && next.breaks.length >= MAX_BREAKS) return null;
    const breaks = known ? next.breaks.map((other) => (other.id === item.id ? item : other)) : [...next.breaks, item];
    return { ...next, breaks: breaks.sort((a, b) => b.from.localeCompare(a.from)) };
  }
  if (change.type === "removeBreak") return isUuid(change.id) ? { ...next, breaks: next.breaks.filter((item) => item.id !== change.id) } : null;
  if (change.type === "day") {
    const { habitId, date, off } = change;
    if (!mine.has(habitId) || !isValidIsoDate(date) || typeof off !== "boolean") return null;
    const own = next.days[habitId] ?? { off: [], on: [] };
    const year = Number(date.slice(0, 4));
    // Only what differs from the holidays and vacations is kept: undoing a tap leaves nothing behind.
    const covered = next.rest.includes(habitId) && restRanges(next, year, year).some((range) => date >= range.from && date <= range.to);
    const day = { off: set(own.off, date, off && !covered).sort(), on: set(own.on, date, !off && covered).sort() };
    if (day.off.length > MAX_DAYS || day.on.length > MAX_DAYS) return null;
    const days = { ...next.days, [habitId]: day };
    if (!day.off.length && !day.on.length) delete days[habitId];
    return { ...next, days };
  }
  return null;
}
