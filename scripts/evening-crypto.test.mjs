import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const crypto = load("src/lib/evening-crypto.ts");
const notes = load("src/lib/notes-crypto.ts");
const { LIMITS } = load("src/lib/evening.ts");

const USER = "11111111-1111-4111-8111-111111111111", DAY = "2026-12-05";
const key = Buffer.alloc(32, 1);
const TODAY = new Date().toISOString().slice(0, 10);
const moment = (id, text = "Café avec Nora") => ({ id, at: `${TODAY}T09:00:00.000Z`, text });
const content = { body: "Ligne 1\n\nملاحظة 🌙", intention: "Courir", moments: [moment("a")] };
const row = (extra) => ({ user_id: USER, entry_date: DAY, rating: 4, ...extra });

test("an encrypted page comes back as written, and its columns hold nothing readable", () => {
  const sealed = crypto.sealPage(content, USER, DAY, key);
  assert.deepEqual([sealed.body, sealed.intention, sealed.moments], ["", "", []]);
  assert.ok(!JSON.stringify(sealed).includes("Courir"));
  const opened = crypto.openPage(row(sealed), key);
  for (const field of ["body", "intention", "moments"]) assert.deepEqual(opened[field], content[field]);
  assert.equal(opened.rating, 4);
});

test("without a key pages stay readable; a page never encrypted opens as it is", () => {
  assert.deepEqual(crypto.sealPage(content, USER, DAY, null), { ...content, secret: null });
  assert.equal(crypto.openPage(row({ ...content, secret: null }), key).body, content.body);
  assert.equal(crypto.openPage(row({ body: "avant 0044" }), null).body, "avant 0044");
});

test("wrong key, missing key, other owner, other day: refused", () => {
  const sealed = row(crypto.sealPage(content, USER, DAY, key));
  assert.throws(() => crypto.openPage(sealed, Buffer.alloc(32, 2)));
  assert.throws(() => crypto.openPage(sealed, null));
  assert.throws(() => crypto.openPage({ ...sealed, entry_date: "2026-12-04" }, key));
  assert.throws(() => crypto.openPage({ ...sealed, user_id: "other" }, key));
  assert.throws(() => notes.openNote({ ...sealed, id: DAY }, key), "a page is not a note");
});

test("the longest page fits the database limit", () => {
  const big = { body: "\u0001".repeat(LIMITS.body), intention: "م".repeat(LIMITS.intention), moments: Array.from({ length: LIMITS.moments }, () => moment("x".repeat(64), "\u0001".repeat(LIMITS.moment))) };
  assert.ok(crypto.sealPage(big, USER, DAY, key).secret.length < 60000);
});

/** A small evening_entries table that really stores, with a hook run once before a write. */
function database(rows = []) {
  const state = { rows, beforeWrite: null };
  const from = (table) => {
    const filters = [];
    let change = null, insert = null, single = false;
    const query = {
      select: () => query, limit: () => query, order: () => query, not: () => query, lte: () => query, gte: () => query, range: () => query,
      maybeSingle: () => { single = true; return query; },
      update: (value) => { change = value; return query; }, insert: (value) => { insert = value; return query; },
      eq: (column, value) => { filters.push([column, value]); return query; }, is: (column, value) => { filters.push([column, value]); return query; },
      then: (resolve) => {
        if (table !== "evening_entries") return resolve({ data: single ? null : [], error: null });
        if ((change || insert) && state.beforeWrite) { const hook = state.beforeWrite; state.beforeWrite = null; hook(); }
        const same = (r) => filters.every(([column, value]) => (r[column] ?? null) === value);
        if (insert) {
          if (state.rows.some((r) => r.user_id === insert.user_id && r.entry_date === insert.entry_date)) return resolve({ data: null, error: { code: "23505", message: "duplicate" } });
          state.rows.push({ closed: true, starred: false, intention_done: false, facts: {}, ...insert });
          return resolve({ data: null, error: null });
        }
        const found = state.rows.filter(same);
        if (change) found.forEach((r) => Object.assign(r, change));
        resolve({ data: single ? found[0] ? { ...found[0] } : null : found.map((r) => ({ ...r })), error: null });
      },
    };
    return query;
  };
  return { state, client: { from, auth: { getUser: async () => ({ data: { user: { id: USER } } }) } } };
}

/** The journal's actions on that table, with the key set for the time of the test. */
async function withActions(rows, run) {
  const { state, client } = database(rows);
  const before = process.env.NOTES_ENCRYPTION_KEY;
  process.env.NOTES_ENCRYPTION_KEY = key.toString("base64");
  try {
    const actions = sourceLoader({ "@/lib/supabase/server": { createClient: async () => client }, "next/cache": { revalidatePath: () => {} }, "@/lib/evening-data": { loadDayFacts: async () => ({ water: { ml: 1, goal: 2 } }) } })("src/lib/actions/evening.ts");
    await run(actions, state, (index = 0) => crypto.openPage(state.rows[index], key));
  } finally {
    if (before === undefined) delete process.env.NOTES_ENCRYPTION_KEY; else process.env.NOTES_ENCRYPTION_KEY = before;
  }
}

test("moments open the day, closing it keeps them, and nothing readable is stored", () => withActions([], async (actions, state, open) => {
  assert.equal((await actions.addMoment(TODAY, moment("a"))).error, null);
  assert.equal((await actions.addMoment(TODAY, moment("a"))).error, null, "sent twice");
  assert.equal((await actions.addMoment(TODAY, moment("b", "Appel"))).error, null);
  assert.equal(state.rows.length, 1);
  assert.equal(state.rows[0].closed, false, "the day is still open");
  assert.equal((await actions.saveEvening({ entry_date: TODAY, rating: 4, body: "Belle journée", intention: "Courir" })).error, null);
  assert.equal(state.rows[0].closed, true);
  assert.deepEqual([open().body, open().moments.map((m) => m.id)], ["Belle journée", ["a", "b"]]);
  assert.ok(!/Belle|Courir|Appel|Nora/.test(JSON.stringify(state.rows)));
  assert.equal((await actions.removeMoment(TODAY, "a")).error, null);
  assert.deepEqual([open().body, open().moments.map((m) => m.id)], ["Belle journée", ["b"]]);
}));

test("an intention stays done when the page is edited, until it changes", () => withActions([], async (actions, state) => {
  await actions.saveEvening({ entry_date: TODAY, rating: 4, intention: "Courir" });
  state.rows[0].intention_done = true;
  await actions.saveEvening({ entry_date: TODAY, rating: 5, intention: "Courir" });
  assert.equal(state.rows[0].intention_done, true);
  await actions.saveEvening({ entry_date: TODAY, rating: 5, intention: "Lire" });
  assert.equal(state.rows[0].intention_done, false);
}));

test("a page changed elsewhere in between is read again, so no moment is lost", () => withActions([], async (actions, state, open) => {
  await actions.addMoment(TODAY, moment("a"));
  state.beforeWrite = () => Object.assign(state.rows[0], crypto.sealPage({ body: "", intention: "", moments: [moment("a"), moment("other-phone")] }, USER, TODAY, key), { updated_at: "changed" });
  assert.equal((await actions.saveEvening({ entry_date: TODAY, rating: 3 })).error, null);
  assert.deepEqual(open().moments.map((m) => m.id), ["a", "other-phone"]);
}));

test("refused: a page that cannot be opened is never written over, 20 moments at most, an hour of another day", () => withActions([row({ entry_date: TODAY, updated_at: "a", ...crypto.sealPage(content, USER, TODAY, Buffer.alloc(32, 9)) })], async (actions, state) => {
  const secret = state.rows[0].secret;
  assert.equal((await actions.saveEvening({ entry_date: TODAY, rating: 3 })).error, "locked");
  assert.equal((await actions.addMoment(TODAY, moment("z"))).error, "locked");
  assert.equal(state.rows[0].secret, secret);
  Object.assign(state.rows[0], crypto.sealPage({ body: "", intention: "", moments: Array.from({ length: 20 }, (_, i) => moment(`m${i}`)) }, USER, TODAY, key));
  assert.equal((await actions.addMoment(TODAY, moment("z"))).error, "full");
  assert.equal((await actions.addMoment(TODAY, { ...moment("y"), at: "2020-01-01T09:00:00Z" })).error, "validation");
  assert.equal((await actions.addMoment("2020-01-01", moment("y"))).error, "validation");
}));

test("the push job encrypts the pages written before, once, and only when they did not change meanwhile", async () => {
  const { state, client } = database([row({ ...content, secret: null, updated_at: "a" }), row({ ...content, entry_date: "2026-12-04", secret: null, updated_at: "a" })]);
  state.beforeWrite = () => { state.rows[1].updated_at = "b"; };
  const before = { ...process.env };
  process.env.PUSH_CRON_SECRET = "s";
  process.env.NOTES_ENCRYPTION_KEY = key.toString("base64");
  try {
    const { GET } = sourceLoader({ "@/lib/supabase/admin": { createAdminClient: () => client }, "@/lib/push": { pushReady: () => false, sendPush: async () => "ok" } })("src/app/api/cron/push/route.ts");
    const call = () => GET(new Request("http://localhost/api/cron/push", { headers: { authorization: "Bearer s" } }));
    await call();
    assert.equal(state.rows[0].body, "");
    assert.deepEqual(crypto.openPage(state.rows[0], key).moments, content.moments);
    assert.equal(state.rows[1].body, content.body, "changed meanwhile: left alone");
    const first = state.rows[0].secret;
    await call();
    assert.equal(state.rows[0].secret, first);
    assert.equal(crypto.openPage(state.rows[1], key).intention, content.intention);
  } finally {
    process.env = before;
  }
});
