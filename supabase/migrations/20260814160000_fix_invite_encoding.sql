-- Fix PostgreSQL compatibility for invitation token generation.
-- `base64url` is not a valid pgcrypto encoding name on the hosted database.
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

revoke all on function public.create_group_invite_v2(uuid, integer, integer) from public, anon;
grant execute on function public.create_group_invite_v2(uuid, integer, integer) to authenticated;
