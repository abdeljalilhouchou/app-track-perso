-- Friends: invite someone with a link that works once, choose what each friend sees, encourage
-- them, and share a challenge (kilometres or workouts counted together).
-- Nothing is shared by default. The other tables stay closed: no policy here lets a friend read a
-- habit, a workout or a goal. The server reads what was shared and gives only a summary of it.
-- Mood, journal, notes, weight, sleep, meals and budget have no word in the list of what can be shared.
-- Also adds "amis" to the modules that can be turned off (0037) and moved (0045).
-- Run this before deploying the new version. The version online now keeps working after it.
-- Additive only: review and apply manually, after 0047.

begin;

-- One row per direction: what "user_id" shows to "friend_id".
create table if not exists public.friends (
  user_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null references auth.users(id) on delete cascade,
  -- 'running', 'strength', 'calisthenics', 'general', 'habit:<id>' or 'goal:<id>'.
  shares text[] not null default '{}'
    check (cardinality(shares) <= 60 and array_to_string(shares, ',') ~ '^((running|strength|calisthenics|general|(habit|goal):[0-9a-f-]{36})(,|$))*$'),
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
create index if not exists friends_friend_idx on public.friends (friend_id);

-- The link carries the token. It works once, for seven days.
create table if not exists public.friend_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null
);
create index if not exists friend_invites_user_idx on public.friend_invites (user_id, created_at desc);

-- One encouragement a day from one friend to another.
create table if not exists public.friend_cheers (
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  cheered_on date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id, cheered_on),
  check (from_id <> to_id)
);
create index if not exists friend_cheers_to_idx on public.friend_cheers (to_id, cheered_on);

-- A challenge starts once the other person accepts it. One at a time between two friends.
create table if not exists public.friend_challenges (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  other_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('run', 'workouts')),
  target numeric(8, 2) not null check (target between 1 and 10000),
  started_on date not null,
  due_on date not null,
  status text not null default 'proposed' check (status in ('proposed', 'active')),
  created_at timestamptz not null default now(),
  check (created_by <> other_id),
  check (due_on > started_on and due_on <= started_on + 370)
);
create unique index if not exists friend_challenges_pair_idx on public.friend_challenges (least(created_by, other_id), greatest(created_by, other_id));
create index if not exists friend_challenges_other_idx on public.friend_challenges (other_id);

alter table public.friends enable row level security;
alter table public.friend_invites enable row level security;
alter table public.friend_cheers enable row level security;
alter table public.friend_challenges enable row level security;

-- The API may only touch what the policies below speak of: becoming friends, for instance, goes
-- through accept_friend_invite, never through an insert.
revoke all on public.friends, public.friend_invites, public.friend_cheers, public.friend_challenges from anon, authenticated;
grant select, update (shares) on public.friends to authenticated;
grant select, delete, insert (user_id) on public.friend_invites to authenticated;
grant select, insert (from_id, to_id, cheered_on) on public.friend_cheers to authenticated;
grant select, delete, insert (created_by, other_id, kind, target, started_on, due_on), update (status) on public.friend_challenges to authenticated;
grant all on public.friends, public.friend_invites, public.friend_cheers, public.friend_challenges to service_role;

drop policy if exists "friends_read_own" on public.friends;
create policy "friends_read_own" on public.friends
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "friends_choose_shares" on public.friends;
create policy "friends_choose_shares" on public.friends
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "friend_invites_owner" on public.friend_invites;
create policy "friend_invites_owner" on public.friend_invites
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "friend_cheers_read" on public.friend_cheers;
create policy "friend_cheers_read" on public.friend_cheers
  for select to authenticated using ((select auth.uid()) in (from_id, to_id));
drop policy if exists "friend_cheers_send" on public.friend_cheers;
create policy "friend_cheers_send" on public.friend_cheers
  for insert to authenticated with check (
    (select auth.uid()) = from_id and cheered_on between current_date - 1 and current_date + 1
    and exists (select 1 from public.friends f where f.user_id = from_id and f.friend_id = to_id)
  );

drop policy if exists "friend_challenges_read" on public.friend_challenges;
create policy "friend_challenges_read" on public.friend_challenges
  for select to authenticated using ((select auth.uid()) in (created_by, other_id));
drop policy if exists "friend_challenges_propose" on public.friend_challenges;
create policy "friend_challenges_propose" on public.friend_challenges
  for insert to authenticated with check (
    (select auth.uid()) = created_by
    -- Never from a day in the past: accepting must not reveal what was done before.
    and started_on >= current_date - 1
    and exists (select 1 from public.friends f where f.user_id = created_by and f.friend_id = other_id)
  );
drop policy if exists "friend_challenges_accept" on public.friend_challenges;
create policy "friend_challenges_accept" on public.friend_challenges
  for update to authenticated using ((select auth.uid()) = other_id) with check ((select auth.uid()) = other_id);
drop policy if exists "friend_challenges_leave" on public.friend_challenges;
create policy "friend_challenges_leave" on public.friend_challenges
  for delete to authenticated using ((select auth.uid()) in (created_by, other_id));

-- Two-factor accounts: the code is needed here too (see 0036).
do $$
declare
  r text;
begin
  foreach r in array array['friends', 'friend_invites', 'friend_cheers', 'friend_challenges'] loop
    execute format('drop policy if exists "mfa_required" on public.%I', r);
    execute format('create policy "mfa_required" on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))', r);
  end loop;
end;
$$;

-- Who sent a link, for the person who opened it. The answer is the name and the photo, nothing else.
create or replace function public.friend_invite_info(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.friend_invites;
  who record;
begin
  if me is null or not public.mfa_satisfied() then raise insufficient_privilege; end if;
  select * into invite from public.friend_invites where token = p_token;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if invite.user_id = me then return jsonb_build_object('status', 'self'); end if;
  if exists (select 1 from public.friends where user_id = me and friend_id = invite.user_id) then
    return jsonb_build_object('status', 'already', 'friend', invite.user_id);
  end if;
  if invite.used_at is not null then return jsonb_build_object('status', 'used'); end if;
  if invite.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  select display_name, avatar_url into who from public.profiles where id = invite.user_id;
  return jsonb_build_object('status', 'open', 'name', who.display_name, 'avatar', who.avatar_url);
end;
$$;

-- Accepts a link: both become friends, sharing nothing yet, and the link stops working.
create or replace function public.accept_friend_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.friend_invites;
begin
  if me is null or not public.mfa_satisfied() then raise insufficient_privilege; end if;
  -- Two people opening the same link at the same moment: the second waits, then finds it used.
  select * into invite from public.friend_invites where token = p_token for update;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if invite.user_id = me then return jsonb_build_object('status', 'self'); end if;
  if exists (select 1 from public.friends where user_id = me and friend_id = invite.user_id) then
    return jsonb_build_object('status', 'already', 'friend', invite.user_id);
  end if;
  if invite.used_at is not null then return jsonb_build_object('status', 'used'); end if;
  if invite.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  if (select count(*) from public.friends where user_id = me) >= 30
    or (select count(*) from public.friends where user_id = invite.user_id) >= 30 then
    return jsonb_build_object('status', 'full');
  end if;
  insert into public.friends (user_id, friend_id) values (me, invite.user_id), (invite.user_id, me) on conflict do nothing;
  update public.friend_invites set used_at = now(), used_by = me where id = invite.id;
  return jsonb_build_object('status', 'ok', 'friend', invite.user_id);
end;
$$;

-- Ends a friendship on both sides at once, with the encouragements and the challenge between the two.
create or replace function public.remove_friend(p_friend uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not public.mfa_satisfied() then raise insufficient_privilege; end if;
  delete from public.friends where (user_id = me and friend_id = p_friend) or (user_id = p_friend and friend_id = me);
  delete from public.friend_cheers where (from_id = me and to_id = p_friend) or (from_id = p_friend and to_id = me);
  delete from public.friend_challenges where (created_by = me and other_id = p_friend) or (created_by = p_friend and other_id = me);
end;
$$;

revoke all on function public.friend_invite_info(text), public.accept_friend_invite(text), public.remove_friend(uuid) from public, anon;
grant execute on function public.friend_invite_info(text), public.accept_friend_invite(text), public.remove_friend(uuid) to authenticated;

alter table public.profiles drop constraint if exists profiles_modules_off_known;
alter table public.profiles add constraint profiles_modules_off_known
  check (modules_off <@ array['nutrition', 'humeur', 'sommeil', 'bilan', 'objectifs', 'amis']::text[] and cardinality(modules_off) <= 6);
alter table public.profiles drop constraint if exists profiles_modules_order_known;
alter table public.profiles add constraint profiles_modules_order_known
  check (modules_order <@ array['nutrition', 'humeur', 'sommeil', 'bilan', 'objectifs', 'amis', 'budget', 'notes', 'journal']::text[] and cardinality(modules_order) <= 9);

commit;
