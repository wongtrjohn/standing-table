-- Intake tracker + visits — Supabase schema changes
-- ===========================================================================
-- Run this in the Supabase SQL editor BEFORE deploying the intake build.
-- Until it has run, the Intake tab shows a "one step before you start" note
-- and place pages hide the Visits section. Idempotent — safe to re-run.
-- Every table here is private: each row belongs to one owner, who alone can
-- read or change it.

-- 1) What you ate ------------------------------------------------------------
-- One row per food on a day. `base` holds the nutrients of one serving,
-- `n` the nutrients actually eaten (base × qty). A meal logged from a visit
-- keeps its place_id / visit_id so the day links back to the review.
create table if not exists public.intake_entries (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  slot       text not null default 'lunch',
  name       text not null,
  qty        numeric not null default 1,
  base       jsonb not null default '{}'::jsonb,
  n          jsonb not null default '{}'::jsonb,
  src        text,
  place_id   uuid references public.places(id) on delete set null,
  visit_id   uuid,
  created_at timestamptz not null default now()
);
create index if not exists intake_entries_owner_day on public.intake_entries (owner, day);

-- 2) Saved meals -------------------------------------------------------------
-- A named set of foods ("Usual breakfast") you can drop into any meal again.
create table if not exists public.saved_meals (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  slot       text,
  items      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 3) Weight log -----------------------------------------------------------------
create table if not exists public.weights (
  owner uuid not null references auth.users(id) on delete cascade,
  day   date not null,
  kg    numeric not null,
  primary key (owner, day)
);

-- 4) Tracker settings (calorie target, nutrient set, goals) -------------------
create table if not exists public.intake_settings (
  owner      uuid primary key references auth.users(id) on delete cascade,
  settings   jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 5) Visits -----------------------------------------------------------------------
-- A place can hold several dated visits; the place's scores become the
-- average of its scored visits. `people`, `dishes` and `meals` hold who came,
-- what was ordered (with who shared it) and each person's meal.
create table if not exists public.visits (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users(id) on delete cascade,
  place_id   uuid not null references public.places(id) on delete cascade,
  day        date not null,
  slot       text,
  spent      numeric,
  party      integer,
  people     jsonb not null default '[]'::jsonb,
  s          jsonb,
  overall    numeric,
  again      boolean,
  note       text,
  dishes     jsonb not null default '[]'::jsonb,
  meals      jsonb not null default '{}'::jsonb,
  legacy     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists visits_owner_place on public.visits (owner, place_id);

-- 6) Row level security: owner only -------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['intake_entries', 'saved_meals', 'weights', 'intake_settings', 'visits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format('create policy %I on public.%I for all using (owner = auth.uid()) with check (owner = auth.uid())', t || '_owner_all', t);
  end loop;
end $$;
