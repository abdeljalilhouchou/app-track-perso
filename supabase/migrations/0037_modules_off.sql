-- Meals, Mood, Sleep and Weekly review can be turned off in Profile > My modules. They are on
-- unless the person turned them off, so nobody loses a page when this runs. Turning one off only
-- hides it: no data is deleted. Kept on the profile, so its row level security and the two-factor
-- policy (0036) already apply. Additive only: review and apply manually, after 0036.

begin;

alter table public.profiles add column if not exists modules_off text[] not null default '{}';

alter table public.profiles drop constraint if exists profiles_modules_off_known;
alter table public.profiles add constraint profiles_modules_off_known
  check (modules_off <@ array['nutrition', 'humeur', 'sommeil', 'bilan']::text[] and cardinality(modules_off) <= 4);

commit;
