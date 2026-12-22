-- Supplements and medicines shared with friends — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor. Safe to re-run. It only adds a new, empty
-- table: nothing you've saved is moved or changed.
-- Only needed for "Share with friends" on Intake → Supplements.
--
-- Who can see what:
--   * a supplement or medicine you switch to "Share with friends": you, plus anyone
--     who is on at least one shared list with you. They can add their own copy;
--     only you can change or remove yours.
--   * only the product is stored here: its name, brand, serving, nutrients, label
--     picture and HealthHub link. Never your doses, days, plans or notes.

create table if not exists public.shared_supps (
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  supp_id     text not null check (char_length(supp_id) between 1 and 40),
  med         boolean not null default false,
  name        text not null check (char_length(name) between 1 and 120),
  brand       text check (char_length(brand) <= 80),
  serving     text check (char_length(serving) <= 80),
  url         text check (url ~ '^https://www\.healthhub\.sg/[A-Za-z0-9_/-]{1,250}$'),
  n           jsonb not null default '{}'::jsonb check (jsonb_typeof(n) = 'object' and octet_length(n::text) <= 4000),
  photo       jsonb check (photo is null or (jsonb_typeof(photo) = 'object' and octet_length(photo::text) <= 1000)),
  updated_at  timestamptz not null default now(),
  primary key (owner, supp_id)
);

alter table public.shared_supps enable row level security;

-- "Is this person on a shared list with me?" (also created by products.sql, shared_sets.sql,
-- meal_shares.sql and notifications.sql, all the same)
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

drop policy if exists shared_supps_owner_all on public.shared_supps;
create policy shared_supps_owner_all on public.shared_supps
  for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists shared_supps_friends_read on public.shared_supps;
create policy shared_supps_friends_read on public.shared_supps
  for select
  using (public.shares_a_list_with_me(owner));

-- At most 60 per person.
create or replace function public.shared_supps_cap() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.shared_supps where owner = new.owner) >= 60 then
    raise exception 'You can share up to 60 supplements and medicines.';
  end if;
  return new;
end $$;
drop trigger if exists shared_supps_cap on public.shared_supps;
create trigger shared_supps_cap before insert on public.shared_supps
  for each row execute function public.shared_supps_cap();
