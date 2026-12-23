-- Two security leftovers.
-- 1. mfa_satisfied() (0036) could still be called by signed-out visitors: Supabase grants new
--    functions to anon directly, so "revoke ... from public" was not enough. Signed-in people
--    keep the right, because the "mfa_required" policies call it.
-- 2. The run history of the push job kept the token in clear text for the runs made before the
--    job read it from the vault (until 2026-12-15). Only those log rows are deleted: no personal
--    data, and the job itself is not touched.
-- Deleting the rows does not change the token: if it has not been replaced since, replace it in
-- the host's environment variables and in the vault.
-- Review and apply manually in the SQL editor, after 0038.

begin;

revoke execute on function public.mfa_satisfied() from anon;

delete from cron.job_run_details
where command ilike '%bearer %' and command not ilike '%vault.%';

commit;

-- Check: expected false, true, 0.
select
  has_function_privilege('anon', 'public.mfa_satisfied()', 'execute') as anon_can_call,
  has_function_privilege('authenticated', 'public.mfa_satisfied()', 'execute') as signed_in_can_call,
  (select count(*) from cron.job_run_details where command not ilike '%vault.%') as old_rows_left;
