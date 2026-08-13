create table public.profile_aliases (
  owner_id uuid not null references auth.users(id) on delete cascade,
  target_profile_id uuid not null references public.profiles(id) on delete cascade,
  alias text not null check (char_length(trim(alias)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, target_profile_id)
);

create index profile_aliases_target_idx on public.profile_aliases(target_profile_id);
create trigger profile_aliases_updated_at before update on public.profile_aliases for each row execute function public.set_updated_at();

alter table public.profile_aliases enable row level security;

create policy "profile_aliases_select_own" on public.profile_aliases
for select to authenticated using (owner_id = (select auth.uid()));

create policy "profile_aliases_insert_own" on public.profile_aliases
for insert to authenticated with check (
  owner_id = (select auth.uid())
  and (target_profile_id = (select auth.uid()) or public.shares_group_with(target_profile_id))
);

create policy "profile_aliases_update_own" on public.profile_aliases
for update to authenticated using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid())
  and (target_profile_id = (select auth.uid()) or public.shares_group_with(target_profile_id))
);

create policy "profile_aliases_delete_own" on public.profile_aliases
for delete to authenticated using (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.profile_aliases to authenticated;
