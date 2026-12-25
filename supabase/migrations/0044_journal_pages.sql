-- Journal: longer pages, moments noted during the day, starred pages, and encryption at rest.
-- "secret" holds the text, the intention and the moments, encrypted by the server (AES-256-GCM,
-- src/lib/evening-crypto.ts) with the same key as the notes (NOTES_ENCRYPTION_KEY, never stored
-- here). An encrypted page has an empty body, intention and moments. The 15-minute push job
-- encrypts the pages already written. Without the key, pages stay readable, as before.
-- Run this before deploying the new version. The version online now keeps working after it.
-- Additive only (the text limit grows from 280 to 3000): review and apply manually, after 0043.

begin;

alter table public.evening_entries
  -- [{ id, at, text }], at most 20; empty once encrypted.
  add column if not exists moments jsonb not null default '[]'::jsonb
    check (jsonb_typeof(moments) = 'array' and pg_column_size(moments) <= 24000),
  add column if not exists starred boolean not null default false,
  -- False while the day only holds moments; every page written until now was closed.
  add column if not exists closed boolean not null default true,
  add column if not exists secret text check (char_length(secret) <= 60000);

alter table public.evening_entries drop constraint if exists evening_entries_body_check;
alter table public.evening_entries add constraint evening_entries_body_check
  check (char_length(body) <= 3000);

-- Two questions that start from the day itself: its sport and its habits.
alter table public.evening_entries drop constraint if exists evening_entries_prompt_check;
alter table public.evening_entries add constraint evening_entries_prompt_check
  check (prompt in ('good', 'win', 'thanks', 'stuck', 'sport', 'habits'));

commit;
