alter table public.group_expenses
  add column if not exists split_method text not null default 'equal'
  check (split_method in ('equal', 'percentage', 'custom'));

create table if not exists public.invitation_tokens (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  max_uses integer not null default 10 check (max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists invitation_tokens_group_idx on public.invitation_tokens(group_id, expires_at);
alter table public.invitation_tokens enable row level security;

create or replace function public.create_group_invite(p_group_id uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  raw_token text;
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'Chỉ chủ nhóm mới có thể tạo lời mời';
  end if;
  raw_token := encode(gen_random_bytes(24), 'base64url');
  insert into public.invitation_tokens(group_id, token_hash, created_by)
  values (p_group_id, encode(digest(raw_token, 'sha256'), 'hex'), auth.uid());
  return raw_token;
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
    and expires_at > now()
    and used_count < max_uses
  for update;
  if not found then raise exception 'Lời mời không hợp lệ hoặc đã hết hạn'; end if;
  insert into public.group_members(group_id, user_id, role, status)
  values (invite.group_id, auth.uid(), 'member', 'active')
  on conflict (group_id, user_id) do update set status = 'active';
  update public.invitation_tokens set used_count = used_count + 1 where id = invite.id;
  return invite.group_id;
end;
$$;

create or replace function public.create_group_expense_with_splits(
  p_group_id uuid,
  p_title text,
  p_total_minor bigint,
  p_paid_by uuid,
  p_occurred_on date,
  p_split_method text,
  p_splits jsonb
)
returns uuid language plpgsql security invoker set search_path = public, extensions as $$
declare
  expense_id uuid;
  split_total bigint;
begin
  if not public.is_group_member(p_group_id) then raise exception 'Bạn không thuộc nhóm này'; end if;
  if p_total_minor <= 0 then raise exception 'Tổng chi phải lớn hơn 0'; end if;
  if p_split_method not in ('equal', 'percentage', 'custom') then raise exception 'Kiểu chia không hợp lệ'; end if;
  if not exists (select 1 from public.group_members where group_id = p_group_id and user_id = p_paid_by and status = 'active') then raise exception 'Người thanh toán không thuộc nhóm'; end if;
  select coalesce(sum((item->>'owed_minor')::bigint), 0) into split_total from jsonb_array_elements(p_splits) item;
  if split_total <> p_total_minor then raise exception 'Tổng phần chia phải bằng tổng chi'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_splits) item
    where not exists (select 1 from public.group_members where group_id = p_group_id and user_id = (item->>'member_id')::uuid and status = 'active')
  ) then raise exception 'Phần chia chứa thành viên không hợp lệ'; end if;
  insert into public.group_expenses(group_id, paid_by, title, total_minor, occurred_on, split_method)
  values (p_group_id, p_paid_by, trim(p_title), p_total_minor, p_occurred_on, p_split_method)
  returning id into expense_id;
  insert into public.group_expense_splits(expense_id, member_id, owed_minor)
  select expense_id, (item->>'member_id')::uuid, (item->>'owed_minor')::bigint
  from jsonb_array_elements(p_splits) item;
  return expense_id;
end;
$$;

grant execute on function public.create_group_invite(uuid) to authenticated;
grant execute on function public.accept_group_invite(text) to authenticated;
grant execute on function public.create_group_expense_with_splits(uuid, text, bigint, uuid, date, text, jsonb) to authenticated;
grant select, insert, update, delete on public.invitation_tokens to authenticated;
