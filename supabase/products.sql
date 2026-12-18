-- Products: their own table, shareable with friends — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor. Safe to re-run.
-- Until it has run, the app keeps products inside intake_settings as before.
-- After it has run, the app moves those products here by itself the next time
-- you open it, so editing on two devices no longer overwrites each other, and
-- you can share a product with the people on your shared lists.
--
-- Who can see what:
--   * your products: only you, unless you switch on "Share with friends"
--   * a shared product: you, plus anyone who is on at least one shared list
--     with you. They can read and log it, or save their own copy; only you
--     can change or delete yours.

create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  brand       text check (char_length(brand) <= 80),
  serving     text check (char_length(serving) <= 80),
  barcode     text check (barcode ~ '^[0-9]{0,14}$'),
  note        text check (char_length(note) <= 1000),
  n           jsonb not null default '{}'::jsonb check (octet_length(n::text) <= 4000),
  from_sample text check (char_length(from_sample) <= 60),
  shared      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists products_owner on public.products (owner);
create index if not exists products_shared on public.products (owner) where shared;

alter table public.products enable row level security;

-- "Is this person on a shared list with me?" Runs with the definer's rights so
-- it can look at list memberships, but it only ever answers about the caller.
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

drop policy if exists products_owner_all on public.products;
create policy products_owner_all on public.products
  for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists products_friends_read on public.products;
create policy products_friends_read on public.products
  for select
  using (shared and public.shares_a_list_with_me(owner));

-- At most 300 products per person.
create or replace function public.products_cap() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.products where owner = new.owner) >= 300 then
    raise exception 'You can keep up to 300 products.';
  end if;
  return new;
end $$;
drop trigger if exists products_cap on public.products;
create trigger products_cap before insert on public.products
  for each row execute function public.products_cap();
