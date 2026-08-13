-- Server-side automation for recurring transactions.
-- This function is intentionally callable only by the Supabase service role.
-- The existing authenticated RPC remains for backwards compatibility, while
-- the scheduled Edge Function is the source of truth when the app is closed.

create or replace function public.generate_all_due_recurring_transactions(p_limit integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  item public.recurring_transactions%rowtype;
  generated_count integer := 0;
  processed_rules integer := 0;
  occurrence date;
  max_rules integer := greatest(1, least(coalesce(p_limit, 500), 5000));
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Chỉ service role mới được chạy tự động giao dịch định kỳ';
  end if;

  -- SKIP LOCKED makes two overlapping cron invocations safe: a rule is
  -- claimed by one invocation and cannot generate the same occurrence twice.
  for item in
    select r.*
    from public.recurring_transactions r
    where r.is_active
      and r.next_run_on <= current_date
    order by r.next_run_on, r.created_at
    limit max_rules
    for update skip locked
  loop
    occurrence := item.next_run_on;
    while occurrence <= current_date loop
      insert into public.transactions(
        owner_id, account_id, category_id, kind, amount_minor, note, occurred_on
      )
      values (
        item.owner_id,
        item.account_id,
        item.category_id,
        item.kind,
        item.amount_minor,
        left(trim(item.note), 500),
        occurrence
      );

      generated_count := generated_count + 1;
      occurrence := case item.recurrence_rule
        when 'daily' then occurrence + 1
        when 'weekly' then occurrence + 7
        when 'monthly' then (occurrence + interval '1 month')::date
        when 'quarterly' then (occurrence + interval '3 months')::date
        when 'yearly' then (occurrence + interval '1 year')::date
      end;
    end loop;

    update public.recurring_transactions
      set next_run_on = occurrence,
          last_created_at = now()
    where id = item.id;

    processed_rules := processed_rules + 1;
  end loop;

  return jsonb_build_object(
    'processed_rules', processed_rules,
    'created_transactions', generated_count,
    'run_on', current_date
  );
end;
$$;

revoke execute on function public.generate_all_due_recurring_transactions(integer) from public, anon, authenticated;
grant execute on function public.generate_all_due_recurring_transactions(integer) to service_role;
