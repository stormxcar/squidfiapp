create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  locale text not null default 'vi',
  timezone text not null default 'Asia/Ho_Chi_Minh',
  base_currency text not null default 'VND',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('cash', 'bank', 'wallet')),
  currency text not null default 'VND',
  opening_balance_minor bigint not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table public.categories (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  icon_key text not null default 'receipt-outline',
  color_token text not null default 'tide',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id, name, kind)
);

create table public.transactions (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'VND',
  note text not null default '',
  occurred_on date not null default current_date,
  transfer_pair_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.budgets (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  limit_minor bigint not null check (limit_minor > 0),
  period_start date not null,
  period_end date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  unique (owner_id, category_id, period_start, period_end)
);

create table public.groups (
  id uuid primary key default extensions.gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  name text not null,
  base_currency text not null default 'VND',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  status text not null default 'active' check (status in ('invited', 'active')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_expenses (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  paid_by uuid not null references auth.users(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  title text not null,
  total_minor bigint not null check (total_minor > 0),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.group_expense_splits (
  id uuid primary key default extensions.gen_random_uuid(),
  expense_id uuid not null references public.group_expenses(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  owed_minor bigint not null check (owed_minor >= 0),
  unique (expense_id, member_id)
);

create table public.settlements (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  payer_id uuid not null references auth.users(id) on delete restrict,
  payee_id uuid not null references auth.users(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'pending' check (status in ('pending', 'completed')),
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  check (payer_id <> payee_id)
);

create index accounts_owner_idx on public.accounts(owner_id);
create index categories_owner_idx on public.categories(owner_id);
create index transactions_owner_date_idx on public.transactions(owner_id, occurred_on desc);
create index transactions_account_idx on public.transactions(account_id);
create index transactions_category_idx on public.transactions(category_id);
create index budgets_owner_period_idx on public.budgets(owner_id, period_start, period_end);
create index group_members_user_idx on public.group_members(user_id);
create index group_expenses_group_date_idx on public.group_expenses(group_id, occurred_on desc);
create index settlements_group_idx on public.settlements(group_id, status);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger accounts_updated_at before update on public.accounts for each row execute function public.set_updated_at();
create trigger transactions_updated_at before update on public.transactions for each row execute function public.set_updated_at();
create trigger budgets_updated_at before update on public.budgets for each row execute function public.set_updated_at();
create trigger groups_updated_at before update on public.groups for each row execute function public.set_updated_at();
create trigger group_expenses_updated_at before update on public.group_expenses for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1)));

  insert into public.accounts (owner_id, name, type) values
    (new.id, 'Ví hằng ngày', 'wallet'),
    (new.id, 'Tài khoản ngân hàng', 'bank'),
    (new.id, 'Tiền mặt', 'cash');

  insert into public.categories (owner_id, name, kind, icon_key, is_default) values
    (new.id, 'Ăn uống', 'expense', 'restaurant-outline', true),
    (new.id, 'Di chuyển', 'expense', 'car-outline', true),
    (new.id, 'Nhà ở', 'expense', 'home-outline', true),
    (new.id, 'Mua sắm', 'expense', 'bag-handle-outline', true),
    (new.id, 'Sức khỏe', 'expense', 'medkit-outline', true),
    (new.id, 'Thu nhập', 'income', 'briefcase-outline', true),
    (new.id, 'Chuyển khoản', 'transfer', 'swap-horizontal-outline', true);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.add_group_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.group_members (group_id, user_id, role, status)
  values (new.id, new.created_by, 'owner', 'active');
  return new;
end;
$$;

create trigger on_group_created after insert on public.groups for each row execute function public.add_group_owner();

create or replace function public.is_group_member(target_group_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.group_members where group_id = target_group_id and user_id = (select auth.uid()) and status = 'active');
$$;

create or replace function public.is_group_owner(target_group_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.group_members where group_id = target_group_id and user_id = (select auth.uid()) and role = 'owner' and status = 'active');
$$;

create or replace function public.shares_group_with(target_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = target_user_id
      and theirs.status = 'active'
  );
$$;

grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_owner(uuid) to authenticated;
grant execute on function public.shares_group_with(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_expenses enable row level security;
alter table public.group_expense_splits enable row level security;
alter table public.settlements enable row level security;

create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_select_group_member" on public.profiles for select to authenticated using (public.shares_group_with(id));
create policy "profiles_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "accounts_all_own" on public.accounts for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "categories_all_own" on public.categories for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "transactions_all_own" on public.transactions for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "budgets_all_own" on public.budgets for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "groups_select_member" on public.groups for select to authenticated using (public.is_group_member(id) or created_by = (select auth.uid()));
create policy "groups_insert_own" on public.groups for insert to authenticated with check (created_by = (select auth.uid()));
create policy "groups_update_owner" on public.groups for update to authenticated using (public.is_group_owner(id)) with check (public.is_group_owner(id));
create policy "groups_delete_owner" on public.groups for delete to authenticated using (public.is_group_owner(id));
create policy "members_select_group" on public.group_members for select to authenticated using (public.is_group_member(group_id) or user_id = (select auth.uid()));
create policy "members_insert_owner_or_self" on public.group_members for insert to authenticated with check (public.is_group_owner(group_id) or user_id = (select auth.uid()));
create policy "members_update_owner" on public.group_members for update to authenticated using (public.is_group_owner(group_id)) with check (public.is_group_owner(group_id));
create policy "members_delete_owner_or_self" on public.group_members for delete to authenticated using (public.is_group_owner(group_id) or user_id = (select auth.uid()));
create policy "group_expenses_member" on public.group_expenses for all to authenticated using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));
create policy "splits_select_member" on public.group_expense_splits for select to authenticated using (exists(select 1 from public.group_expenses expense where expense.id = expense_id and public.is_group_member(expense.group_id)));
create policy "splits_insert_member" on public.group_expense_splits for insert to authenticated with check (
  exists(
    select 1 from public.group_expenses expense
    join public.group_members member on member.group_id = expense.group_id
    where expense.id = expense_id
      and member.user_id = member_id
      and member.status = 'active'
      and public.is_group_member(expense.group_id)
  )
);
create policy "splits_update_member" on public.group_expense_splits for update to authenticated
using (exists(select 1 from public.group_expenses expense where expense.id = expense_id and public.is_group_member(expense.group_id)))
with check (
  exists(
    select 1 from public.group_expenses expense
    join public.group_members member on member.group_id = expense.group_id
    where expense.id = expense_id
      and member.user_id = member_id
      and member.status = 'active'
      and public.is_group_member(expense.group_id)
  )
);
create policy "splits_delete_member" on public.group_expense_splits for delete to authenticated using (exists(select 1 from public.group_expenses expense where expense.id = expense_id and public.is_group_member(expense.group_id)));
create policy "settlements_member" on public.settlements for all to authenticated using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
