-- day_plans.sql — Plan my day: a Day of places, shared with the people you pick
-- ===========================================================================
-- Run once in the Supabase SQL editor, after links.sql and notifications.sql.
-- Safe to re-run. Until it has run, the app says so under Social → Plan my day,
-- and everything else works as before.
--
-- A Day is a date, a name if you like, and its places in order. Each place can
-- have a time and a short note.
--
-- Who sees a Day:
--   * People you pick (day_viewers), only while you both share a list. It stays on
--     until you switch it off, and covers every Day dated from when you switched it on.
--     Each person can either see your Days, or add places to them too.
--     They see each place's details and, for the places YOU added, your scores, your
--     review and what you spent.
--   * Anyone with a Day's link, if you switch that Day's link on. It shows the places and
--     their photos, times and notes. Your scores, reviews and spending are left out unless you
--     switch those on for that link too.
--   * A Day marked private is seen by nobody you've picked, whatever is switched on.
--
-- Never sent: who you ate with, your other visits, or any place not in the Day. A place
-- a friend added shows their note and name, never their scores or spending.

create table if not exists public.day_plans (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day         date not null check (day between date '2000-01-01' and date '2100-01-01'), -- a real date: 'infinity' is one to Postgres
  name        text check (name is null or char_length(name) between 1 and 80),
  private     boolean not null default false,   -- kept from the people you share your Days with
  closed_at   timestamptz,                      -- closed by hand; a past Day counts as closed anyway
  token       text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
                check (char_length(token) between 32 and 80),
  link_on     boolean not null default false,   -- the link works
  link_full   boolean not null default false,   -- the link shows your scores, reviews and spending
  told        uuid[] not null default '{}',     -- who has been sent a notification about it
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists day_plans_owner on public.day_plans (owner, day desc);

create table if not exists public.day_stops (
  id               uuid primary key default gen_random_uuid(),
  plan_id          uuid not null references public.day_plans(id) on delete cascade,
  added_by         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pos              double precision not null default 0,
  at_time          text check (at_time is null or at_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note             text check (note is null or char_length(note) <= 300),
  -- the place's details when it was added (name, address, photos…), so the Day still
  -- reads right if the place is deleted. No scores, review or spending are kept here
  place            jsonb not null check (jsonb_typeof(place) = 'object' and octet_length(place::text) <= 12000
                     and coalesce(char_length(place ->> 'name'), 0) between 1 and 200),
  place_id         uuid references public.places(id) on delete set null,
  shared_place_id  uuid references public.shared_places(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists day_stops_plan on public.day_stops (plan_id, pos);
create index if not exists day_stops_added_by on public.day_stops (added_by);

create table if not exists public.day_viewers (
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  viewer      uuid not null references auth.users(id) on delete cascade,
  active      boolean not null default true,
  can_add     boolean not null default false,
  since       date not null default current_date,  -- Days from this one on
  told        boolean not null default false,      -- they've been told you share your Days
  created_at  timestamptz not null default now(),
  primary key (owner, viewer),
  check (owner <> viewer)
);
create index if not exists day_viewers_viewer on public.day_viewers (viewer);

-- a friend's Close: puts the Day away for them, and nobody else
create table if not exists public.day_closed (
  plan_id     uuid not null references public.day_plans(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  closed_at   timestamptz not null default now(),
  primary key (plan_id, user_id)
);

alter table public.day_plans   enable row level security;
alter table public.day_stops   enable row level security;
alter table public.day_viewers enable row level security;
alter table public.day_closed  enable row level security;

-- "Is this person on a shared list with me?" (also in meal_shares.sql, notifications.sql and others)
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

-- What the person asking can do with a Day: 'owner', 'add' (see it and add places),
-- 'see', or null for nothing. A finished Day can still be seen, but not added to.
-- (a day's slack, since the database's date can be behind or ahead of the phone's)
create or replace function public.day_access(p_plan uuid)
returns text
language sql stable security definer set search_path = public as $$
  select case
    when p.owner = auth.uid() then 'owner'
    when not p.private and v.active and p.day >= v.since and public.shares_a_list_with_me(p.owner)
      then case when v.can_add and p.closed_at is null and p.day >= current_date - 1 then 'add' else 'see' end
  end
  from public.day_plans p
  left join public.day_viewers v on v.owner = p.owner and v.viewer = auth.uid()
  where p.id = p_plan;
$$;
revoke all on function public.day_access(uuid) from public, anon;
grant execute on function public.day_access(uuid) to authenticated;

-- your Days are yours alone here; friends read them through shared_days(), which leaves out the link's code
drop policy if exists day_plans_owner_all on public.day_plans;
create policy day_plans_owner_all on public.day_plans
  for all using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists day_stops_read on public.day_stops;
create policy day_stops_read on public.day_stops
  for select using (added_by = auth.uid() or public.day_access(plan_id) = 'owner');
drop policy if exists day_stops_add on public.day_stops;
create policy day_stops_add on public.day_stops
  for insert with check (added_by = auth.uid() and public.day_access(plan_id) in ('owner', 'add'));
drop policy if exists day_stops_change on public.day_stops;
create policy day_stops_change on public.day_stops
  for update using (public.day_access(plan_id) = 'owner' or (added_by = auth.uid() and public.day_access(plan_id) = 'add'))
  with check (public.day_access(plan_id) = 'owner' or (added_by = auth.uid() and public.day_access(plan_id) = 'add'));
drop policy if exists day_stops_remove on public.day_stops;
create policy day_stops_remove on public.day_stops
  for delete using (added_by = auth.uid() or public.day_access(plan_id) = 'owner');
-- once a place is in a Day, only its order, time and note change
revoke update on public.day_stops from anon, authenticated;
grant update (pos, at_time, note) on public.day_stops to authenticated;

drop policy if exists day_viewers_owner_read on public.day_viewers;
create policy day_viewers_owner_read on public.day_viewers
  for select using (owner = auth.uid());
drop policy if exists day_viewers_owner_add on public.day_viewers;
create policy day_viewers_owner_add on public.day_viewers
  for insert with check (owner = auth.uid() and public.shares_a_list_with_me(viewer));
drop policy if exists day_viewers_owner_change on public.day_viewers;
create policy day_viewers_owner_change on public.day_viewers
  for update using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists day_viewers_owner_remove on public.day_viewers;
create policy day_viewers_owner_remove on public.day_viewers
  for delete using (owner = auth.uid());

drop policy if exists day_closed_mine on public.day_closed;
create policy day_closed_mine on public.day_closed
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.day_access(plan_id) is not null);

-- at most 40 places in a Day, and 500 Days each
create or replace function public.day_stops_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.day_stops where plan_id = new.plan_id) >= 40 then
    raise exception 'A Day holds up to 40 places. Take one out first.';
  end if;
  return new;
end $$;
drop trigger if exists day_stops_cap on public.day_stops;
create trigger day_stops_cap before insert on public.day_stops
  for each row execute function public.day_stops_cap();

create or replace function public.day_plans_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.day_plans where owner = new.owner) >= 500 then
    raise exception 'You can keep up to 500 Days. Delete an old one first.';
  end if;
  return new;
end $$;
drop trigger if exists day_plans_cap on public.day_plans;
create trigger day_plans_cap before insert on public.day_plans
  for each row execute function public.day_plans_cap();

-- A Day's places, in order. p_full: with the owner's scores, review and spending.
-- p_names: with who added each one, for people in the app. Only the functions below use it.
-- A place of the owner's still in their journal shows its details as they are now, not as they were when
-- added. A friend's shows what they added, and nothing later from their journal.
create or replace function public.day_stops_json(p_plan uuid, p_full boolean, p_names boolean)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(
      jsonb_build_object('id', s.id, 'pos', s.pos, 'time', s.at_time, 'note', s.note, 'place', s.place || coalesce(live.facts, '{}'::jsonb))
      || case when p_names then jsonb_build_object('mine', s.added_by = auth.uid(),
           'by', case when s.added_by <> d.owner then (select f.name from public.profiles f where f.id = s.added_by) end) else '{}'::jsonb end
      || case when p_full and s.added_by = d.owner and v.verdict is not null then jsonb_build_object('verdict', v.verdict) else '{}'::jsonb end
      order by s.pos, s.created_at), '[]'::jsonb)
  from public.day_stops s
  join public.day_plans d on d.id = s.plan_id
  -- to_jsonb() so this also works where website.sql, hours.sql or spend.sql hasn't run
  left join lateral (select to_jsonb(x) as j from public.places x where x.id = s.place_id and x.owner = s.added_by and s.added_by = d.owner) p on true
  left join lateral (
    select jsonb_object_agg(e.key, e.value) as facts from jsonb_each(p.j) e
    where e.key in ('name', 'cuisine', 'hood', 'address', 'price', 'lat', 'lng', 'website', 'hours', 'photos') and jsonb_typeof(e.value) <> 'null'
  ) live on true
  -- your review: from your journal, or, if you've scored it only there, from the shared list it came from
  left join lateral (select to_jsonb(x) as j from public.shared_reviews x where x.place_id = s.shared_place_id and x.user_id = s.added_by limit 1) r on true
  left join lateral (
    select jsonb_object_agg(e.key, e.value) as verdict
    from jsonb_each(case when p.j ->> 'overall' is not null or r.j is null then p.j else r.j end) e
    where e.key in ('s', 'overall', 'again', 'dish', 'note', 'spent', 'people') and jsonb_typeof(e.value) <> 'null' and e.value <> '""'::jsonb
      -- a note is a review once the place is scored; before that it's a reminder to yourself. And never someone
      -- else's words, copied into your journal with a place from a shared list
      and (e.key not in ('note', 'dish') or ((case when p.j ->> 'overall' is not null or r.j is null then p.j else r.j end) ->> 'overall' is not null
        and not exists (select 1 from public.place_links l join public.shared_places o on o.id = l.shared_place_id
          where l.owner = s.added_by and l.place_id = s.place_id and o.created_by is distinct from s.added_by and to_jsonb(o) ->> e.key = e.value #>> '{}')))
  ) v on true
  where s.plan_id = p_plan;
$$;
revoke all on function public.day_stops_json(uuid, boolean, boolean) from public, anon, authenticated;

-- Everyone who shares their Days with you, and those Days: open ones, and ones that
-- finished in the last month. A Day with nothing in it shows only to people who can add to it.
create or replace function public.shared_days()
returns jsonb
language sql stable security definer set search_path = public as $$
  with who as (
    select v.owner, v.can_add, v.since, f.name
    from public.day_viewers v
    left join public.profiles f on f.id = v.owner
    where v.viewer = auth.uid() and v.active and public.shares_a_list_with_me(v.owner)
  )
  select jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('owner', w.owner, 'name', w.name, 'can_add', w.can_add) order by w.name) from who w), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', x.id, 'owner', x.owner, 'by', x.by, 'day', x.day, 'name', x.name, 'closed', x.closed_at is not null,
          'can_add', x.can_add, 'done', x.done, 'stops', public.day_stops_json(x.id, true, true))
          order by x.day, x.created_at)
      from (
        select p.id, p.owner, w.name as by, p.day, p.name, p.closed_at, p.created_at, w.can_add,
          exists (select 1 from public.day_closed c where c.plan_id = p.id and c.user_id = auth.uid()) as done
        from who w
        join public.day_plans p on p.owner = w.owner and not p.private and p.day >= greatest(w.since, current_date - 31)
        where w.can_add or exists (select 1 from public.day_stops s where s.plan_id = p.id)
        order by p.day desc, p.created_at desc
        limit 100
      ) x
    ), '[]'::jsonb));
$$;
revoke all on function public.shared_days() from public, anon;
grant execute on function public.shared_days() to authenticated;

-- What a Day's link shows, signed in or not. Null when the code is wrong or the link is off.
create or replace function public.day_by_link(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  p public.day_plans;
begin
  if p_token is null or char_length(p_token) < 32 then return null; end if;
  select * into p from public.day_plans where token = p_token and link_on;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', p.id, 'by', (select f.name from public.profiles f where f.id = p.owner),
    'day', p.day, 'name', p.name, 'closed', p.closed_at is not null, 'full', p.link_full,
    'stops', public.day_stops_json(p.id, p.link_full, false));
end;
$$;
revoke all on function public.day_by_link(text) from public;
grant execute on function public.day_by_link(text) to anon, authenticated;

-- a new kind of notification: a Day shared with you, or places added to yours
do $$
begin
  if to_regclass('public.notifications') is not null then
    alter table public.notifications drop constraint if exists notifications_kind_check;
    alter table public.notifications add constraint notifications_kind_check
      check (kind in ('visit_tag', 'list_invite', 'food_share', 'goal_set', 'day_plan'));
  end if;
end $$;
