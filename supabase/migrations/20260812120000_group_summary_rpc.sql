create or replace function public.get_group_summary(p_group_id uuid)
returns table(
  member_id uuid,
  paid_minor bigint,
  owed_minor bigint,
  total_minor bigint,
  expense_count bigint
)
language sql security invoker set search_path = public as $$
  with summary as (
    select coalesce(sum(total_minor), 0)::bigint as total_minor, count(*)::bigint as expense_count
    from public.group_expenses
    where group_id = p_group_id
  ), paid as (
    select paid_by as member_id, sum(total_minor)::bigint as paid_minor
    from public.group_expenses
    where group_id = p_group_id
    group by paid_by
  ), owed as (
    select split.member_id, sum(split.owed_minor)::bigint as owed_minor
    from public.group_expense_splits split
    join public.group_expenses expense on expense.id = split.expense_id
    where expense.group_id = p_group_id
    group by split.member_id
  )
  select member.user_id,
    coalesce(paid.paid_minor, 0)::bigint,
    coalesce(owed.owed_minor, 0)::bigint,
    summary.total_minor,
    summary.expense_count
  from public.group_members member
  cross join summary
  left join paid on paid.member_id = member.user_id
  left join owed on owed.member_id = member.user_id
  where member.group_id = p_group_id
    and member.status = 'active'
    and public.is_group_member(p_group_id);
$$;

grant execute on function public.get_group_summary(uuid) to authenticated;
