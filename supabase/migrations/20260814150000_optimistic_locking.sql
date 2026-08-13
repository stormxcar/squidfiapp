-- Prevent silent overwrites when two devices edit the same finance record.
-- Clients must include the last observed updated_at in an update predicate.

alter table public.categories
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists categories_updated_at on public.categories;
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

create index if not exists categories_updated_at_idx on public.categories(id, updated_at);
create index if not exists accounts_updated_at_idx on public.accounts(id, updated_at);
create index if not exists budgets_updated_at_idx on public.budgets(id, updated_at);
create index if not exists transactions_updated_at_idx on public.transactions(id, updated_at);
