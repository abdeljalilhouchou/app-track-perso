import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/paging";
import { addDays, currentStreak, dayState, indexLogs, isFlexible, withCountsFrom } from "@/lib/habits-v2";
import { readFreshStart } from "@/lib/new-year";
import { readDaysOff, withDaysOff } from "@/lib/days-off";
import { translate } from "@/lib/i18n/translate";
import { isLanguage } from "@/lib/language";
import { BUDGET_KINDS, DEFAULT_SETTINGS, EVENING_KINDS, dueKinds, kindsOfModules, localNow, messageFor, parseSettings, STREAK_MIN, type DayFacts, type NotifyKind } from "@/lib/notifications";
import { parseModulesOff } from "@/lib/modules";
import { notesKey, openNote, sealNote } from "@/lib/notes-crypto";
import { openPage, sealPage } from "@/lib/evening-crypto";
import { toEntry } from "@/lib/evening";
import type { Json } from "@/types/database";
import { pushReady, sendPush } from "@/lib/push";
import { formatMoney, sanitizeSettings, toAccount, toMovement } from "@/lib/budget";
import { alertKey, budgetAlerts, dayIn, dueTemplates, incomesAddedToday, incomesDueToday, monthBudgets, nextBudgetAlert, shiftMonth, toLimit, toLimitMove, toMovementTemplateRow, toTemplate } from "@/lib/budget-plan";
import { fixedAddedToday, fixedDueToday, loansDueToday, monthRecap, toLoan, toLoanPayment } from "@/lib/budget-more";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest, secret: string) {
  const value = request.headers.get("authorization") ?? "";
  if (!value.startsWith("Bearer ")) return false;
  const token = Buffer.from(value.slice(7));
  const expected = Buffer.from(secret);
  return token.length === expected.length && timingSafeEqual(token, expected);
}

type Admin = ReturnType<typeof createAdminClient>;
type Translate = (path: string, vars?: Record<string, string | number>) => string;

/**
 * The Budget facts: the alert to send and the incomes expected today. Nothing when the module
 * is off or its tables are missing (migrations 0028 and 0029), so nothing is sent by mistake.
 */
type BudgetFacts = Pick<DayFacts, "budget" | "incomes" | "incomesAdded" | "bills" | "recap"> & { alertKey?: string };
async function budgetFacts(supabase: Admin, userId: string, date: string, kinds: NotifyKind[], language: string, t: Translate): Promise<BudgetFacts> {
  const { data: settingsRow, error: settingsError } = await supabase.from("budget_settings").select("*").eq("user_id", userId).maybeSingle();
  if (settingsError || !settingsRow) return {};
  const settings = sanitizeSettings(settingsRow);
  if (!settings.enabled) return {};
  const month = date.slice(0, 7);
  const { data: sentRows, error: logError } = await supabase.from("budget_alert_log").select("category, alert").eq("user_id", userId).eq("month", month);
  if (logError) return {};
  const [accountRows, movementRows] = await Promise.all([
    fetchAllRows<Record<string, unknown>>((f, to) => supabase.from("budget_accounts").select("*").eq("user_id", userId).order("id").range(f, to)),
    // The recap compares last month with the one before it.
    fetchAllRows<Record<string, unknown>>((f, to) => supabase.from("budget_transactions").select("*").eq("user_id", userId).gte("occurred_on", `${shiftMonth(month, kinds.includes("recap") ? -2 : -1)}-01`).order("id").range(f, to)),
  ]);
  const accounts = accountRows.map(toAccount);
  const movements = movementRows.map(toMovement);
  const facts: BudgetFacts = {};
  const money = (value: number, currency = settings.currency) => formatMoney(value, currency, language, { decimals: false });
  let templateCache: ReturnType<typeof toTemplate>[] | null = null;
  const templates = async () => templateCache ??= (await fetchAllRows<Record<string, unknown>>((f, to) => supabase.from("budget_income_templates").select("*").eq("user_id", userId).order("position").order("id").range(f, to))).map(toTemplate);
  if (kinds.includes("budget")) {
    const [limitRows, moveRows] = await Promise.all([
      fetchAllRows<Record<string, unknown>>((f, to) => supabase.from("budget_limits").select("*").eq("user_id", userId).order("id").range(f, to)),
      fetchAllRows<Record<string, unknown>>((f, to) => supabase.from("budget_limit_moves").select("*").eq("user_id", userId).eq("month", month).order("id").range(f, to)),
    ]);
    const rows = monthBudgets(limitRows.map(toLimit), moveRows.map(toLimitMove), movements, accounts, month, date, settings.currency, settings.rates);
    const alert = nextBudgetAlert(budgetAlerts(rows), sentRows ?? []);
    if (alert) {
      const name = t(`budget.categories.${alert.category}`);
      facts.budget = alert.kind === "over" ? { category: alert.category, name, kind: "over", value: money(alert.over), days: alert.daysLeft }
        : alert.kind === "level" ? { category: alert.category, name, kind: "level", level: alert.level, value: money(alert.left), days: alert.daysLeft }
        : { category: alert.category, name, kind: "pace", value: money(alert.extra), days: 0 };
      facts.alertKey = alertKey(alert);
    }
  }
  const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]));
  if (kinds.includes("income")) {
    const all = await templates();
    facts.incomes = incomesDueToday(all, movements, date).map((template) => template.name);
    facts.incomesAdded = incomesAddedToday(all, movements, date)
      .map(({ name, movement }) => `${name} (${money(movement.amount, currencyOf.get(movement.account_id) ?? settings.currency)})`);
  }
  if (kinds.includes("bills")) {
    const all = await templates();
    // Loans need migration 0031: without it, only the fixed expenses speak.
    const [loanRows, paymentRows] = await Promise.all([
      supabase.from("budget_loans").select("*").eq("user_id", userId).eq("due_on", date).is("settled_on", null),
      supabase.from("budget_loan_payments").select("*").eq("user_id", userId),
    ]);
    const loans = loanRows.error || paymentRows.error ? [] : loansDueToday((loanRows.data ?? []).map(toLoan), (paymentRows.data ?? []).map(toLoanPayment), date);
    facts.bills = {
      due: fixedDueToday(all, movements, date).map((template) => template.name),
      added: fixedAddedToday(all, movements, date).map(({ name, movement }) => `${name} (${money(movement.amount, currencyOf.get(movement.account_id) ?? settings.currency)})`),
      loans: loans.map((loan) => ({ person: loan.person, lent: loan.direction === "lent" })),
    };
  }
  if (kinds.includes("recap")) {
    const last = shiftMonth(month, -1);
    const recap = monthRecap(movements, accounts, last, settings.currency, settings.rates);
    if (recap.hasData) {
      const locale = language === "ar" ? "ar-MA" : language === "en" ? "en-US" : "fr-FR";
      const moved = recap.top.find((item) => item.change !== null && item.change !== 0);
      facts.recap = {
        month: new Intl.DateTimeFormat(locale, { month: "long", numberingSystem: "latn" }).format(new Date(`${last}-15T12:00:00Z`)),
        saved: money(recap.saved),
        top: moved ? `${t(`budget.categories.${moved.category}`)} ${(moved.change as number) > 0 ? "+" : "−"}${Math.abs(moved.change as number)} %` : null,
      };
    } else facts.recap = null;
  }
  return facts;
}

/** Only what the due kinds need is read. */
async function factsFor(supabase: Admin, userId: string, date: string, kinds: NotifyKind[], waterGoal: number): Promise<DayFacts> {
  const facts: DayFacts = {};
  if (kinds.includes("habits") || kinds.includes("streak")) {
    const [habitRows, logs, fresh] = await Promise.all([
      fetchAllRows((f, t) => supabase.from("habits").select("id, name, kind, goal_value, scheduled_days, target_per_week, created_at, joker_enabled")
        .eq("user_id", userId).eq("archived", false).is("paused_at", null).order("id").range(f, t)),
      fetchAllRows((f, t) => supabase.from("habit_logs").select("habit_id, log_date, value, is_joker")
        .eq("user_id", userId).gte("log_date", addDays(date, -400)).order("log_date").order("habit_id").range(f, t)),
      // Every column: naming one that a migration has not added yet would fail.
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    ]);
    // A habit on a day off is not pending: nothing is said about it.
    const habits = withDaysOff(withCountsFrom(habitRows, readFreshStart(fresh.data)), readDaysOff(fresh.data), date);
    const index = indexLogs(logs);
    const pending = habits.filter((h) => (h.kind ?? "check") !== "avoid" && !isFlexible(h) && ["pending", "missed", "partial"].includes(dayState(h, index.get(h.id)?.get(date), date, date)));
    facts.pendingHabits = pending.map((h) => h.name);
    const streaks = pending.map((h) => ({ name: h.name, days: currentStreak(h, index.get(h.id), date) })).filter((s) => s.days >= STREAK_MIN).sort((a, b) => b.days - a.days);
    facts.streak = streaks[0] ?? null;
  }
  if (kinds.includes("mood")) {
    const { data } = await supabase.from("mood_entries").select("id").eq("user_id", userId).eq("entry_date", date).limit(1);
    facts.moodLogged = !!data?.length;
  }
  if (kinds.includes("sleep")) {
    const { data, error } = await supabase.from("sleep_logs").select("id").eq("user_id", userId).eq("wake_date", date).limit(1);
    // No sleep table yet: say nothing rather than nag.
    facts.sleepLogged = !!error || !!data?.length;
  }
  if (kinds.includes("water")) {
    const [{ data: water }, { data: drinks }] = await Promise.all([
      supabase.from("water_logs").select("ml").eq("user_id", userId).eq("entry_date", date).maybeSingle(),
      supabase.from("meal_entries").select("quantity_grams").eq("user_id", userId).eq("entry_date", date).eq("unit", "ml"),
    ]);
    facts.water = { ml: (water?.ml ?? 0) + (drinks ?? []).reduce((sum, d) => sum + d.quantity_grams, 0), goal: waterGoal };
  }
  if (kinds.includes("evening")) {
    // All columns: "closed" does not exist before migration 0044. A day with only moments is still open.
    const { data, error } = await supabase.from("evening_entries").select("*").eq("user_id", userId).eq("entry_date", date).limit(1);
    // No journal table yet: say nothing rather than nag.
    facts.eveningWritten = !!error || !!data?.some((row) => row.closed !== false);
  }
  if (kinds.includes("intention")) {
    const { data } = await supabase.from("evening_entries").select("*").eq("user_id", userId).eq("entry_date", addDays(date, -1)).maybeSingle();
    // Unreadable without the right key: no reminder.
    try { facts.intention = data && !data.intention_done ? openPage(data, notesKey()).intention || null : null; } catch { facts.intention = null; }
  }
  return facts;
}

/**
 * Automatic incomes and fixed expenses (templates in "auto" mode) are added on their day in each person's time
 * zone, even if Budget is never opened. The unique index on (template, month) keeps it to once
 * a month, also when the app adds it at the same moment. Returns how many were added.
 */
async function addAutoIncomes(supabase: Admin, now: Date): Promise<number> {
  const { data: templateRows, error } = await supabase.from("budget_income_templates").select("*").eq("mode", "auto").not("amount", "is", null).not("day_of_month", "is", null);
  if (error || !templateRows?.length) return 0;
  const byUser = new Map<string, Record<string, unknown>[]>();
  for (const row of templateRows) byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row]);
  let added = 0;
  for (const [userId, rows] of byUser) {
    const [{ data: budget }, { data: notify }, { data: accountRows }] = await Promise.all([
      supabase.from("budget_settings").select("enabled").eq("user_id", userId).maybeSingle(),
      supabase.from("notification_settings").select("timezone").eq("user_id", userId).maybeSingle(),
      supabase.from("budget_accounts").select("id, archived").eq("user_id", userId),
    ]);
    if (budget?.enabled !== true) continue;
    const { date } = localNow(parseSettings({ timezone: notify?.timezone ?? DEFAULT_SETTINGS.timezone }).timezone, now);
    const month = date.slice(0, 7);
    const open = new Set((accountRows ?? []).filter((account) => !account.archived).map((account) => account.id));
    const { data: used, error: usedError } = await supabase.from("budget_transactions").select("*").eq("user_id", userId).not("template_id", "is", null).gte("occurred_on", `${month}-01`);
    if (usedError) continue;
    const due = dueTemplates(rows.map(toTemplate), (used ?? []).map(toMovement), date).filter((template) => template.mode === "auto" && open.has(template.account_id));
    for (const template of due) {
      const { error: insertError } = await supabase.from("budget_transactions").insert(toMovementTemplateRow(template, userId, dayIn(month, template.day_of_month as number)));
      if (!insertError) added += 1;
    }
  }
  return added;
}

/**
 * Encrypts the notes written before encryption was set up (migration 0040), a few at a time.
 * Nothing without the key. A note saved meanwhile is left alone: its save encrypted it.
 */
async function encryptOldNotes(supabase: Admin): Promise<number> {
  const key = notesKey();
  if (!key) return 0;
  const { data: rows, error } = await supabase.from("notes").select("id, user_id, title, body, tags, items, updated_at").is("secret", null).limit(100);
  if (error || !rows?.length) return 0;
  let done = 0;
  for (const row of rows) {
    const sealed = sealNote({ title: row.title, body: row.body, tags: row.tags, items: Array.isArray(row.items) ? row.items : [] }, row.user_id, row.id, key);
    const { data: changed } = await supabase.from("notes").update({ ...sealed, items: sealed.items as Json })
      .eq("id", row.id).eq("updated_at", row.updated_at).is("secret", null).select("id");
    if (changed?.length) done += 1;
  }
  return done;
}

/** The same for the journal's pages written before migration 0044. */
async function encryptOldPages(supabase: Admin): Promise<number> {
  const key = notesKey();
  if (!key) return 0;
  const { data: rows, error } = await supabase.from("evening_entries").select("*").is("secret", null).limit(100);
  if (error || !rows?.length) return 0;
  let done = 0;
  for (const row of rows) {
    const { moments, ...sealed } = sealPage(toEntry(row), row.user_id, row.entry_date, key);
    const { data: changed } = await supabase.from("evening_entries").update({ ...sealed, moments: moments as Json })
      .eq("user_id", row.user_id).eq("entry_date", row.entry_date).eq("updated_at", row.updated_at).is("secret", null).select("entry_date");
    if (changed?.length) done += 1;
  }
  return done;
}

/**
 * Note reminders whose time has come (migration 0035), sent once to every device of the person,
 * whatever their other notification settings: the person asked for this one. Only the note's
 * title is shown (the lock screen is visible to others). A reminder more than a day late is
 * dropped rather than sent. Returns how many were delivered.
 */
async function sendNoteReminders(supabase: Admin, now: Date): Promise<number> {
  // All columns: "secret" does not exist before migration 0040.
  const { data: due, error } = await supabase.from("notes").select("*")
    .not("remind_at", "is", null).is("reminded_at", null)
    .lte("remind_at", now.toISOString()).order("remind_at").limit(200);
  if (error || !due?.length) return 0;
  let delivered = 0;
  for (const note of due) {
    // Marked first, so a slow or failed send is never repeated every 15 minutes.
    const { data: claimed } = await supabase.from("notes").update({ reminded_at: now.toISOString() })
      .eq("id", note.id).is("reminded_at", null).select("id");
    if (!claimed?.length) continue;
    if (Date.parse(note.remind_at as string) < now.getTime() - 86400000) continue;
    const [{ data: targets }, { data: profile }] = await Promise.all([
      supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", note.user_id),
      supabase.from("profiles").select("language").eq("id", note.user_id).maybeSingle(),
    ]);
    if (!targets?.length) continue;
    const language = isLanguage(profile?.language) ? profile.language : "fr";
    // Unreadable without the right key: the reminder still goes out, without the title.
    let title = "";
    try { title = openNote(note, notesKey()).title.trim(); } catch {}
    const payload = {
      title: `🔔 ${title || translate(language, "notes.push.untitled")}`,
      body: translate(language, "notes.push.body"),
      url: `/notes/${note.id}`,
      tag: `note-${note.id}`,
    };
    let ok = false;
    for (const target of targets) {
      const result = await sendPush(target, payload);
      if (result === "ok") ok = true;
      if (result === "gone") await supabase.from("push_subscriptions").delete().eq("endpoint", target.endpoint);
    }
    if (ok) delivered += 1;
  }
  return delivered;
}

/**
 * Called every 15 minutes (Supabase pg_cron). For each person with notifications on, sends
 * what is due in their own time zone, at most once per kind and day.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.PUSH_CRON_SECRET?.trim() || process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "cron is not configured" }, { status: 500 });
  if (!authorized(request, secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // Before anything about push: automatic incomes are due even for people without notifications.
  let incomesAdded = 0;
  try { incomesAdded = await addAutoIncomes(createAdminClient(), new Date()); } catch {}
  try { await encryptOldNotes(createAdminClient()); } catch { console.error("[notes] old notes not encrypted: check NOTES_ENCRYPTION_KEY"); }
  try { await encryptOldPages(createAdminClient()); } catch { console.error("[journal] old pages not encrypted: check NOTES_ENCRYPTION_KEY"); }
  if (!pushReady()) return NextResponse.json({ error: "push is not configured" }, { status: 500 });

  // Missing column (migration 0035 not run yet): no reminders, the rest goes on.
  let reminders = 0;
  try { reminders = await sendNoteReminders(createAdminClient(), new Date()); } catch {}

  const debug = request.nextUrl.searchParams.get("debug") === "1";
  const trace: Record<string, unknown>[] = [];
  let sent = 0;
  try {
    const supabase = createAdminClient();
    const rows = await fetchAllRows((f, t) => supabase.from("notification_settings").select("*").eq("enabled", true).order("user_id").range(f, t));
    const now = new Date();
    for (const row of rows) {
      const step: Record<string, unknown> = {};
      trace.push(step);
      const settings = parseSettings(row);
      const { date, time } = localNow(settings.timezone, now);
      const { data: log } = await supabase.from("notification_log").select("kind").eq("user_id", row.user_id).eq("local_date", date);
      // A module turned off, Budget or Journal not on (or not set up yet): their kinds do not apply and take no place under the cap.
      const [{ data: budgetRow, error: budgetError }, { data: eveningRow, error: eveningError }, { data: modulesRow }] = await Promise.all([
        supabase.from("budget_settings").select("enabled").eq("user_id", row.user_id).maybeSingle(),
        supabase.from("evening_settings").select("enabled").eq("user_id", row.user_id).maybeSingle(),
        // Missing column (migration 0037 not run yet): every module is on.
        supabase.from("profiles").select("modules_off").eq("id", row.user_id).maybeSingle(),
      ]);
      const without = [...(!budgetError && budgetRow?.enabled === true ? [] : BUDGET_KINDS), ...(!eveningError && eveningRow?.enabled === true ? [] : EVENING_KINDS), ...kindsOfModules(parseModulesOff(modulesRow?.modules_off))];
      const due = dueKinds(settings, date, time, (log ?? []).map((l) => l.kind), without);
      step.due = due.length;
      if (!due.length) continue;
      const { data: targets } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", row.user_id);
      if (!targets?.length) { step.skipped = "no device"; continue; }

      const { data: profile } = await supabase.from("profiles").select("language, water_goal_ml").eq("id", row.user_id).maybeSingle();
      const language = isLanguage(profile?.language) ? profile.language : "fr";
      const t = (path: string, vars?: Record<string, string | number>) => translate(language, path, vars);
      const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
      const number = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);
      const facts = await factsFor(supabase, row.user_id, date, due, profile?.water_goal_ml ?? 2000);
      const budget = due.some((kind) => (BUDGET_KINDS as readonly string[]).includes(kind)) ? await budgetFacts(supabase, row.user_id, date, due, language, t) : {};
      Object.assign(facts, budget);

      for (const kind of due) {
        const message = messageFor(kind, facts, t, number);
        if (!message) continue;
        let delivered = false;
        for (const target of targets) {
          const result = await sendPush(target, { ...message, tag: kind });
          if (result === "ok") delivered = true;
          if (result === "gone") await supabase.from("push_subscriptions").delete().eq("endpoint", target.endpoint);
        }
        if (delivered) {
          await supabase.from("notification_log").upsert({ user_id: row.user_id, kind, local_date: date }, { onConflict: "user_id,kind,local_date", ignoreDuplicates: true });
          if (kind === "budget" && facts.budget && budget.alertKey) await supabase.from("budget_alert_log").upsert({ user_id: row.user_id, month: date.slice(0, 7), category: facts.budget.category, alert: budget.alertKey }, { onConflict: "user_id,month,category,alert", ignoreDuplicates: true });
          sent += 1;
        }
      }
      step.done = true;
    }
    return NextResponse.json({ ok: true, sent, reminders, incomesAdded, ...(debug ? { people: rows.length, trace } : {}) });
  } catch {
    return NextResponse.json({ error: "push processing failed" }, { status: 500 });
  }
}
