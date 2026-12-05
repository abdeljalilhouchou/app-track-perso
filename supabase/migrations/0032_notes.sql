-- Notes: the person's own notebook, dated, with a colour, tags, a pin and an optional checklist.
-- Private to each account (row level security). The module is off until the person turns it on
-- in Profile > My modules. Additive only: review and apply manually.

begin;

create table if not exists public.notes_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- The id may come from the phone, so a note written offline is sent once even if sent twice.
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 5000),
  color text not null default 'none' check (color in ('none', 'yellow', 'green', 'pink', 'sky', 'violet')),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  pinned boolean not null default false,
  -- The checklist: [{ "id": "...", "text": "...", "done": false }], at most 60 items.
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60 and pg_column_size(items) <= 16384),
  note_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_not_empty check (char_length(title) > 0 or char_length(body) > 0 or jsonb_array_length(items) > 0)
);

create index if not exists notes_user_date_idx on public.notes (user_id, note_date desc, updated_at desc);

alter table public.notes_settings enable row level security;
alter table public.notes enable row level security;

drop policy if exists "notes_settings_owner" on public.notes_settings;
create policy "notes_settings_owner" on public.notes_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "notes_owner" on public.notes;
create policy "notes_owner" on public.notes
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

commit;
