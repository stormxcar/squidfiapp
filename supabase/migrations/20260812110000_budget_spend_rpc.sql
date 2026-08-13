create or replace function public.get_budget_spend(p_owner_id uuid)
returns table(budget_id uuid, spent_minor bigint)
language sql security invoker set search_path = public as $$
  select budget.id, coalesce(sum(transaction_row.amount_minor), 0)::bigint
  from public.budgets budget
  left join public.transactions transaction_row
    on transaction_row.owner_id = budget.owner_id
    and transaction_row.category_id = budget.category_id
    and transaction_row.kind = 'expense'
    and transaction_row.occurred_on between budget.period_start and budget.period_end
  where budget.owner_id = (select auth.uid())
    and budget.owner_id = p_owner_id
  group by budget.id;
$$;

grant execute on function public.get_budget_spend(uuid) to authenticated;
