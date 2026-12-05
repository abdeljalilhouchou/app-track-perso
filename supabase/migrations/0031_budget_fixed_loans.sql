-- Budget (step 4): fixed expenses (rent, subscriptions…) kept as templates like the incomes,
-- loans and debts between the person and people around them, and two notification kinds
-- (fixed expenses and loans due, the monthly recap on the 1st). Needs 0028 and 0029.
-- Additive only: review and apply manually.

begin;

-- Templates now hold incomes and fixed expenses.
alter table public.budget_income_templates add column if not exists kind text not null default 'income';
alter table public.budget_income_templates drop constraint if exists budget_income_templates_kind_check;
alter table public.budget_income_templates add constraint budget_income_templates_kind_check check (kind in ('income', 'expense'));
alter table public.budget_income_templates drop constraint if exists budget_income_templates_category_check;
alter table public.budget_income_templates add constraint budget_income_templates_category_check check (category in (
  'salary', 'bonus', 'sale', 'gift', 'refund', 'other',
  'groceries', 'restaurant', 'transport', 'housing', 'bills', 'health', 'family', 'education',
  'entertainment', 'leisure', 'purchases', 'shopping', 'sport'
));

-- Money lent to someone ('lent') or borrowed from someone ('borrowed'). Nothing is ever sent to
-- that person: it is the person's own note.
create table if not exists public.budget_loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  person text not null check (char_length(person) between 1 and 40),
  direction text not null check (direction in ('lent', 'borrowed')),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  currency text not null default 'MAD' check (currency in ('MAD', 'EUR', 'USD')),
  note text check (note is null or char_length(note) <= 120),
  started_on date not null,
  due_on date,
  settled_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists budget_loans_user_idx on public.budget_loans (user_id, created_at);

-- Each repayment, with the account it went to or came from (none: paid by hand).
create table if not exists public.budget_loan_payments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.budget_loans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0 and amount < 1000000000),
  paid_on date not null,
  account_id uuid references public.budget_accounts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists budget_loan_payments_loan_idx on public.budget_loan_payments (loan_id);

-- The movement a loan or a repayment made on an account; it goes when the loan is deleted.
alter table public.budget_transactions add column if not exists loan_id uuid references public.budget_loans(id) on delete cascade;
create index if not exists budget_transactions_loan_idx on public.budget_transactions (loan_id) where loan_id is not null;

alter table public.budget_loans enable row level security;
alter table public.budget_loan_payments enable row level security;

drop policy if exists "budget_loans_owner" on public.budget_loans;
create policy "budget_loans_owner" on public.budget_loans
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "budget_loan_payments_owner" on public.budget_loan_payments;
create policy "budget_loan_payments_owner" on public.budget_loan_payments
  for all to authenticated using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.budget_loans l where l.id = loan_id and l.user_id = auth.uid())
    and (account_id is null or exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid()))
  );

-- The transactions policy from 0028 also checks the loan, when there is one.
drop policy if exists "budget_transactions_owner" on public.budget_transactions;
create policy "budget_transactions_owner" on public.budget_transactions
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.budget_accounts a where a.id = account_id and a.user_id = auth.uid())
    and (to_account_id is null or exists (select 1 from public.budget_accounts a where a.id = to_account_id and a.user_id = auth.uid()))
    and (template_id is null or exists (select 1 from public.budget_income_templates t where t.id = template_id and t.user_id = auth.uid()))
    and (loan_id is null or exists (select 1 from public.budget_loans l where l.id = loan_id and l.user_id = auth.uid()))
  );

-- The sending job may now log the two new kinds.
alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log add constraint notification_log_kind_check
  check (kind in ('habits', 'streak', 'mood', 'sleep', 'water', 'review', 'test', 'budget', 'income', 'bills', 'recap'));

commit;
