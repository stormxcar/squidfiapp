create or replace function public.create_group_invite(p_group_id uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  raw_token text;
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'Chỉ chủ nhóm mới có thể tạo lời mời';
  end if;
  raw_token := rtrim(replace(replace(encode(gen_random_bytes(24), 'base64'), '+', '-'), '/', '_'), '=');
  insert into public.invitation_tokens(group_id, token_hash, created_by)
  values (p_group_id, encode(digest(raw_token, 'sha256'), 'hex'), auth.uid());
  return raw_token;
end;
$$;
