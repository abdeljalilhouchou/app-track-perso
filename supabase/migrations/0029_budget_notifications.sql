-- Budget (step 3): push notifications for budget alerts and expected incomes. Needs 0025 and 0028.
-- Additive only: review and apply manually.

begin;

-- The sending job may now log the two Budget kinds.
alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('habits', 'streak', 'mood', 'sleep', 'water', 'review', 'test', 'budget', 'income'));

-- Which budget alerts were already sent: each one (a level, going over, a fast pace) goes out
-- once per category and month. Written by the server only; people can read their own.
create table if not exists public.budget_alert_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  category text not null check (char_length(category) between 1 and 30),
  alert text not null check (alert in ('level-50', 'level-80', 'level-100', 'over', 'pace')),
  sent_at timestamptz not null default now(),
  primary key (user_id, month, category, alert)
);
alter table public.budget_alert_log enable row level security;
drop policy if exists "budget_alert_log_read_own" on public.budget_alert_log;
create policy "budget_alert_log_read_own" on public.budget_alert_log
  for select to authenticated using (auth.uid() = user_id);

commit;
