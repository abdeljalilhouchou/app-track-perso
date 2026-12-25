// Journal: pure rules (shape, validation, the day's sky, streaks, the notebook and the year), tested without a browser.

/** Without accents, Arabic vowels and hamzas, or capitals: how texts are compared. */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The questions: the first two start from the day itself (its sport, its habits). */
export const PROMPTS = ["sport", "habits", "good", "win", "thanks", "stuck"] as const;
export type Prompt = (typeof PROMPTS)[number];
export const LIMITS = { body: 3000, intention: 120, moment: 140, moments: 20 } as const;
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

/** One line noted during the day. Its id comes from the phone, so sending it twice keeps one. */
export type Moment = { id: string; at: string; text: string };

export type EveningEntry = {
  entry_date: string; rating: number | null; prompt: Prompt; body: string; intention: string;
  intention_done: boolean; facts: EveningFacts; updated_at: string;
  /** In the order of the day. */
  moments: Moment[]; starred: boolean;
  /** False while the day only holds moments. */
  closed: boolean;
};
export type EveningInput = Pick<EveningEntry, "entry_date" | "rating" | "prompt" | "body" | "intention">;

/** A real calendar day "YYYY-MM-DD" (30 February is refused). */
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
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

/** A moment as the phone sends it, cleaned; null when it cannot be kept. */
export function toMoment(raw: unknown): Moment | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = typeof r.text === "string" ? r.text.trim().replace(/\s+/g, " ") : "";
  if (typeof r.id !== "string" || !/^[\w-]{1,64}$/.test(r.id) || !at(r.at) || !text || text.length > LIMITS.moment) return null;
  return { id: r.id, at: r.at as string, text };
}

/** Moments in the order of the day, one per id, at most LIMITS.moments. */
export function sortMoments(moments: readonly Moment[]): Moment[] {
  return [...new Map(moments.map((moment) => [moment.id, moment])).values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, LIMITS.moments);
}

export function toEntry(row: Record<string, unknown>): EveningEntry {
  return {
    entry_date: String(row.entry_date ?? ""), rating: isRating(row.rating) ? row.rating : null, prompt: isPrompt(row.prompt) ? row.prompt : "good",
    body: typeof row.body === "string" ? row.body : "", intention: typeof row.intention === "string" ? row.intention : "",
    intention_done: row.intention_done === true, facts: sanitizeFacts(row.facts), updated_at: String(row.updated_at ?? ""),
    moments: sortMoments((Array.isArray(row.moments) ? row.moments : []).map(toMoment).filter((moment) => moment !== null)),
    starred: row.starred === true, closed: row.closed !== false,
  };
}

/** Checks what the page sends; null when it cannot be saved. A rating or some text is needed. */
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

/** What the day's sky shows: a module's figure that has an hour, or a moment. */
export type SkyEvent = { key: string; kind: FactKind | "moment"; at: string };

/** The day in order: figures with an hour and moments. Water and habits have none, they are told in a line. */
export function skyEvents(facts: EveningFacts, moments: readonly Moment[]): SkyEvent[] {
  const figures = FACT_KINDS.flatMap((kind) => { const time = (facts[kind] as { at?: string | null } | undefined)?.at; return time ? [{ key: kind as string, kind, at: time }] : []; });
  return [...figures, ...moments.map((moment) => ({ key: moment.id, kind: "moment" as const, at: moment.at }))]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** The arc is drawn in this box, in the units of its viewBox. */
export const SKY = { width: 340, height: 140, left: 22, right: 318, gap: 26 } as const;

/** Where the sun (then the moon) is on the arc at a place across: high in the middle of the day. */
export const arcY = (x: number) => 118 - 92 * (1 - ((x - (SKY.left + SKY.right) / 2) / ((SKY.right - SKY.left) / 2)) ** 2);

/** The hours the arc covers: 7 to midnight, starting earlier when something happened earlier. */
export const skyStart = (hours: readonly number[]) => Math.max(0, Math.min(7, ...hours.map(Math.floor)));

/** The place across of an hour (24 for what happened after midnight). */
export const hourX = (hour: number, start: number) => SKY.left + ((Math.min(24, Math.max(start, hour)) - start) / (24 - start)) * (SKY.right - SKY.left);

/**
 * Where each dot goes, for hours in order: at its hour on the arc, pushed apart so that two can
 * be told and tapped. Once the day is closed the dots leave the arc and make a constellation,
 * always the same for the same day.
 */
export function skyPoints(hours: readonly number[], start: number): { x: number; y: number; night: number }[] {
  if (!hours.length) return [];
  const gap = Math.min(SKY.gap, (SKY.right - SKY.left) / Math.max(1, hours.length - 1));
  const xs = hours.map((hour) => hourX(hour, start));
  for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
  // Pushed past the end: come back from the right.
  for (let i = xs.length - 1, limit: number = SKY.right; i >= 0; i--, limit = xs[i + 1] - gap) xs[i] = Math.min(xs[i], limit);
  const sway = [-6, 20, -14, 16, -10, 22, -16, 12, -6, 18];
  return xs.map((x, i) => { const y = arcY(x); return { x, y, night: Math.min(126, Math.max(14, y + sway[i % sway.length] + (y < 50 ? 14 : 0))) }; });
}

/** The questions of the evening, those that start from the day first. */
export function questionsFor(facts: EveningFacts): Prompt[] {
  return PROMPTS.filter((prompt) => (prompt !== "sport" || (facts.sport && facts.sport.minutes > 0)) && (prompt !== "habits" || facts.habits));
}

export const wordCount = (text: string) => text.trim() ? text.trim().split(/\s+/).length : 0;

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

/** Everything written on a page: its text, then its moments. */
export const pageText = (entry: Pick<EveningEntry, "body" | "moments">) => [entry.body, ...entry.moments.map((moment) => moment.text)].join("\n");

/** The words found on the most pages (at least two), written as the person writes them most often. */
export function topWords(entries: EveningEntry[], limit = 6): { word: string; count: number }[] {
  const counts = new Map<string, { count: number; forms: Map<string, number> }>();
  for (const entry of entries) {
    const seen = new Set<string>();
    for (const written of pageText(entry).toLowerCase().normalize("NFC").split(/[^\p{L}\p{M}\p{N}]+/u)) {
      const word = fold(written);
      if (word.length < 4 || STOPWORDS.has(word)) continue;
      const found = counts.get(word) ?? { count: 0, forms: new Map<string, number>() };
      if (!seen.has(word)) { found.count += 1; seen.add(word); }
      found.forms.set(written, (found.forms.get(written) ?? 0) + 1);
      counts.set(word, found);
    }
  }
  return [...counts.entries()].filter(([, { count }]) => count >= 2)
    .sort(([a, x], [b, y]) => y.count - x.count || a.localeCompare(b)).slice(0, limit)
    .map(([, { count, forms }]) => ({ word: [...forms.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0], count }));
}

export type NotebookFilter = { query: string; rating: number; starred: boolean };

/** The pages that hold what is asked for; accents and capitals do not matter. */
export function filterPages(entries: EveningEntry[], { query, rating, starred }: NotebookFilter): EveningEntry[] {
  const needle = fold(query);
  return entries.filter((entry) => (!rating || entry.rating === rating) && (!starred || entry.starred) && (!needle || fold(`${pageText(entry)}\n${entry.intention}`).includes(needle)));
}

/** A text cut where the search was found, to be marked. */
export function markParts(text: string, query: string): { text: string; hit: boolean }[] {
  const needle = fold(query);
  if (!needle) return [{ text, hit: false }];
  // Folding may shorten the text: each letter remembers where it was.
  let folded = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) for (const char of fold(text[i])) { folded += char; at.push(i); }
  at.push(text.length);
  const parts: { text: string; hit: boolean }[] = [];
  let from = 0;
  for (let i = folded.indexOf(needle); i >= 0; i = folded.indexOf(needle, i + needle.length)) {
    const start = at[i], end = at[i + needle.length];
    if (start > from) parts.push({ text: text.slice(from, start), hit: false });
    parts.push({ text: text.slice(start, end), hit: true });
    from = end;
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false });
  return parts;
}

export const GOOD_SLEEP_MINUTES = 420;
export type Effect = { kind: "sport" | "sleep" | "habits"; with: number; without: number };

/**
 * The average rating of the evenings with and without: sport that day, a night of 7 hours, every
 * habit done. Each one needs 3 rated evenings on both sides. Biggest difference first.
 */
export function eveningEffects(entries: EveningEntry[], sleep: ReadonlyMap<string, number> = new Map()): Effect[] {
  const rated = entries.filter((entry) => entry.rating !== null);
  const tests: [Effect["kind"], (entry: EveningEntry) => boolean | null][] = [
    ["sport", (entry) => !!entry.facts.sport],
    ["sleep", (entry) => { const minutes = sleep.get(entry.entry_date); return minutes === undefined ? null : minutes >= GOOD_SLEEP_MINUTES; }],
    ["habits", (entry) => entry.facts.habits ? entry.facts.habits.done >= entry.facts.habits.total : null],
  ];
  return tests.flatMap(([kind, test]) => {
    const side = (wanted: boolean) => rated.filter((entry) => test(entry) === wanted).map((entry) => entry.rating as number);
    const yes = side(true), no = side(false);
    return yes.length < 3 || no.length < 3 ? [] : [{ kind, with: average(yes)!, without: average(no)! }];
  }).sort((a, b) => Math.abs(b.with - b.without) - Math.abs(a.with - a.without));
}

/** The last intentions set for a day already come (oldest first): kept or not. */
export function intentionsKept(entries: EveningEntry[], today: string, limit = 14): boolean[] {
  return entries.filter((entry) => entry.intention && entry.entry_date < today)
    .sort((a, b) => b.entry_date.localeCompare(a.entry_date)).slice(0, limit).map((entry) => entry.intention_done).reverse();
}

/** The intention to show in the morning: yesterday's, if there is one and it is not done yet. */
export function morningIntention(yesterday: EveningEntry | null): string | null {
  return yesterday && yesterday.intention && !yesterday.intention_done ? yesterday.intention : null;
}
