import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import sharp from "sharp";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const F = load("src/lib/friends.ts");
const { friendsFr, friendsEn, friendsAr } = load("src/lib/i18n/modules/friends.ts");
const sql = readFileSync("supabase/migrations/0048_friends.sql", "utf8");
const H = "a1a1a1a1-0000-4000-8000-000000000001", G = "90a10000-0000-4000-8000-000000000001", TOKEN = "0123456789abcdef0123456789abcdef";

const workout = (id, date, minutes, discipline) => ({ id, workout_date: date, duration_minutes: minutes, discipline, created_at: `${date}T10:00:00Z` });
const habit = { id: H, name: "Lecture", kind: "check", scheduled_days: [1, 2, 3, 4, 5, 6, 7], target_per_week: 7, created_at: "2026-11-01T08:00:00Z" };
const rows = {
  // Thursday 24 December 2026; the week starts on Monday 21.
  workouts: [workout("a", "2026-12-21", 40, "running"), workout("b", "2026-12-24", 30, "strength"), workout("c", "2026-12-23", 25, null), workout("d", "2026-12-15", 50, "running"), workout("e", "2026-12-19", 60, "running")],
  km: new Map([["a", 6.24], ["d", 8], ["e", 9]]), habits: [habit],
  logs: ["2026-12-22", "2026-12-23", "2026-12-24"].map((log_date) => ({ habit_id: H, log_date, created_at: `${log_date}T20:00:00Z` })), goals: [{ id: G, name: "Permis", share: 0.459 }],
};
const today = "2026-12-24";

test("nothing is shown when nothing is shared, whatever the rows hold", () => {
  assert.deepEqual(F.weekOf(rows, [], today), { minutes: null, change: null, activeDays: 0, lines: [], moments: [] });
});

test("only what is shared counts, in the figures, the days and the news", () => {
  const run = F.weekOf(rows, ["running"], today);
  assert.deepEqual(run.minutes, [40, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(run.lines, [{ share: "running", kind: "run", n: 1, km: 6.2 }]);
  assert.deepEqual([run.activeDays, run.moments.length], [1, 0]);
  // Last week up to the same Thursday: the run of Saturday 19 is left out.
  assert.equal(run.change, -10);
  assert.ok(!JSON.stringify(F.weekOf(rows, ["strength"], today)).includes("Lecture"));
  const read = F.weekOf(rows, [`habit:${H}`], today);
  assert.equal(read.minutes, null, "no minutes without a sport");
  assert.deepEqual(read.lines, [{ share: `habit:${H}`, kind: "habit", name: "Lecture", streak: 3, weekly: false }]);
  assert.deepEqual([read.activeDays, read.moments.map((moment) => moment.kind)], [3, ["habit"]]);
  assert.deepEqual(F.weekOf(rows, [`goal:${G}`], today).lines, [{ share: `goal:${G}`, kind: "goal", name: "Permis", percent: 45 }]);
  assert.deepEqual(F.weekOf(rows, ["general"], today).lines, [{ share: "general", kind: "sport", sport: "general", n: 1 }], "a workout without a discipline");
  assert.deepEqual(F.weekOf(rows, ["habit:b1a1a1a1-0000-4000-8000-000000000001"], today).lines, [], "a deleted habit");
});

test("a habit to avoid gives its streak but no active day", () => {
  const week = F.weekOf({ ...rows, habits: [{ ...habit, kind: "avoid" }], logs: [] }, [`habit:${H}`], today);
  assert.equal(week.activeDays, 0); assert.equal(week.moments.length, 0); assert.ok(week.lines[0].streak > 0);
});

test("private things have no word to be shared with, in the app and in the database", () => {
  for (const word of ["mood", "humeur", "journal", "notes", "weight", "poids", "sleep", "budget", "habit:x", `mood:${H}`, `habit:${H},mood`, null, 3]) assert.ok(!F.isShare(word), String(word));
  assert.deepEqual(F.readShares(["running", "mood", "running", `goal:${G}`, 4]), ["running", `goal:${G}`]);
  assert.deepEqual(F.readShares("running"), []);
  const known = new RegExp(sql.match(/array_to_string\(shares, ','\) ~ '([^']+)'/)[1]);
  for (const list of [[], [...F.SPORTS], ["running", `habit:${H}`, `goal:${G}`]]) assert.ok(known.test(list.join(",")), list.join());
  for (const list of [["mood"], ["running", "weight"], [`habit:${H}x`]]) assert.ok(!known.test(list.join(",")), list.join());
});

test("every new table asks for the two-factor code and starts closed", () => {
  const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((match) => match[1]);
  assert.equal(tables.length, 4);
  const mfa = sql.match(/foreach r in array array\[([^\]]+)\]/)[1], revoked = sql.match(/revoke all on (public\.friends,[^;]+) from anon, authenticated/)[1];
  for (const table of tables) { assert.ok(sql.includes(`alter table public.${table} enable row level security`), table); assert.ok(mfa.includes(`'${table}'`), table); assert.ok(revoked.includes(`public.${table}`), table); }
  for (const [body] of sql.matchAll(/security definer[\s\S]*?\$\$;/g)) assert.ok(body.includes("mfa_satisfied()") && body.includes("set search_path = ''"));
});

test("an invitation is read from what people paste", () => {
  const link = `https://app.example${F.invitePath(TOKEN)}`;
  for (const text of [link, ` ${link} `, `Rejoins-moi ! ${link}\nà demain`, `${link}?x=1`, TOKEN, TOKEN.toUpperCase()]) assert.equal(F.readToken(text), TOKEN, text);
  for (const text of ["", "https://app.example/amis", `${link}0`, "0123"]) assert.equal(F.readToken(text), null, text);
});

test("the token of an invitation never reaches the statistics", () => {
  const { cleanPath } = load("src/lib/analytics-id.ts");
  assert.equal(cleanPath(F.invitePath(TOKEN)), "/amis/invitation/:token");
  assert.equal(cleanPath(`/amis/${H}/partage`), "/amis/:id/partage");
});

test("the QR code is read back by a scanner", async () => {
  const { qrPath } = load("src/lib/qr.ts"), Z = createRequire(import.meta.url)("@zxing/library");
  const url = `https://app-track-perso.vercel.app${F.invitePath(TOKEN)}`, { path, size } = qrPath(url);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="-3 -3 ${size + 6} ${size + 6}"><rect x="-3" y="-3" width="100%" height="100%" fill="#fff"/><path fill="#12121c" fill-rule="evenodd" d="${path}"/></svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const grey = new Uint8ClampedArray(info.width * info.height).map((_, i) => data[i * info.channels]);
  const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(grey, info.width, info.height)));
  assert.equal(new Z.QRCodeReader().decode(bitmap).getText(), url);
});

test("a challenge counts from its first day to its last, week after week", () => {
  const sums = F.challengeSums([{ date: "2026-12-09", value: 50 }, { date: "2026-12-10", value: 5.25 }, { date: "2026-12-24", value: 3 }], [{ date: "2026-12-14", value: 8 }, { date: "2026-12-25", value: 9 }], "2026-12-10", "2027-02-10", today);
  assert.deepEqual([sums.mine, sums.theirs], [8.3, 8]);
  assert.deepEqual(sums.weeks, [{ monday: "2026-12-07", mine: 5.3, theirs: 0 }, { monday: "2026-12-14", mine: 0, theirs: 8 }, { monday: "2026-12-21", mine: 3, theirs: 0 }]);
  const over = F.challengeSums([{ date: "2026-12-24", value: 3 }], [], "2026-12-01", "2026-12-20", today);
  assert.deepEqual([over.mine, over.weeks.at(-1).monday], [0, "2026-12-14"], "nothing after its end");
  assert.equal(F.challengeSums([], [], "2026-01-01", "2026-12-31", today).weeks.length, 8);
  assert.deepEqual(F.readChallenge({ kind: "run", target: 100, days: 60 }), { kind: "run", target: 100, days: 60 });
  for (const bad of [{ kind: "weight", target: 5, days: 30 }, { kind: "run", target: 0, days: 30 }, { kind: "run", target: 1.5, days: 30 }, { kind: "workouts", target: 501, days: 30 }, { kind: "run", target: 10, days: 400 }, null]) assert.equal(F.readChallenge(bad), null);
});

test("initials for a round without a photo", () => {
  assert.deepEqual(["Sara", "abdel jalil", "L", "  "].map(F.initials), ["SA", "AJ", "L", ""]);
});

test("every sentence exists in the three languages with the same blanks", () => {
  const flat = (node, path = "") => typeof node === "string" ? [[path, node]] : Object.entries(node).flatMap(([key, value]) => flat(value, path ? `${path}.${key}` : key));
  const fr = new Map(flat(friendsFr)), blanks = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join();
  for (const dict of [friendsEn, friendsAr]) {
    const other = new Map(flat(dict));
    for (const [key, text] of fr) { assert.ok(other.get(key)?.trim(), key); if (!/\.(zero|one)$/.test(key)) assert.equal(blanks(other.get(key)), blanks(text), key); }
  }
  // Arabic counts in six ways.
  for (const key of ["home.activeDays", "line.sorties", "line.seances", "line.streak", "line.weeks", "invite.pending", "challenge.weeks"]) for (const form of ["zero", "one", "two", "few", "many", "other"]) assert.ok(new Map(flat(friendsAr)).get(`${key}.${form}`), `${key}.${form}`);
});
