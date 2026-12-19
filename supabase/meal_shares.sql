-- Share my meals with people — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor, after intake.sql. Safe to re-run.
-- Needed for Intake → Sharing → People. Without it the app says so, and
-- share links (food_shares.sql) and everything else work as before.
--
-- You choose people you are on at least one shared list with. For each one:
--   * from all days, or from a day you pick, and new days as you log them
--   * on or off at any time; off hides everything from them at once
-- They see, signed in, only: the foods on those days (name, amount, meal,
-- nutrients), the goals you shared, and your display name. Never weight, age,
-- sex, places, photos or reviews. Sharing goes one way: they don't see yours
-- unless you add them, and you don't see theirs unless they add you.
-- If you stop sharing every list with someone, they stop seeing your meals.

create table if not exists public.intake_viewers (
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  viewer      uuid not null references auth.users(id) on delete cascade,
  from_day    date,                          -- null: all days
  active      boolean not null default true,
  goals       jsonb check (goals is null or octet_length(goals::text) <= 20000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (owner, viewer),
  check (owner <> viewer)
);
create index if not exists intake_viewers_viewer on public.intake_viewers (viewer);

alter table public.intake_viewers enable row level security;

-- "Is this person on a shared list with me?" (also in shared_sets.sql and products.sql)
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

-- you manage the people you share with; only people on a shared list with you
drop policy if exists intake_viewers_owner_read on public.intake_viewers;
create policy intake_viewers_owner_read on public.intake_viewers
  for select using (owner = auth.uid());
drop policy if exists intake_viewers_owner_add on public.intake_viewers;
create policy intake_viewers_owner_add on public.intake_viewers
  for insert with check (owner = auth.uid() and public.shares_a_list_with_me(viewer));
drop policy if exists intake_viewers_owner_change on public.intake_viewers;
create policy intake_viewers_owner_change on public.intake_viewers
  for update using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists intake_viewers_owner_remove on public.intake_viewers;
create policy intake_viewers_owner_remove on public.intake_viewers
  for delete using (owner = auth.uid());

-- the people sharing with you see that they are (only while it's on)
drop policy if exists intake_viewers_viewer_read on public.intake_viewers;
create policy intake_viewers_viewer_read on public.intake_viewers
  for select using (viewer = auth.uid() and active and public.shares_a_list_with_me(owner));

-- Someone's meals, for a person they share with: the days after p_until - p_days,
-- up to p_until, inside what they share. Null when they don't share with you.
create or replace function public.shared_meals(p_owner uuid, p_until date, p_days int)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g public.intake_viewers;
  lo date;
begin
  if auth.uid() is null or p_owner is null or p_until is null then return null; end if;
  select * into g from public.intake_viewers
    where owner = p_owner and viewer = auth.uid() and active;
  if not found or not public.shares_a_list_with_me(p_owner) then return null; end if;
  lo := p_until - greatest(1, least(coalesce(p_days, 60), 400));
  if g.from_day is not null and lo < g.from_day - 1 then lo := g.from_day - 1; end if;
  return jsonb_build_object(
    'name',  (select p.name from public.profiles p where p.id = p_owner),
    'from',  g.from_day,
    'goals', g.goals,
    'since', lo + 1,
    'more',  exists (select 1 from public.intake_entries e where e.owner = p_owner and e.day <= lo
                       and (g.from_day is null or e.day >= g.from_day)),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('day', e.day, 'slot', e.slot, 'name', e.name, 'qty', e.qty, 'n', e.n)
                       order by e.day, e.created_at)
      from public.intake_entries e
      where e.owner = p_owner and e.day > lo and e.day <= p_until
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.shared_meals(uuid, date, int) from public, anon;
grant execute on function public.shared_meals(uuid, date, int) to authenticated;
