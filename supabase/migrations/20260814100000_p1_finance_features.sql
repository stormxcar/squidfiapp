-- P1: saving goals, personal debts, rollover/forecast, recurring transactions and bank CSV imports.

alter table public.budgets
  add column if not exists rollover_enabled boolean not null default false,
  add column if not exists rollover_minor bigint not null default 0 check (rollover_minor >= 0);

create table if not exists public.savings_goals (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  target_minor bigint not null check (target_minor > 0),
  current_minor bigint not null default 0 check (current_minor >= 0),
  target_date date,
  color_token text not null default 'tide',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.savings_goal_contributions (
  id uuid primary key default extensions.gen_random_uuid(),
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.personal_debts (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  direction text not null check (direction in ('owed_to_me', 'i_owe')),
  counterparty_name text not null check (char_length(trim(counterparty_name)) between 1 and 120),
  amount_minor bigint not null check (amount_minor > 0),
  due_on date,
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'settled')),
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recurring_transactions (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  amount_minor bigint not null check (amount_minor > 0),
  account_id uuid not null references public.accounts(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  kind text not null check (kind in ('expense', 'income')),
  recurrence_rule text not null check (recurrence_rule in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  next_run_on date not null,
  note text not null default '',
  is_active boolean not null default true,
  last_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transaction_import_fingerprints (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  fingerprint text not null,
  source text not null default 'bank_csv',
  transaction_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(owner_id, fingerprint)
);

create index if not exists savings_goals_owner_idx on public.savings_goals(owner_id, is_archived);
create index if not exists savings_goal_contributions_owner_idx on public.savings_goal_contributions(owner_id, created_at desc);
create index if not exists personal_debts_owner_status_idx on public.personal_debts(owner_id, status, due_on);
create index if not exists recurring_transactions_owner_due_idx on public.recurring_transactions(owner_id, next_run_on) where is_active;

alter table public.savings_goals enable row level security;
alter table public.savings_goal_contributions enable row level security;
alter table public.personal_debts enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.transaction_import_fingerprints enable row level security;

create policy savings_goals_all_own on public.savings_goals for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy savings_goal_contributions_select_own on public.savings_goal_contributions for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy personal_debts_all_own on public.personal_debts for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy recurring_transactions_all_own on public.recurring_transactions for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy transaction_import_fingerprints_select_own on public.transaction_import_fingerprints for select to authenticated
  using ((select auth.uid()) = owner_id);

revoke insert, update, delete on public.savings_goal_contributions from authenticated;
revoke insert, update, delete on public.transaction_import_fingerprints from authenticated;

create trigger savings_goals_updated_at before update on public.savings_goals
  for each row execute function public.set_updated_at();
create trigger personal_debts_updated_at before update on public.personal_debts
  for each row execute function public.set_updated_at();
create trigger recurring_transactions_updated_at before update on public.recurring_transactions
  for each row execute function public.set_updated_at();

create or replace function public.contribute_to_savings_goal(p_goal_id uuid, p_amount_minor bigint, p_note text default '')
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  contribution_id uuid;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập'; end if;
  if p_amount_minor <= 0 then raise exception 'Khoản đóng góp phải lớn hơn 0'; end if;
  if not exists (select 1 from public.savings_goals where id = p_goal_id and owner_id = auth.uid() and not is_archived) then
    raise exception 'Không tìm thấy mục tiêu tiết kiệm';
  end if;
  insert into public.savings_goal_contributions(goal_id, owner_id, amount_minor, note)
    values (p_goal_id, auth.uid(), p_amount_minor, left(trim(coalesce(p_note, '')), 500)) returning id into contribution_id;
  update public.savings_goals set current_minor = current_minor + p_amount_minor where id = p_goal_id and owner_id = auth.uid();
  return contribution_id;
end;
$$;

create or replace function public.get_budget_forecast(p_owner_id uuid)
returns table(budget_id uuid, rollover_minor bigint, spent_minor bigint, projected_minor bigint, projected_overrun_minor bigint)
language sql stable security definer set search_path = public, extensions as $$
  with current_spend as (
    select b.id as budget_id, coalesce(sum(t.amount_minor), 0)::bigint as spent_minor
    from public.budgets b
    left join public.transactions t on t.owner_id = b.owner_id and t.category_id = b.category_id and t.kind = 'expense'
      and t.occurred_on between b.period_start and b.period_end
    where b.owner_id = (select auth.uid()) and b.owner_id = p_owner_id
    group by b.id
  )
  select b.id,
    case when b.rollover_enabled then greatest(coalesce(previous.remaining_minor, 0), 0)::bigint else 0::bigint end as rollover_minor,
    coalesce(s.spent_minor, 0)::bigint,
    case
      when current_date < b.period_start then 0::bigint
      when current_date >= b.period_end then coalesce(s.spent_minor, 0)::bigint
      else ceil(coalesce(s.spent_minor, 0)::numeric * (b.period_end - b.period_start + 1)::numeric / greatest(1, current_date - b.period_start + 1)::numeric)::bigint
    end as projected_minor,
    greatest(
      case
        when current_date < b.period_start then 0::bigint
        when current_date >= b.period_end then coalesce(s.spent_minor, 0)::bigint
        else ceil(coalesce(s.spent_minor, 0)::numeric * (b.period_end - b.period_start + 1)::numeric / greatest(1, current_date - b.period_start + 1)::numeric)::bigint
      end - (b.limit_minor + case when b.rollover_enabled then greatest(coalesce(previous.remaining_minor, 0), 0) else 0 end),
      0
    )::bigint as projected_overrun_minor
  from public.budgets b
  left join current_spend s on s.budget_id = b.id
  left join lateral (
    select (previous_budget.limit_minor - coalesce(sum(previous_transaction.amount_minor), 0))::bigint as remaining_minor
    from public.budgets previous_budget
    left join public.transactions previous_transaction on previous_transaction.owner_id = previous_budget.owner_id
      and previous_transaction.category_id = previous_budget.category_id and previous_transaction.kind = 'expense'
      and previous_transaction.occurred_on between previous_budget.period_start and previous_budget.period_end
    where previous_budget.owner_id = b.owner_id and previous_budget.category_id = b.category_id
      and previous_budget.period_end < b.period_start
    group by previous_budget.id, previous_budget.limit_minor, previous_budget.period_end
    order by previous_budget.period_end desc
    limit 1
  ) previous on true
  where b.owner_id = (select auth.uid()) and b.owner_id = p_owner_id;
$$;

create or replace function public.generate_due_recurring_transactions(p_owner_id uuid)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare
  item public.recurring_transactions%rowtype;
  generated_count integer := 0;
  occurrence date;
begin
  if auth.uid() is null or auth.uid() <> p_owner_id then raise exception 'Không có quyền'; end if;
  for item in select * from public.recurring_transactions where owner_id = p_owner_id and is_active and next_run_on <= current_date for update loop
    occurrence := item.next_run_on;
    while occurrence <= current_date loop
      insert into public.transactions(owner_id, account_id, category_id, kind, amount_minor, note, occurred_on)
        values (item.owner_id, item.account_id, item.category_id, item.kind, item.amount_minor, left(trim(item.note), 500), occurrence);
      generated_count := generated_count + 1;
      occurrence := case item.recurrence_rule
        when 'daily' then occurrence + 1
        when 'weekly' then occurrence + 7
        when 'monthly' then (occurrence + interval '1 month')::date
        when 'quarterly' then (occurrence + interval '3 months')::date
        when 'yearly' then (occurrence + interval '1 year')::date
      end;
    end loop;
    update public.recurring_transactions set next_run_on = occurrence, last_created_at = now() where id = item.id;
  end loop;
  return generated_count;
end;
$$;

create or replace function public.import_bank_transactions(p_rows jsonb, p_source text default 'bank_csv')
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  item jsonb;
  fingerprint text;
  fingerprint_id uuid;
  transaction_id uuid;
  imported_count integer := 0;
  skipped_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Tệp CSV tối đa 5.000 dòng'; end if;
  for item in select * from jsonb_array_elements(p_rows) loop
    if coalesce((item->>'amount_minor')::bigint, 0) <= 0 then raise exception 'CSV có số tiền không hợp lệ'; end if;
    if not exists (select 1 from public.accounts where id = (item->>'account_id')::uuid and owner_id = auth.uid() and not is_archived) then raise exception 'Tài khoản trong CSV không hợp lệ'; end if;
    if nullif(item->>'category_id', '') is not null and not exists (select 1 from public.categories where id = (item->>'category_id')::uuid and owner_id = auth.uid()) then raise exception 'Danh mục trong CSV không hợp lệ'; end if;
    fingerprint := encode(digest(concat_ws('|', item->>'occurred_on', item->>'amount_minor', item->>'note', item->>'account_id', coalesce(item->>'category_id', ''), item->>'kind'), 'sha256'), 'hex');
    insert into public.transaction_import_fingerprints(owner_id, fingerprint, source)
      values (auth.uid(), fingerprint, left(coalesce(p_source, 'bank_csv'), 80))
      on conflict (owner_id, fingerprint) do nothing returning id into fingerprint_id;
    if fingerprint_id is null then
      skipped_count := skipped_count + 1;
      continue;
    end if;
    insert into public.transactions(owner_id, account_id, category_id, kind, amount_minor, note, occurred_on)
      values (auth.uid(), (item->>'account_id')::uuid, nullif(item->>'category_id', '')::uuid,
        coalesce(item->>'kind', 'expense'), (item->>'amount_minor')::bigint, left(coalesce(item->>'note', ''), 500), (item->>'occurred_on')::date)
      returning id into transaction_id;
    update public.transaction_import_fingerprints set transaction_id = transaction_id where id = fingerprint_id;
    imported_count := imported_count + 1;
  end loop;
  return jsonb_build_object('imported', imported_count, 'skipped', skipped_count);
end;
$$;

grant execute on function public.contribute_to_savings_goal(uuid, bigint, text) to authenticated;
grant execute on function public.get_budget_forecast(uuid) to authenticated;
grant execute on function public.generate_due_recurring_transactions(uuid) to authenticated;
grant execute on function public.import_bank_transactions(jsonb, text) to authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;
grant select on public.savings_goal_contributions to authenticated;
grant select, insert, update, delete on public.personal_debts to authenticated;
grant select, insert, update, delete on public.recurring_transactions to authenticated;
grant select on public.transaction_import_fingerprints to authenticated;
