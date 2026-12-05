// Journal (evening): pure rules (shape, validation, streaks, the notebook and the year), tested without a browser.

import { fold } from "./budget-more";

export const PROMPTS = ["good", "win", "thanks", "stuck"] as const;
export type Prompt = (typeof PROMPTS)[number];
export const LIMITS = { body: 280, intention: 120 } as const;
/** A forgotten evening can still be written this many days later. */
export const EDIT_DAYS = 7;
/** From this hour the home tile offers to close the day; before noon it shows the intention. */
export const EVENING_HOUR = 17;
export const MORNING_END_HOUR = 12;

export type EveningFacts = {
  water?: { ml: number; goal: number };
  habits?: { done: number; total: number };
  mood?: { score: number; at: string | null };
  sport?: { name: string; minutes: number; count: number; at: string | null };
  meals?: { count: number; at: string | null };
  spent?: { amount: number; currency: string; categories: string[]; at: string | null };
};
export const FACT_KINDS = ["water", "habits", "mood", "sport", "meals", "spent"] as const;
export type FactKind = (typeof FACT_KINDS)[number];

export type EveningEntry = {
  entry_date: string; rating: number | null; prompt: Prompt; body: string; intention: string;
  intention_done: boolean; facts: EveningFacts; updated_at: string;
};
export type EveningInput = Pick<EveningEntry, "entry_date" | "rating" | "prompt" | "body" | "intention">;

/** A real calendar day "YYYY-MM-DD" (30 February is refused). */
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const isPrompt = (value: unknown): value is Prompt => typeof value === "string" && (PROMPTS as readonly string[]).includes(value);
const isRating = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
const num = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const at = (value: unknown) => typeof value === "string" && value.length <= 40 && !Number.isNaN(Date.parse(value)) ? value : null;

/** A day moved by n days ("YYYY-MM-DD"). */
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** The same day one year earlier (29 February becomes the 28th). */
export function yearAgo(day: string): string {
  const year = Number(day.slice(0, 4)) - 1;
  const rest = day.slice(5) === "02-29" ? "02-28" : day.slice(5);
  return `${year}-${rest}`;
}

/** Today and the days just before it can be written; nothing in the future. */
export function isEditable(day: string, today: string): boolean {
  return isDay(day) && day <= today && day >= addDays(today, -EDIT_DAYS);
}

/** The figures stored with an entry, cleaned: known fields only, numbers that make sense. */
export function sanitizeFacts(raw: unknown): EveningFacts {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const facts: EveningFacts = {};
  const water = r.water; if (water && num(water.ml) !== null && num(water.goal) !== null) facts.water = { ml: Math.max(0, num(water.ml)!), goal: Math.max(0, num(water.goal)!) };
  const habits = r.habits; if (habits && num(habits.done) !== null && num(habits.total)) facts.habits = { done: Math.max(0, num(habits.done)!), total: num(habits.total)! };
  const mood = r.mood; if (mood && isRating(mood.score)) facts.mood = { score: mood.score, at: at(mood.at) };
  const sport = r.sport; if (sport && typeof sport.name === "string" && num(sport.minutes) !== null) facts.sport = { name: sport.name.slice(0, 60), minutes: Math.max(0, num(sport.minutes)!), count: Math.max(1, num(sport.count) ?? 1), at: at(sport.at) };
  const meals = r.meals; if (meals && num(meals.count)) facts.meals = { count: num(meals.count)!, at: at(meals.at) };
  const spent = r.spent; if (spent && num(spent.amount) !== null && typeof spent.currency === "string")
    facts.spent = { amount: num(spent.amount)!, currency: spent.currency.slice(0, 3), categories: Array.isArray(spent.categories) ? spent.categories.filter((c): c is string => typeof c === "string").slice(0, 3) : [], at: at(spent.at) };
  return facts;
}

export function toEntry(row: Record<string, unknown>): EveningEntry {
  return {
    entry_date: String(row.entry_date ?? ""), rating: isRating(row.rating) ? row.rating : null, prompt: isPrompt(row.prompt) ? row.prompt : "good",
    body: typeof row.body === "string" ? row.body : "", intention: typeof row.intention === "string" ? row.intention : "",
    intention_done: row.intention_done === true, facts: sanitizeFacts(row.facts), updated_at: String(row.updated_at ?? ""),
  };
}

/** Checks what the page sends; null when it cannot be saved. A rating or a sentence is needed. */
export function validateEveningInput(raw: Record<string, unknown>, today: string): EveningInput | null {
  if (!isEditable(raw.entry_date as string, today)) return null;
  if (raw.rating !== null && raw.rating !== undefined && !isRating(raw.rating)) return null;
  if (raw.prompt !== undefined && !isPrompt(raw.prompt)) return null;
  const body = typeof raw.body === "string" ? raw.body.trim() : "";
  const intention = typeof raw.intention === "string" ? raw.intention.trim().replace(/\s+/g, " ") : "";
  if (body.length > LIMITS.body || intention.length > LIMITS.intention) return null;
  const rating = isRating(raw.rating) ? raw.rating : null;
  if (rating === null && !body) return null;
  return { entry_date: raw.entry_date as string, rating, prompt: isPrompt(raw.prompt) ? raw.prompt : "good", body, intention };
}

/** Evenings written in a row, ending today, or yesterday while today is still open. */
export function currentStreak(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (set.has(day)) { count += 1; day = addDays(day, -1); }
  return count;
}

/** The longest run of evenings written in a row. */
export function longestStreak(days: Iterable<string>): number {
  const sorted = [...new Set(days)].sort();
  let best = 0, run = 0, previous = "";
  for (const day of sorted) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

export type TimelineItem = { kind: FactKind; at: string | null };

/** The day in order: what has no hour (water, habits) first, then by the time it happened. */
export function timelineOf(facts: EveningFacts): TimelineItem[] {
  const items = FACT_KINDS.filter((kind) => facts[kind]).map((kind) => ({ kind, at: (facts[kind] as { at?: string | null }).at ?? null }));
  return items.sort((a, b) => (a.at === null ? 0 : 1) - (b.at === null ? 0 : 1) || (a.at ?? "").localeCompare(b.at ?? "") || FACT_KINDS.indexOf(a.kind) - FACT_KINDS.indexOf(b.kind));
}

/** How full the day is: the modules with something in them, plus the sentence. */
export function dayFill(facts: EveningFacts, written: boolean): { filled: number; total: number; share: number } {
  const filled = FACT_KINDS.filter((kind) => facts[kind]).length + (written ? 1 : 0);
  const total = FACT_KINDS.filter((kind) => facts[kind]).length + 1;
  return { filled, total, share: filled / total };
}

/** A month laid out Monday first: empty cells before the 1st, then each day. */
export function monthGrid(month: string): { blanks: number; days: string[] } {
  const first = new Date(`${month}-01T12:00:00Z`);
  const blanks = (first.getUTCDay() + 6) % 7;
  const days: string[] = [];
  for (let day = `${month}-01`; day.slice(0, 7) === month; day = addDays(day, 1)) days.push(day);
  return { blanks, days };
}

/** The month before or after ("YYYY-MM"). */
export function shiftMonth(month: string, n: number): string {
  const date = new Date(`${month}-15T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + n);
  return date.toISOString().slice(0, 7);
}

const average = (values: number[]) => values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

/** The year in numbers: evenings written, longest run, average rating, best month (at least 5 rated evenings). */
export function yearStats(entries: EveningEntry[], year: string) {
  const inYear = entries.filter((entry) => entry.entry_date.startsWith(`${year}-`));
  const rated = inYear.filter((entry) => entry.rating !== null);
  let bestMonth: number | null = null, bestScore = 0;
  for (let month = 1; month <= 12; month++) {
    const ratings = rated.filter((entry) => Number(entry.entry_date.slice(5, 7)) === month).map((entry) => entry.rating as number);
    const score = ratings.length >= 5 ? average(ratings)! : 0;
    if (score > bestScore) { bestScore = score; bestMonth = month; }
  }
  return { written: inYear.length, longest: longestStreak(inYear.map((entry) => entry.entry_date)), average: average(rated.map((entry) => entry.rating as number)), bestMonth };
}

const STOPWORDS = new Set(("avec cette cette dans des elle elles enfin encore entre etait etre fait faire mais meme mon nous pour plus quand que quel quelle qui sans ses son sont sur tout tous tres une vous ai aussi avoir bien beaucoup comme deja depuis donc moi peu puis rien suis toujours trop votre jour journee aujourd hui demain soir matin "
  + "about after again also been before being could from have just like more much really some than that them then there they this today very were what when which with would your tonight morning day "
  + "على الى إلى في من مع عن هذا هذه كان كانت لكن اليوم").split(/\s+/).map(fold));

/** The words that come back in the good evenings (rated 4 or 5), most frequent first. */
export function topWords(entries: EveningEntry[], limit = 5): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if ((entry.rating ?? 0) < 4) continue;
    const seen = new Set(fold(entry.body).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 4 && !STOPWORDS.has(word)));
    for (const word of seen) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, count]) => count >= 2).map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).slice(0, limit);
}

/** The average rating with and without sport that day; null until there are 3 rated evenings of each. */
export function sportEffect(entries: EveningEntry[]): { with: number; without: number } | null {
  const rated = entries.filter((entry) => entry.rating !== null);
  const withSport = rated.filter((entry) => entry.facts.sport).map((entry) => entry.rating as number);
  const without = rated.filter((entry) => !entry.facts.sport).map((entry) => entry.rating as number);
  if (withSport.length < 3 || without.length < 3) return null;
  return { with: average(withSport)!, without: average(without)! };
}

/** The intention to show in the morning: yesterday's, if there is one and it is not done yet. */
export function morningIntention(yesterday: EveningEntry | null): string | null {
  return yesterday && yesterday.intention && !yesterday.intention_done ? yesterday.intention : null;
}
