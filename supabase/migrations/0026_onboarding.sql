-- The app guide: what each person has already seen (welcome screens, each module's tour,
-- the first-steps card) and the modules they put first. Additive only: review and apply manually.
-- Until this runs, the app remembers it in the browser instead.

begin;

alter table public.profiles add column if not exists onboarding jsonb not null default '{}'::jsonb;

alter table public.profiles drop constraint if exists profiles_onboarding_object;
alter table public.profiles add constraint profiles_onboarding_object
  check (jsonb_typeof(onboarding) = 'object' and pg_column_size(onboarding) <= 4096);

commit;
