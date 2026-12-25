-- Days off: public holidays, vacations and single days when chosen habits rest, so that a day without
-- class neither counts as missed nor breaks a streak. One object on the profile:
--   { country, skipped, moved, breaks, rest, days }
-- (see src/lib/days-off.ts). Empty: every habit is due as before. No habit or check-in is changed or
-- deleted. Kept on the profile, so its row level security and the two-factor policy (0036) already
-- apply. Additive only: review and apply manually, after 0042.

begin;

alter table public.profiles add column if not exists days_off jsonb not null default '{}'::jsonb;

alter table public.profiles drop constraint if exists profiles_days_off_object;
alter table public.profiles add constraint profiles_days_off_object
  check (jsonb_typeof(days_off) = 'object' and length(days_off::text) <= 100000);

commit;
