create or replace function public.import_bank_transactions(p_rows jsonb, p_source text default 'bank_csv')
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  item jsonb;
  v_fingerprint text;
  fingerprint_id uuid;
  v_transaction_id uuid;
  imported_count integer := 0;
  skipped_count integer := 0;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Tệp CSV tối đa 5.000 dòng'; end if;
  for item in select * from jsonb_array_elements(p_rows) loop
    if coalesce((item->>'amount_minor')::bigint, 0) <= 0 then raise exception 'CSV có số tiền không hợp lệ'; end if;
    if not exists (select 1 from public.accounts where id = (item->>'account_id')::uuid and owner_id = auth.uid() and not is_archived) then raise exception 'Tài khoản trong CSV không hợp lệ'; end if;
    if nullif(item->>'category_id', '') is not null and not exists (select 1 from public.categories where id = (item->>'category_id')::uuid and owner_id = auth.uid()) then raise exception 'Danh mục trong CSV không hợp lệ'; end if;
    v_fingerprint := encode(digest(concat_ws('|', item->>'occurred_on', item->>'amount_minor', item->>'note', item->>'account_id', coalesce(item->>'category_id', ''), item->>'kind'), 'sha256'), 'hex');
    fingerprint_id := null;
    insert into public.transaction_import_fingerprints(owner_id, fingerprint, source)
      values (auth.uid(), v_fingerprint, left(coalesce(p_source, 'bank_csv'), 80))
      on conflict (owner_id, fingerprint) do nothing returning id into fingerprint_id;
    if fingerprint_id is null then skipped_count := skipped_count + 1; continue; end if;
    insert into public.transactions(owner_id, account_id, category_id, kind, amount_minor, note, occurred_on)
      values (auth.uid(), (item->>'account_id')::uuid, nullif(item->>'category_id', '')::uuid,
        coalesce(item->>'kind', 'expense'), (item->>'amount_minor')::bigint, left(coalesce(item->>'note', ''), 500), (item->>'occurred_on')::date)
      returning id into v_transaction_id;
    update public.transaction_import_fingerprints set transaction_id = v_transaction_id where id = fingerprint_id;
    imported_count := imported_count + 1;
  end loop;
  return jsonb_build_object('imported', imported_count, 'skipped', skipped_count);
end;
$$;

grant execute on function public.import_bank_transactions(jsonb, text) to authenticated;
