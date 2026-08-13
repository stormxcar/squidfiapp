-- Full-text and related-name search for the transaction list.
-- The RPC keeps filtering and cursor pagination on Supabase instead of
-- loading a larger client-side window and filtering incomplete data.

create index if not exists transactions_note_search_idx
  on public.transactions using gin (to_tsvector('simple', coalesce(note, '')));
create index if not exists accounts_owner_name_search_idx
  on public.accounts(owner_id, lower(name));
create index if not exists categories_owner_name_search_idx
  on public.categories(owner_id, lower(name));

create or replace function public.search_transactions(
  p_owner_id uuid,
  p_search text default null,
  p_kind text default null,
  p_account_id uuid default null,
  p_category_id uuid default null,
  p_amount_min bigint default null,
  p_amount_max bigint default null,
  p_date_start date default null,
  p_date_end date default null,
  p_cursor_occurred_on date default null,
  p_cursor_id uuid default null,
  p_limit integer default 50
)
returns table(
  id uuid,
  kind text,
  amount_minor bigint,
  note text,
  occurred_on date,
  account_id uuid,
  category_id uuid,
  transfer_pair_id uuid,
  transfer_direction text,
  updated_at timestamptz,
  account_name text,
  category_name text,
  category_icon_key text
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with query_input as (
    select nullif(trim(coalesce(p_search, '')), '') as query
  )
  select
    t.id,
    t.kind,
    t.amount_minor,
    t.note,
    t.occurred_on,
    t.account_id,
    t.category_id,
    t.transfer_pair_id,
    t.transfer_direction,
    t.updated_at,
    a.name as account_name,
    c.name as category_name,
    c.icon_key as category_icon_key
  from public.transactions t
  join public.accounts a on a.id = t.account_id and a.owner_id = t.owner_id
  left join public.categories c on c.id = t.category_id and c.owner_id = t.owner_id
  cross join query_input q
  where t.owner_id = (select auth.uid())
    and t.owner_id = p_owner_id
    and (p_kind is null or t.kind = p_kind)
    and (p_account_id is null or t.account_id = p_account_id)
    and (p_category_id is null or t.category_id = p_category_id)
    and (p_amount_min is null or t.amount_minor >= p_amount_min)
    and (p_amount_max is null or t.amount_minor <= p_amount_max)
    and (p_date_start is null or t.occurred_on >= p_date_start)
    and (p_date_end is null or t.occurred_on <= p_date_end)
    and (
      q.query is null
      or t.note ilike '%' || q.query || '%'
      or a.name ilike '%' || q.query || '%'
      or coalesce(c.name, '') ilike '%' || q.query || '%'
      or to_tsvector('simple', concat_ws(' ', t.note, a.name, c.name))
        @@ plainto_tsquery('simple', q.query)
    )
    and (
      p_cursor_occurred_on is null
      or t.occurred_on < p_cursor_occurred_on
      or (t.occurred_on = p_cursor_occurred_on and t.id < p_cursor_id)
    )
  order by t.occurred_on desc, t.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 50);
$$;

revoke all on function public.search_transactions(uuid, text, text, uuid, uuid, bigint, bigint, date, date, date, uuid, integer) from public, anon;
grant execute on function public.search_transactions(uuid, text, text, uuid, uuid, bigint, bigint, date, date, date, uuid, integer) to authenticated;
