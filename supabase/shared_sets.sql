-- Goal sets shared with friends — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor. Safe to re-run.
-- Only needed for "Share with friends" on a goal set. The Share button (a link
-- that carries the set) works without it.
--
-- Who can see what:
--   * a set you switch to "Share with friends": you, plus anyone who is on at
--     least one shared list with you. They can add their own copy; only you
--     can change or remove yours.
--   * only the goals are stored here: never food logs, weight, age or sex.

create table if not exists public.shared_goal_sets (
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  set_id      text not null check (char_length(set_id) between 1 and 40),
  name        text not null check (char_length(name) between 1 and 40),
  data        jsonb not null check (octet_length(data::text) <= 20000),
  updated_at  timestamptz not null default now(),
  primary key (owner, set_id)
);

alter table public.shared_goal_sets enable row level security;

-- "Is this person on a shared list with me?" (also created by products.sql)
create or replace function public.shares_a_list_with_me(other uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.shared_table_members a
    join public.shared_table_members b on b.table_id = a.table_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;
revoke all on function public.shares_a_list_with_me(uuid) from public, anon;
grant execute on function public.shares_a_list_with_me(uuid) to authenticated;

drop policy if exists shared_goal_sets_owner_all on public.shared_goal_sets;
create policy shared_goal_sets_owner_all on public.shared_goal_sets
  for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists shared_goal_sets_friends_read on public.shared_goal_sets;
create policy shared_goal_sets_friends_read on public.shared_goal_sets
  for select
  using (public.shares_a_list_with_me(owner));

-- At most 5 shared sets per person (the app keeps 5 sets). Updating one that
-- is already shared is always allowed.
create or replace function public.shared_goal_sets_cap() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from public.shared_goal_sets where owner = new.owner and set_id = new.set_id) then
    return new;
  end if;
  if (select count(*) from public.shared_goal_sets where owner = new.owner) >= 5 then
    raise exception 'You can share up to 5 goal sets.';
  end if;
  return new;
end $$;
drop trigger if exists shared_goal_sets_cap on public.shared_goal_sets;
create trigger shared_goal_sets_cap before insert on public.shared_goal_sets
  for each row execute function public.shared_goal_sets_cap();
