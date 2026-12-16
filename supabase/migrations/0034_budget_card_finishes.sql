-- Budget cards: more finishes (gold, silver, black metal, rose gold, amethyst, aurora)
-- and the card's network logo (Visa, Mastercard, American Express, CMI).
-- Safe to run more than once.

alter table public.budget_accounts drop constraint if exists budget_accounts_style_check;
alter table public.budget_accounts add constraint budget_accounts_style_check
  check (style in ('indigo', 'emerald', 'graphite', 'sand', 'rose', 'ocean', 'gold', 'silver', 'black', 'rosegold', 'amethyst', 'aurora'));

alter table public.budget_accounts add column if not exists network text;
alter table public.budget_accounts drop constraint if exists budget_accounts_network_check;
alter table public.budget_accounts add constraint budget_accounts_network_check
  check (network is null or network in ('visa', 'mastercard', 'amex', 'cmi'));
