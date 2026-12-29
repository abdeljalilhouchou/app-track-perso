-- The logbook of a goal: one page per camp reached, with its day, a sentence and a photo.
-- The sentence is encrypted by the server like the notes and the journal ("secret").
-- Photos live in a private bucket: each person only reaches their own folder, and the app shows
-- them with links that expire.
-- Run this before deploying the new version. The version online now keeps working after it.
-- Additive only: review and apply manually, after 0045.

begin;

create table if not exists public.goal_pages (
  goal_id uuid not null references public.goals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- "start", "top", or the camp: its number on the way, or the id of its step.
  camp text not null check (char_length(camp) between 1 and 40),
  reached_on date not null,
  note text not null default '' check (char_length(note) <= 200),
  secret text check (char_length(secret) <= 2000),
  -- Where the photo is in the bucket: person / goal / file.
  photo text check (char_length(photo) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (goal_id, camp)
);

create index if not exists goal_pages_user_idx on public.goal_pages (user_id);

alter table public.goal_pages enable row level security;

drop policy if exists "goal_pages_owner" on public.goal_pages;
create policy "goal_pages_owner" on public.goal_pages
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.goals where goals.id = goal_id and goals.user_id = (select auth.uid()))
  );

-- Two-factor accounts: the code is needed here too (see 0036).
drop policy if exists "mfa_required" on public.goal_pages;
create policy "mfa_required" on public.goal_pages
  as restrictive for all to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));

-- 3 MB at most: the app reduces a photo before it sends it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('goal-photos', 'goal-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "goal_photos_owner" on storage.objects;
create policy "goal_photos_owner" on storage.objects
  for all to authenticated
  using (bucket_id = 'goal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.mfa_satisfied()))
  with check (bucket_id = 'goal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.mfa_satisfied()));

commit;
