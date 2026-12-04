-- Budget (step 1): the person's own accounts with their balance, and the money that comes in,
-- goes out or moves between their accounts. Nothing is connected to a bank: everything is typed
-- by the person. The module is off until they turn it on in Profile > My modules.
-- Additive only: review and apply manually.

begin;

-- On/off, the main currency and the exchange rates used for totals (MAD for one unit).
create table if not exists public.budget_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  currency text not null default 'MAD' check (currency in ('MAD', 'EUR', 'USD')),
  rates jsonb not null default '{"EUR": 10.8, "USD": 9.9}'::jsonb
    check (jsonb_typeof(rates) = 'object' and pg_column_size(rates) <= 512),
  updated_at timestamptz not null default now()
);

create table if not exists public.budget_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('current', 'savings', 'cash', 'other')),
  currency text not null check (currency in ('MAD', 'EUR', 'USD')),
  opening_balance numeric(14, 2) not null default 0 check (abs(opening_balance) < 1000000000),
  last4 text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  style text not null default 'indigo' check (style in ('indigo', 'emerald', 'graphite', 'sand', 'rose', 'ocean')),
  position integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists budget_accounts_user_idx on public.budget_accounts (user_id, position);

-- One row per movement. A transfer leaves `account_id` with `amount` (+ `fee`) and reaches
-- `to_account_id` with `to_amount` (different when the two accounts use different currencies).
create table if not exists public.budget_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  account_id uuid not null references public.budget_accounts(id) on delete cascade,
  to_account_id uuid references public.budget_accounts(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  to_amount numeric(14, 2) check (to_amount is null or (to_amount > 0 and to_amount < 1000000000)),
  fee numeric(14, 2) not null default 0 check (fee >= 0 and fee < 1000000000),
  category text check (category is null or char_length(category) between 1 and 30),
  note text check (note is null or char_length(note) <= 120),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  constraint budget_transfer_shape check (
    (kind = 'transfer' and to_account_id is not null and to_amount is not null and to_account_id <> account_id)
    or (kind <> 'transfer' and to_account_id is null and to_amount is null and fee = 0)
  )
);

create index if not exists budget_transactions_user_date_idx on public.budget_transactions (user_id, occurred_on desc);
create index if not exists budget_transactions_account_idx on public.budget_transactions (account_id);
create index if not exists budget_transactions_to_account_idx on public.budget_transactions (to_account_id);

alter table public.budget_settings enable row level security;
alter table public.budget_accounts enable row level security;
alter table public.budget_transactions enable row level security;

drop policy if exists "budget_settings_owner" on public.budget_settings;
create policy "budget_settings_owner" on public.budget_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "budget_accounts_owner" on public.budget_accounts;
create policy "budget_accounts_owner" on public.budget_accounts
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- A movement may only use the person's own accounts.
drop policy if exists "budget_transactions_owner" on public.budget_transactions;
create policy "budget_transactions_owner" on public.budget_transactions
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid())
    and (to_account_id is null or exists (select 1 from public.budget_accounts a where a.id = to_account_id and a.user_id = auth.uid()))
  );

commit;
