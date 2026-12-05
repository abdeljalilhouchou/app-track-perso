-- Budget: four more spending categories (entertainment, family support, purchases, education)
-- can now carry a monthly budget. Movements already accept any category name.
alter table public.budget_limits drop constraint if exists budget_limits_category_check;
alter table public.budget_limits add constraint budget_limits_category_check check (category in (
  'groceries', 'restaurant', 'transport', 'housing', 'bills', 'health', 'family', 'education',
  'entertainment', 'leisure', 'purchases', 'shopping', 'sport', 'other'
));
