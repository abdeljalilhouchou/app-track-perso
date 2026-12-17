import test from "node:test";
import assert from "node:assert/strict";
import { sourceLoader } from "./test-source-loader.mjs";

const load = sourceLoader();
const notes = load("src/lib/notes.ts");
const core = load("src/lib/offline/outbox-core.ts");

const ID = "aaaaaaaa-0000-4000-8000-000000000001";
const note = (id, extra = {}) => notes.toNote({ id, title: "", body: "", color: "none", tags: [], pinned: false, items: [], note_date: "2026-12-05", created_at: "2026-12-05T08:00:00Z", updated_at: "2026-12-05T08:00:00Z", ...extra });

test("tags are stored without #, accents or spaces", () => {
  assert.equal(notes.normalizeTag("#Idée"), "idee");
  assert.equal(notes.normalizeTag("  À faire  "), "a-faire");
  assert.equal(notes.normalizeTag("###"), "");
  assert.equal(notes.normalizeTag("x".repeat(40)).length, 24);
});

test("a note from the database keeps known fields only", () => {
  const value = notes.toNote({ id: ID, title: "T", color: "red", tags: ["Travail", "travail", 3], items: [{ id: "a", text: "Lait", done: true }, { text: "  " }, null], pinned: "yes", note_date: "2026-12-05" });
  assert.equal(value.color, "none");
  assert.deepEqual(value.tags, ["travail"]);
  assert.deepEqual(value.items, [{ id: "a", text: "Lait", done: true }]);
  assert.equal(value.pinned, false);
});

test("validation: an empty note or a bad id is refused, the rest is cleaned", () => {
  assert.equal(notes.validateNoteInput({ id: ID, note_date: "2026-12-05", title: " ", body: "  " }), null);
  assert.equal(notes.validateNoteInput({ id: "nope", note_date: "2026-12-05", body: "x" }), null);
  assert.equal(notes.validateNoteInput({ id: ID, note_date: "05/12/2026", body: "x" }), null);
  assert.equal(notes.validateNoteInput({ id: ID, note_date: "2026-12-05", body: "x", color: "red" }), null);
  assert.equal(notes.validateNoteInput({ id: ID, note_date: "2026-12-05", body: "x".repeat(5001) }), null);
  assert.equal(notes.validateNoteInput({ id: ID, note_date: "2026-12-05", body: "x", tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }), null);
  const input = notes.validateNoteInput({ id: ID, note_date: "2026-12-05", title: "  Courses ", body: "Liste\n\n", tags: ["#Perso", "perso"], items: [{ id: "bad id!", text: " Pain ", done: true }, { text: "" }], pinned: true, extra: 1 });
  assert.deepEqual(input, { id: ID, title: "Courses", body: "Liste", color: "none", tags: ["perso"], pinned: true, items: [{ id: "i0", text: "Pain", done: true }], note_date: "2026-12-05" });
  assert.ok(notes.validateNoteInput({ id: ID, note_date: "2026-12-05", items: [{ id: "a", text: "Lait" }] }), "a checklist alone is a note");
});

test("checklist progress and order: done items go to the bottom", () => {
  const items = [{ id: "a", text: "A", done: true }, { id: "b", text: "B", done: false }, { id: "c", text: "C", done: false }];
  assert.deepEqual(notes.checklistProgress(items), { done: 1, total: 3, share: 1 / 3 });
  assert.equal(notes.checklistProgress([]), null);
  assert.deepEqual(notes.sortItems(items).map((item) => item.id), ["b", "c", "a"]);
});

test("heading: the title, or the first words of the text or the list", () => {
  assert.equal(notes.noteHeading({ title: " Idée ", body: "x", items: [] }), "Idée");
  assert.equal(notes.noteHeading({ title: "", body: "\n  Appeler le garage\nsuite", items: [] }), "Appeler le garage");
  assert.equal(notes.noteHeading({ title: "", body: "", items: [{ id: "a", text: "Lait", done: false }] }), "Lait");
  assert.equal(notes.noteHeading({ title: "", body: "a".repeat(80), items: [] }).length, 58);
});

test("groups: pinned first, then day by day, newest first", () => {
  const list = [
    note("aaaaaaaa-0000-4000-8000-000000000002", { body: "old", note_date: "2026-12-03" }),
    note("aaaaaaaa-0000-4000-8000-000000000003", { body: "pin", pinned: true, note_date: "2026-11-01" }),
    note("aaaaaaaa-0000-4000-8000-000000000004", { body: "a", updated_at: "2026-12-05T09:00:00Z" }),
    note("aaaaaaaa-0000-4000-8000-000000000005", { body: "b", updated_at: "2026-12-05T10:00:00Z" }),
  ];
  const groups = notes.groupNotes(list);
  assert.deepEqual(groups.pinned.map((item) => item.body), ["pin"]);
  assert.deepEqual(groups.days.map((group) => [group.day, group.notes.map((item) => item.body)]), [["2026-12-05", ["b", "a"]], ["2026-12-03", ["old"]]]);
});

test("tag counts, most used first", () => {
  const list = [note(ID, { body: "x", tags: ["perso", "travail"] }), note("aaaaaaaa-0000-4000-8000-000000000002", { body: "y", tags: ["travail"] })];
  assert.deepEqual(notes.tagCounts(list), [{ tag: "travail", count: 2 }, { tag: "perso", count: 1 }]);
});

test("search: every word, accents ignored, in the text, the list and the tags; scopes", () => {
  const list = [
    note(ID, { title: "Garagiste", body: "Rachid, Maârif" }),
    note("aaaaaaaa-0000-4000-8000-000000000002", { body: "Vidange au garage", tags: ["perso"], note_date: "2026-11-12" }),
    note("aaaaaaaa-0000-4000-8000-000000000003", { title: "Valise", items: [{ id: "a", text: "Chargeur", done: false }], pinned: true }),
  ];
  assert.equal(notes.searchNotes(list, "GARAG").length, 2);
  assert.equal(notes.searchNotes(list, "maarif").length, 1);
  assert.equal(notes.searchNotes(list, "garage vidange").length, 1);
  assert.equal(notes.searchNotes(list, "chargeur")[0].title, "Valise");
  assert.equal(notes.searchNotes(list, "#perso").length, 1);
  assert.equal(notes.searchNotes(list, "", "month", "2026-12-05").length, 2);
  assert.equal(notes.searchNotes(list, "", "lists").length, 1);
  assert.equal(notes.searchNotes(list, "", "pinned").length, 1);
  assert.equal(notes.matchingLine(list[1], "garage"), "Vidange au garage");
  assert.equal(notes.matchingLine(list[2], "charg"), "Chargeur");
});

test("outbox: a note written offline is kept once per id, read back safely", () => {
  const input = { id: ID, note_date: "2026-12-05", body: "v1" };
  let list = core.addEntry([], { kind: "note", input }, "e1", 1);
  list = core.addEntry(list, { kind: "note", input: { ...input, body: "v2" } }, "e2", 2);
  assert.equal(list.length, 1);
  assert.equal(core.pendingNotes(list)[0].body, "v2");
  assert.equal(core.parseOutbox([{ id: "x", at: 1, kind: "note", input: { id: ID } }]).length, 0, "a note without its day is dropped");
  assert.equal(core.parseOutbox(JSON.parse(JSON.stringify(list))).length, 1);
});

test("a note that seems to hold a secret is spotted", () => {
  const n = sourceLoader()("src/lib/notes.ts");
  assert.equal(n.looksLikeSecret("mdp : Soleil42"), true);
  assert.equal(n.looksLikeSecret("Code PIN = 1234"), true);
  assert.equal(n.looksLikeSecret("carte 4970 1012 3456 7890"), n.looksLikeSecret("4970101234567890"));
  assert.equal(n.looksLikeSecret("4111 1111 1111 1111"), true);
  assert.equal(n.looksLikeSecret("FR76 3000 6000 0112 3456 7890 189"), true);
  assert.equal(n.looksLikeSecret("Acheter des épinards et du pain"), false);
  assert.equal(n.looksLikeSecret("Penser à changer le mot de passe du wifi"), false);
  assert.equal(n.looksLikeSecret("Spinning: 45 min"), false);
});

test("note reminder: optional, a real time, cleared with null", () => {
  const base = { id: "3f2a8c1e-0b7d-4e7a-9c1f-1a2b3c4d5e6f", note_date: "2026-12-17", title: "Dentiste" };
  assert.equal("remind_at" in notes.validateNoteInput(base), false);
  assert.equal(notes.validateNoteInput({ ...base, remind_at: "2026-12-18T08:30:00.000Z" }).remind_at, "2026-12-18T08:30:00.000Z");
  assert.equal(notes.validateNoteInput({ ...base, remind_at: null }).remind_at, null);
  assert.equal(notes.validateNoteInput({ ...base, remind_at: "demain" }), null);
  assert.equal(notes.parseRemindAt("2040-01-01T00:00:00Z", Date.parse("2026-12-17T00:00:00Z")), null);
});
