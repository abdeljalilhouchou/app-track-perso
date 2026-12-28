-- Goals: big long-term goals, each one a mountain climbed camp after camp. At most 5 at a time.
-- What already lives elsewhere is only linked, never copied: a habit (its days done), a savings goal
-- of Budget (its amounts), the longest run of Running, or the steps of a calisthenics skill.
-- "source_id" points to that row; it has no foreign key because the table depends on "kind". The app
-- reads it with the person's own rights, and says so when it was deleted.
-- Also lets the module be turned off in Profile > My modules, like the others (0037).
-- And keeps the order each person gives to the modules in the menus.
-- Run this before deploying the new version. The version online now keeps working after it.
-- Additive only: review and apply manually, after 0044.

begin;

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  icon text not null check (char_length(icon) between 1 and 40),
  color text not null check (color in ('amber', 'green', 'rose', 'blue', 'violet')),
  why text not null default '' check (char_length(why) <= 120),
  kind text not null check (kind in ('habit', 'savings', 'run', 'skill', 'count', 'steps')),
  source_id uuid,
  -- What is counted, for a number kept by hand ("livres").
  unit text not null default '' check (char_length(unit) <= 16),
  -- Where the climb starts from, where it ends, and where a number kept by hand stands.
  start_value numeric(12, 2) not null default 0 check (start_value >= 0),
  target numeric(12, 2) check (target > 0),
  current_value numeric(12, 2) not null default 0 check (current_value >= 0),
  -- The share already done on the first day (savings, skill), so that the pace is fair.
  start_share numeric(6, 5) not null default 0 check (start_share between 0 and 1),
  -- [{ id, text, done }], at most 12.
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and pg_column_size(steps) <= 8000),
  started_on date not null,
  due_on date not null,
  -- Which mountain of the range.
  peak smallint not null default 0 check (peak between 0 and 4),
  status text not null default 'active' check (status in ('active', 'paused', 'reached')),
  reached_on date,
  -- The camp chosen for a week in the weekly review: its Monday, and the share of the path to reach.
  week_on date,
  week_share numeric(6, 5) check (week_share between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_on > started_on),
  check ((status = 'reached') = (reached_on is not null)),
  check ((week_on is null) = (week_share is null)),
  check ((kind in ('habit', 'savings', 'skill')) = (source_id is not null)),
  check (kind not in ('habit', 'run', 'count') or target is not null)
);

create index if not exists goals_user_idx on public.goals (user_id, status, created_at);
-- One goal under way per mountain, so never more than five.
create unique index if not exists goals_active_peak_idx on public.goals (user_id, peak) where status = 'active';

alter table public.goals enable row level security;

drop policy if exists "goals_owner" on public.goals;
create policy "goals_owner" on public.goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Two-factor accounts: the code is needed here too (see 0036).
drop policy if exists "mfa_required" on public.goals;
create policy "mfa_required" on public.goals
  as restrictive for all to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));

alter table public.profiles drop constraint if exists profiles_modules_off_known;
alter table public.profiles add constraint profiles_modules_off_known
  check (modules_off <@ array['nutrition', 'humeur', 'sommeil', 'bilan', 'objectifs']::text[] and cardinality(modules_off) <= 5);

-- Empty: the app's own order. A module missing from the list comes last.
alter table public.profiles add column if not exists modules_order text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_modules_order_known;
alter table public.profiles add constraint profiles_modules_order_known
  check (modules_order <@ array['nutrition', 'humeur', 'sommeil', 'bilan', 'objectifs', 'budget', 'notes', 'journal']::text[] and cardinality(modules_order) <= 8);

commit;
