-- P0 finance workflows: recurring bills, auditable groups, safe invitations and backup restore.

create table if not exists public.recurring_bills (
  id uuid primary key default extensions.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  amount_minor bigint not null check (amount_minor > 0),
  account_id uuid not null references public.accounts(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  recurrence_rule text not null check (recurrence_rule in ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_due_on date not null,
  note text not null default '',
  is_active boolean not null default true,
  last_notified_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists recurring_bills_owner_due_idx
  on public.recurring_bills(owner_id, next_due_on)
  where is_active = true;

create table if not exists public.group_audit_logs (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists group_audit_logs_group_created_idx
  on public.group_audit_logs(group_id, created_at desc);

alter table public.recurring_bills enable row level security;
alter table public.group_audit_logs enable row level security;

drop policy if exists recurring_bills_all_own on public.recurring_bills;
create policy recurring_bills_all_own on public.recurring_bills
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists group_audit_logs_select_member on public.group_audit_logs;
create policy group_audit_logs_select_member on public.group_audit_logs
  for select to authenticated using (public.is_group_member(group_id));

-- Clients can never forge an audit record. Triggers below run with definer rights.
revoke insert, update, delete on public.group_audit_logs from authenticated;
grant select on public.group_audit_logs to authenticated;

create or replace function public.log_group_expense_change()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.group_audit_logs(group_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    coalesce(new.group_id, old.group_id), auth.uid(), lower(tg_op), 'group_expense', coalesce(new.id, old.id),
    jsonb_build_object(
      'before', case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
      'after', case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
    )
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_expense_audit on public.group_expenses;
create trigger group_expense_audit
  after insert or update or delete on public.group_expenses
  for each row execute function public.log_group_expense_change();

create or replace function public.log_group_member_change()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.group_audit_logs(group_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    coalesce(new.group_id, old.group_id), auth.uid(), lower(tg_op), 'group_member',
    coalesce(new.user_id, old.user_id),
    jsonb_build_object(
      'before', case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
      'after', case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
    )
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists group_member_audit on public.group_members;
create trigger group_member_audit
  after insert or update or delete on public.group_members
  for each row execute function public.log_group_member_change();

create or replace function public.log_settlement_change()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.group_audit_logs(group_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    coalesce(new.group_id, old.group_id), auth.uid(), lower(tg_op), 'settlement', coalesce(new.id, old.id),
    jsonb_build_object(
      'before', case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
      'after', case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
    )
  );
  return coalesce(new, old);
end;
$$;

drop trigger if exists settlement_audit on public.settlements;
create trigger settlement_audit
  after insert or update or delete on public.settlements
  for each row execute function public.log_settlement_change();

alter table public.invitation_tokens add column if not exists revoked_at timestamptz;
create index if not exists invitation_tokens_active_idx
  on public.invitation_tokens(group_id, expires_at)
  where revoked_at is null;

drop policy if exists invitation_tokens_owner_select on public.invitation_tokens;
drop policy if exists invitation_tokens_owner_update on public.invitation_tokens;
drop policy if exists invitation_tokens_owner_delete on public.invitation_tokens;
create policy invitation_tokens_owner_select on public.invitation_tokens
  for select to authenticated using (public.is_group_owner(group_id));
create policy invitation_tokens_owner_update on public.invitation_tokens
  for update to authenticated using (public.is_group_owner(group_id)) with check (public.is_group_owner(group_id));
create policy invitation_tokens_owner_delete on public.invitation_tokens
  for delete to authenticated using (public.is_group_owner(group_id));

create or replace function public.create_group_invite_v2(
  p_group_id uuid,
  p_expires_in_days integer default 7,
  p_max_uses integer default 10
)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  raw_token text;
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'Chỉ chủ nhóm mới có thể tạo lời mời';
  end if;
  if p_expires_in_days not between 1 and 30 then
    raise exception 'Thời hạn lời mời phải từ 1 đến 30 ngày';
  end if;
  if p_max_uses not between 1 and 100 then
    raise exception 'Số lượt dùng phải từ 1 đến 100';
  end if;
  raw_token := rtrim(replace(replace(encode(gen_random_bytes(24), 'base64'), '+', '-'), '/', '_'), '=');
  insert into public.invitation_tokens(group_id, token_hash, created_by, expires_at, max_uses)
  values (p_group_id, encode(digest(raw_token, 'sha256'), 'hex'), auth.uid(), now() + make_interval(days => p_expires_in_days), p_max_uses);
  return raw_token;
end;
$$;

create or replace function public.revoke_group_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.invitation_tokens
  set revoked_at = coalesce(revoked_at, now())
  where id = p_invite_id and public.is_group_owner(group_id);
  if not found then raise exception 'Không tìm thấy lời mời hoặc bạn không có quyền'; end if;
end;
$$;

create or replace function public.accept_group_invite(p_token text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  invite public.invitation_tokens%rowtype;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập để tham gia nhóm'; end if;
  select * into invite from public.invitation_tokens
  where token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and revoked_at is null
    and expires_at > now()
    and used_count < max_uses
  for update;
  if not found then raise exception 'Lời mời không hợp lệ, đã thu hồi hoặc đã hết hạn'; end if;
  insert into public.group_members(group_id, user_id, role, status)
  values (invite.group_id, auth.uid(), 'member', 'active')
  on conflict (group_id, user_id) do update set status = 'active';
  update public.invitation_tokens set used_count = used_count + 1 where id = invite.id;
  return invite.group_id;
end;
$$;

-- Restore only data owned by the current user. IDs are preserved so references remain valid.
create or replace function public.restore_user_backup(p_backup jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  restored jsonb := '{}'::jsonb;
  item jsonb;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập để khôi phục dữ liệu'; end if;
  if jsonb_typeof(p_backup) <> 'object' then raise exception 'Tệp sao lưu không hợp lệ'; end if;

  if p_backup ? 'profile' then
    update public.profiles set
      display_name = left(coalesce(p_backup->'profile'->>'display_name', display_name), 120),
      avatar_url = nullif(left(coalesce(p_backup->'profile'->>'avatar_url', ''), 1000), '')
    where id = auth.uid();
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_backup->'accounts', '[]'::jsonb)) loop
    insert into public.accounts(id, owner_id, name, type, currency, opening_balance_minor, is_archived)
    values (coalesce(nullif(item->>'id','')::uuid, extensions.gen_random_uuid()), auth.uid(), left(item->>'name', 120),
      coalesce(item->>'type','cash'), coalesce(item->>'currency','VND'), coalesce((item->>'opening_balance_minor')::bigint,0), coalesce((item->>'is_archived')::boolean,false))
    on conflict (id) do update set name = excluded.name, type = excluded.type, currency = excluded.currency,
      opening_balance_minor = excluded.opening_balance_minor, is_archived = excluded.is_archived
      where public.accounts.owner_id = auth.uid();
  end loop;

  for item in select * from jsonb_array_elements(coalesce(p_backup->'categories', '[]'::jsonb)) loop
    insert into public.categories(id, owner_id, name, kind, icon_key, color_token, is_default)
    values (coalesce(nullif(item->>'id','')::uuid, extensions.gen_random_uuid()), auth.uid(), left(item->>'name', 120),
      coalesce(item->>'kind','expense'), coalesce(item->>'icon_key','receipt-outline'), coalesce(item->>'color_token','tide'), coalesce((item->>'is_default')::boolean,false))
    on conflict (id) do update set name = excluded.name, kind = excluded.kind, icon_key = excluded.icon_key,
      color_token = excluded.color_token, is_default = excluded.is_default
      where public.categories.owner_id = auth.uid();
  end loop;

  for item in select * from jsonb_array_elements(coalesce(p_backup->'transactions', '[]'::jsonb)) loop
    insert into public.transactions(id, owner_id, account_id, category_id, kind, amount_minor, currency, note, occurred_on)
    values (coalesce(nullif(item->>'id','')::uuid, extensions.gen_random_uuid()), auth.uid(), (item->>'account_id')::uuid,
      nullif(item->>'category_id','')::uuid, coalesce(item->>'kind','expense'), (item->>'amount_minor')::bigint,
      coalesce(item->>'currency','VND'), left(coalesce(item->>'note',''), 500), coalesce((item->>'occurred_on')::date,current_date))
    on conflict (id) do update set account_id = excluded.account_id, category_id = excluded.category_id, kind = excluded.kind,
      amount_minor = excluded.amount_minor, currency = excluded.currency, note = excluded.note, occurred_on = excluded.occurred_on
      where public.transactions.owner_id = auth.uid();
  end loop;

  for item in select * from jsonb_array_elements(coalesce(p_backup->'budgets', '[]'::jsonb)) loop
    insert into public.budgets(id, owner_id, category_id, limit_minor, period_start, period_end)
    values (coalesce(nullif(item->>'id','')::uuid, extensions.gen_random_uuid()), auth.uid(), (item->>'category_id')::uuid,
      (item->>'limit_minor')::bigint, (item->>'period_start')::date, (item->>'period_end')::date)
    on conflict (id) do update set category_id = excluded.category_id, limit_minor = excluded.limit_minor,
      period_start = excluded.period_start, period_end = excluded.period_end
      where public.budgets.owner_id = auth.uid();
  end loop;

  restored := jsonb_build_object(
    'accounts', jsonb_array_length(coalesce(p_backup->'accounts', '[]'::jsonb)),
    'categories', jsonb_array_length(coalesce(p_backup->'categories', '[]'::jsonb)),
    'transactions', jsonb_array_length(coalesce(p_backup->'transactions', '[]'::jsonb)),
    'budgets', jsonb_array_length(coalesce(p_backup->'budgets', '[]'::jsonb))
  );
  return restored;
end;
$$;

create trigger recurring_bills_updated_at before update on public.recurring_bills
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.recurring_bills to authenticated;
grant execute on function public.create_group_invite_v2(uuid, integer, integer) to authenticated;
grant execute on function public.revoke_group_invite(uuid) to authenticated;
grant execute on function public.restore_user_backup(jsonb) to authenticated;
