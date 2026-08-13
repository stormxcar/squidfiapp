alter table public.transactions
  add column transfer_direction text check (transfer_direction in ('in', 'out'));

alter table public.transactions
  add constraint transactions_transfer_pair_consistency_check check (
    (kind = 'transfer' and transfer_direction is not null and transfer_pair_id is not null)
    or (kind <> 'transfer' and transfer_direction is null and transfer_pair_id is null)
  );

create or replace function public.create_internal_transfer(
  source_account_id uuid,
  destination_account_id uuid,
  transfer_category_id uuid,
  transfer_amount_minor bigint,
  transfer_note text,
  transfer_occurred_on date
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  pair_id uuid := extensions.gen_random_uuid();
  current_user_id uuid := (select auth.uid());
begin
  if source_account_id = destination_account_id then
    raise exception 'Tài khoản nhận phải khác tài khoản gửi';
  end if;
  if transfer_amount_minor <= 0 then
    raise exception 'Số tiền chuyển phải lớn hơn 0';
  end if;
  if not exists(select 1 from public.accounts where id = source_account_id and owner_id = current_user_id and not is_archived)
    or not exists(select 1 from public.accounts where id = destination_account_id and owner_id = current_user_id and not is_archived) then
    raise exception 'Tài khoản không khả dụng';
  end if;
  if not exists(select 1 from public.categories where id = transfer_category_id and owner_id = current_user_id and kind = 'transfer') then
    raise exception 'Danh mục chuyển khoản không hợp lệ';
  end if;

  insert into public.transactions (owner_id, account_id, category_id, kind, amount_minor, note, occurred_on, transfer_pair_id, transfer_direction)
  values
    (current_user_id, source_account_id, transfer_category_id, 'transfer', transfer_amount_minor, transfer_note, transfer_occurred_on, pair_id, 'out'),
    (current_user_id, destination_account_id, transfer_category_id, 'transfer', transfer_amount_minor, transfer_note, transfer_occurred_on, pair_id, 'in');
  return pair_id;
end;
$$;

grant execute on function public.create_internal_transfer(uuid, uuid, uuid, bigint, text, date) to authenticated;
