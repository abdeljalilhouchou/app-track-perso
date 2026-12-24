-- A partial fresh start: what does not count from profiles.fresh_start_on, as { key: date or null }.
-- A key is a habit's id, 'nutrition' (meals) or 'humeur' (mood); null means the whole history, a date
-- means an earlier fresh start that carries on. Empty: everything counts from fresh_start_on, as
-- before. No habit, check-in, meal or mood entry is changed or deleted. Kept on the profile, so its
-- row level security and the two-factor policy (0036) already apply. Additive only: review and apply
-- manually, after 0041.

begin;

alter table public.profiles add column if not exists fresh_start_kept jsonb not null default '{}'::jsonb;

alter table public.profiles drop constraint if exists profiles_fresh_start_kept_object;
alter table public.profiles add constraint profiles_fresh_start_kept_object
  check (jsonb_typeof(fresh_start_kept) = 'object' and length(fresh_start_kept::text) <= 60000);

commit;
