-- Budget (step 2): monthly budgets per spending category with their alerts, income templates,
-- a savings plan per savings account, and savings goals. Needs 0027.
-- Additive only: review and apply manually.

begin;

-- A monthly budget for one spending category, in the person's main currency.
create table if not exists public.budget_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('groceries', 'restaurant', 'transport', 'housing', 'bills', 'health', 'leisure', 'shopping', 'sport', 'other')),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  -- warn: the expense is added and an alert is shown; ask: the app asks before adding it.
  on_exceed text not null default 'warn' check (on_exceed in ('warn', 'ask')),
  alert_at smallint[] not null default '{80,100}' check (alert_at <@ array[50, 80, 100]::smallint[]),
  pace_alert boolean not null default true,
  carry_over boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category)
);

-- "Take 60 MAD from Transport": a change to two budgets for one month only.
create table if not exists public.budget_limit_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  from_category text not null check (char_length(from_category) between 1 and 30),
  to_category text not null check (char_length(to_category) between 1 and 30 and to_category <> from_category),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  created_at timestamptz not null default now()
);
create index if not exists budget_limit_moves_user_month_idx on public.budget_limit_moves (user_id, month);

-- A recurring income kept at hand (salary, rent received…). `amount` null: typed each time.
create table if not exists public.budget_income_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  icon text not null default 'salary' check (char_length(icon) between 1 and 20),
  category text not null default 'salary' check (category in ('salary', 'bonus', 'sale', 'gift', 'refund', 'other')),
  amount numeric(14, 2) check (amount is null or (amount > 0 and amount < 1000000000)),
  account_id uuid not null references public.budget_accounts(id) on delete cascade,
  day_of_month smallint check (day_of_month is null or day_of_month between 1 and 31),
  -- remind: shown as expected (notifications come later); auto: added by itself on the day; keep: just at hand.
  mode text not null default 'keep' check (mode in ('remind', 'auto', 'keep')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists budget_income_templates_user_idx on public.budget_income_templates (user_id, position);

-- Which template a movement came from: an automatic income is added once per month.
alter table public.budget_transactions add column if not exists template_id uuid references public.budget_income_templates(id) on delete set null;
create unique index if not exists budget_transactions_template_month_idx
  on public.budget_transactions (template_id, (extract(year from occurred_on) * 100 + extract(month from occurred_on))) where template_id is not null;

-- A savings plan: put `amount` aside on `day_of_month`, until `end_on` (or with no end).
create table if not exists public.budget_savings_plans (
  account_id uuid primary key references public.budget_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  day_of_month smallint not null default 1 check (day_of_month between 1 and 31),
  start_on date not null,
  end_on date check (end_on is null or end_on > start_on),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A goal: an amount to reach, with or without a date.
create table if not exists public.budget_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  target numeric(14, 2) not null check (target > 0 and target < 1000000000),
  saved numeric(14, 2) not null default 0 check (saved >= 0 and saved < 1000000000),
  due_on date,
  account_id uuid references public.budget_accounts(id) on delete set null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists budget_goals_user_idx on public.budget_goals (user_id, position);

alter table public.budget_limits enable row level security;
alter table public.budget_limit_moves enable row level security;
alter table public.budget_income_templates enable row level security;
alter table public.budget_savings_plans enable row level security;
alter table public.budget_goals enable row level security;

drop policy if exists "budget_limits_owner" on public.budget_limits;
create policy "budget_limits_owner" on public.budget_limits
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "budget_limit_moves_owner" on public.budget_limit_moves;
create policy "budget_limit_moves_owner" on public.budget_limit_moves
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Templates, plans and goals may only point at the person's own accounts.
drop policy if exists "budget_income_templates_owner" on public.budget_income_templates;
create policy "budget_income_templates_owner" on public.budget_income_templates
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid()));

drop policy if exists "budget_savings_plans_owner" on public.budget_savings_plans;
create policy "budget_savings_plans_owner" on public.budget_savings_plans
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid()));

drop policy if exists "budget_goals_owner" on public.budget_goals;
create policy "budget_goals_owner" on public.budget_goals
  for all to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id and (account_id is null or exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid())));

-- The transactions policy from 0027 also checks the template, when there is one.
drop policy if exists "budget_transactions_owner" on public.budget_transactions;
create policy "budget_transactions_owner" on public.budget_transactions
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid())
    and (to_account_id is null or exists (select 1 from public.budget_accounts a where a.id = to_account_id and a.user_id = auth.uid()))
    and (template_id is null or exists (select 1 from public.budget_income_templates t where t.id = template_id and t.user_id = auth.uid()))
  );

commit;
