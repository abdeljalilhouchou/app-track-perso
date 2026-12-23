-- Notes encryption: "secret" holds the title, text, tags and checklist, encrypted by the server
-- (AES-256-GCM, src/lib/notes-crypto.ts). The key is NOTES_ENCRYPTION_KEY in the host's
-- environment and is never stored here. An encrypted note has empty title, body, tags and items.
-- Order: run this first, then set the key and redeploy. The 15-minute push job then encrypts the
-- notes already written. Without the key, notes work as before, unencrypted.
-- Keep a copy of the key: without it, encrypted notes cannot be recovered.
-- Additive only: review and apply manually in the SQL editor, after 0039.

begin;

alter table public.notes
  add column if not exists secret text check (char_length(secret) <= 200000);

-- An encrypted note has nothing in the readable columns.
alter table public.notes drop constraint if exists notes_not_empty;
alter table public.notes add constraint notes_not_empty
  check (secret is not null or char_length(title) > 0 or char_length(body) > 0 or jsonb_array_length(items) > 0);

commit;
