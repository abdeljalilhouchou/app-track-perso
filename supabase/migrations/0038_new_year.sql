-- The New Year message: which year's message the person has answered, and the day the
-- streaks and averages of habits, meals and mood count from when they chose a fresh start (null:
-- the whole history). No entry is changed or deleted by either choice. Kept on the profile, so its row
-- level security and the two-factor policy (0036) already apply. Additive only: review and apply
-- manually, after 0037.

begin;

alter table public.profiles add column if not exists new_year_seen smallint;
alter table public.profiles add column if not exists fresh_start_on date;

alter table public.profiles drop constraint if exists profiles_new_year_seen_range;
alter table public.profiles add constraint profiles_new_year_seen_range
  check (new_year_seen is null or new_year_seen between 2020 and 2200);

commit;
