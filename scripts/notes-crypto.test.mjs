import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const crypto = load("src/lib/notes-crypto.ts");
const { LIMITS } = load("src/lib/notes.ts");

const USER = "11111111-1111-4111-8111-111111111111", ID = "aaaaaaaa-0000-4000-8000-000000000001";
const key = crypto.notesKey(Buffer.alloc(32, 1).toString("base64")), other = Buffer.alloc(32, 2);
const content = { title: "Idée 🔐", body: "Ligne 1\nملاحظة", tags: ["perso"], items: [{ id: "a", text: "Œufs", done: true }] };
const row = (extra) => ({ id: ID, user_id: USER, color: "sky", ...extra });

test("an encrypted note comes back as typed, and its columns hold nothing readable", () => {
  const sealed = crypto.sealNote(content, USER, ID, key);
  assert.deepEqual([sealed.title, sealed.body, sealed.tags, sealed.items], ["", "", [], []]);
  assert.ok(!JSON.stringify(sealed).includes("perso"));
  const opened = crypto.openNote(row(sealed), key);
  for (const field of ["title", "body", "tags", "items"]) assert.deepEqual(opened[field], content[field]);
  assert.equal(opened.color, "sky");
});

test("the same note is never encrypted twice the same way", () => {
  assert.notEqual(crypto.encryptNote(content, USER, ID, key), crypto.encryptNote(content, USER, ID, key));
});

test("wrong key, missing key, other owner, other note or changed text: refused", () => {
  const sealed = row(crypto.sealNote(content, USER, ID, key));
  assert.throws(() => crypto.openNote(sealed, other));
  assert.throws(() => crypto.openNote(sealed, null));
  assert.throws(() => crypto.openNote({ ...sealed, user_id: ID }, key));
  assert.throws(() => crypto.openNote({ ...sealed, id: USER }, key));
  const parts = sealed.secret.split(".");
  const data = Buffer.from(parts[3], "base64url");
  data[0] ^= 1;
  assert.throws(() => crypto.openNote({ ...sealed, secret: [...parts.slice(0, 3), data.toString("base64url")].join(".") }, key));
});

test("an id sent in capitals opens with the lower-case id of the database", () => {
  const sealed = crypto.sealNote(content, USER, ID.toUpperCase(), key);
  assert.equal(crypto.openNote(row(sealed), key).title, content.title);
});

test("without a key notes stay as they were; a malformed key is an error", () => {
  assert.equal(crypto.notesKey(""), null);
  assert.deepEqual(crypto.sealNote(content, USER, ID, null), content);
  assert.equal(crypto.openNote(row({ ...content, secret: null }), key).title, content.title);
  assert.equal(crypto.openNote(row(content), null).title, content.title);
  assert.throws(() => crypto.notesKey("too-short"));
});

test("the longest note fits the database limit", () => {
  const items = Array.from({ length: LIMITS.items }, (_, i) => ({ id: "x".repeat(40), text: "م".repeat(LIMITS.item), done: false, i }));
  const big = { title: "م".repeat(LIMITS.title), body: "\u0001".repeat(LIMITS.body), tags: Array(LIMITS.tags).fill("م".repeat(LIMITS.tag)), items };
  assert.ok(crypto.encryptNote(big, USER, ID, key).length < 200000);
});

test("the push job encrypts the notes written before, once, and only when they did not change meanwhile", async () => {
  const rows = [row({ ...content, secret: null, updated_at: "a" }), row({ ...content, id: "aaaaaaaa-0000-4000-8000-000000000002", secret: null, updated_at: "a" })];
  let editDuringJob = true;
  const from = (table) => {
    const filters = [];
    let change = null;
    const query = {
      select: () => query, not: () => query, lte: () => query, order: () => query, limit: () => query,
      update: (value) => { change = value; return query; },
      eq: (column, value) => { filters.push([column, value]); return query; },
      is: (column, value) => { filters.push([column, value]); return query; },
      then: (resolve) => {
        const found = table === "notes" ? rows.filter((r) => filters.every(([column, value]) => (r[column] ?? null) === value)) : [];
        const data = found.map((r) => ({ ...r }));
        if (change) found.forEach((r) => Object.assign(r, change));
        else if (table === "notes" && editDuringJob) { editDuringJob = false; rows[1].updated_at = "b"; }
        resolve({ data, error: null });
      },
    };
    return query;
  };
  const before = { ...process.env };
  process.env.PUSH_CRON_SECRET = "s";
  process.env.NOTES_ENCRYPTION_KEY = key.toString("base64");
  try {
    const { GET } = sourceLoader({ "@/lib/supabase/admin": { createAdminClient: () => ({ from }) }, "@/lib/push": { pushReady: () => false, sendPush: async () => "ok" } })("src/app/api/cron/push/route.ts");
    const call = () => GET(new Request("http://localhost/api/cron/push", { headers: { authorization: "Bearer s" } }));
    await call();
    assert.equal(rows[0].body, "");
    assert.equal(crypto.openNote(rows[0], key).body, content.body);
    assert.equal(rows[1].secret, null);
    assert.equal(rows[1].body, content.body);
    const first = rows[0].secret;
    await call();
    assert.equal(rows[0].secret, first);
    assert.equal(crypto.openNote(rows[1], key).title, content.title);
  } finally {
    process.env = before;
  }
});
