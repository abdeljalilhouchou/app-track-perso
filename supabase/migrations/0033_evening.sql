-- Journal (evening): once a day, the person closes the day with a rating, one sentence and an
-- intention for tomorrow. The day's figures (water, habits, sport, meals, spending) are kept with
-- the entry, so the notebook reads fast. Private to each account (row level security); the module
-- is off until the person turns it on in Profile > My modules. Additive only: review and apply manually.

begin;

create table if not exists public.evening_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- One entry per day: saving twice (a retry, the offline outbox) keeps one entry.
create table if not exists public.evening_entries (
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  rating smallint check (rating between 1 and 5),
  prompt text not null default 'good' check (prompt in ('good', 'win', 'thanks', 'stuck')),
  body text not null default '' check (char_length(body) <= 280),
  intention text not null default '' check (char_length(intention) <= 120),
  intention_done boolean not null default false,
  -- The day's figures when the entry was saved: { water, habits, mood, sport, meals, spent }.
  facts jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object' and pg_column_size(facts) <= 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, entry_date)
);

alter table public.evening_settings enable row level security;
alter table public.evening_entries enable row level security;

drop policy if exists "evening_settings_owner" on public.evening_settings;
create policy "evening_settings_owner" on public.evening_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "evening_entries_owner" on public.evening_entries;
create policy "evening_entries_owner" on public.evening_entries
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The sending job may now log the evening reminder and the morning intention.
alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('habits', 'streak', 'mood', 'sleep', 'water', 'review', 'test', 'budget', 'income', 'bills', 'recap', 'evening', 'intention'));

commit;
