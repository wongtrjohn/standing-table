-- Linked places: journal ↔ shared lists ↔ meals — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor. Safe to re-run.
-- Run intake.sql first (it creates visits and intake_entries).
-- Until this has run, the app keeps working as before: copies between your
-- journal and shared lists stay one-time snapshots, and nothing syncs.
--
-- What it adds:
--   1) place_links — "this journal place is that shared-list place", per person.
--      A journal place can be linked to places on several shared lists; a
--      shared-list place is linked to at most one of your journal places.
--      Deleting either side just drops the link (the other side is kept).
--   2) visits.shared_place_id — the shared-list place a visit came from
--      ("We went" / a verdict given in a shared list), so editing that
--      verdict later updates the same visit instead of adding another.
--   3) Meals (intake_entries) keep the restaurant's name, and keep pointing at
--      the shared-list place when the journal place is deleted. Deleting a
--      visit keeps its meals and just unlinks them.

-- 1) Links --------------------------------------------------------------------
create table if not exists public.place_links (
  owner            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id         uuid not null references public.places(id) on delete cascade,
  shared_place_id  uuid not null references public.shared_places(id) on delete cascade,
  created_at       timestamptz not null default now(),
  primary key (owner, shared_place_id)
);
create index if not exists place_links_place on public.place_links (place_id);

alter table public.place_links enable row level security;
drop policy if exists place_links_owner_all on public.place_links;
create policy place_links_owner_all on public.place_links
  for all using (owner = auth.uid()) with check (owner = auth.uid());

-- 2) Visits remember the shared-list place they came from -----------------------
alter table public.visits
  add column if not exists shared_place_id uuid references public.shared_places(id) on delete set null;

-- 3) Meals ----------------------------------------------------------------------
alter table public.intake_entries add column if not exists place_name text;
alter table public.intake_entries
  add column if not exists shared_place_id uuid references public.shared_places(id) on delete set null;

-- the restaurant's name on meals already logged from a place
update public.intake_entries e set place_name = p.name
  from public.places p
  where e.place_id = p.id and e.place_name is null;

-- deleting a visit keeps its meals: the link to the visit is cleared
update public.intake_entries e set visit_id = null
  where e.visit_id is not null
    and not exists (select 1 from public.visits v where v.id = e.visit_id);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'intake_entries_visit_fk') then
    alter table public.intake_entries
      add constraint intake_entries_visit_fk foreign key (visit_id)
      references public.visits(id) on delete set null;
  end if;
end $$;

-- deleting a journal place keeps its meals: they keep the name, and point at a
-- linked shared-list place if there is one (runs before the link is removed)
create or replace function public.places_keep_meals() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.intake_entries e set
    place_name = coalesce(e.place_name, old.name),
    shared_place_id = coalesce(e.shared_place_id, (
      select l.shared_place_id from public.place_links l
      where l.place_id = old.id and l.owner = old.owner
      order by l.created_at limit 1))
  where e.place_id = old.id and e.owner = old.owner;
  return old;
end $$;
drop trigger if exists places_keep_meals on public.places;
create trigger places_keep_meals before delete on public.places
  for each row execute function public.places_keep_meals();
