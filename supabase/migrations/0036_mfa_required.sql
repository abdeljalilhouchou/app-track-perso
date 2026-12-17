-- Two-factor authentication, enforced by the database too: once a person has a verified
-- authenticator app (Supabase MFA, TOTP), their rows can only be read or changed by a session
-- that gave a code (aal2). Without this, the password alone would still open the data through
-- the API, even if the app's pages ask for the code. People without a factor see no change.
-- A RESTRICTIVE policy is added to every table of the public schema that has row level
-- security; it narrows the existing owner policies and never widens them. The service role
-- (push job) is not affected. A table created later needs the same policy (rerun the block).
-- Additive only: review and apply manually in the SQL editor, after 0035.

begin;

-- Security definer: reads auth.mfa_factors without giving the API role access to that table.
create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    );
$$;

revoke all on function public.mfa_satisfied() from public;
grant execute on function public.mfa_satisfied() to authenticated;

do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('drop policy if exists "mfa_required" on public.%I', r.relname);
    execute format(
      'create policy "mfa_required" on public.%I as restrictive for all to authenticated using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()))',
      r.relname
    );
  end loop;
end;
$$;

commit;
