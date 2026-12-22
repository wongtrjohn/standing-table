-- summary_places.sql — places in the Daily summary you share with someone
-- ===========================================================================
-- Run once in the Supabase SQL editor, after social.sql. Safe to re-run.
--
-- Someone who shares their Daily summary with a person can also show the places
-- they ate at (a switch in Intake → Social → Share, and in Sharing). For each food
-- logged from a place, that person then sees the place's name, cuisine, area,
-- address, price, website and hours.
--
-- Never sent: scores, notes, what was spent, who came, photos of the place, or any
-- place no shared food was logged at. Share links (food_shares.sql) never carry places.
-- It's off for everyone you already share with, until you turn it on. Nothing is deleted.

alter table public.intake_viewers add column if not exists places boolean not null default false;

-- as in social.sql, plus each food's place (only when the person sharing shows places)
create or replace function public.shared_meals(p_owner uuid, p_until date, p_days int)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g public.intake_viewers;
  lo date;
  hi date;
  foods jsonb;
  spots jsonb := '{}'::jsonb;
begin
  if auth.uid() is null or p_owner is null or p_until is null then return null; end if;
  select * into g from public.intake_viewers
    where owner = p_owner and viewer = auth.uid() and active and summary
      and (until_day is null or until_day >= current_date);
  if not found or not public.shares_a_list_with_me(p_owner) then return null; end if;
  hi := p_until;
  if g.until_day is not null and hi > g.until_day then hi := g.until_day; end if;
  lo := hi - greatest(1, least(coalesce(p_days, 60), 400));
  if g.from_day is not null and lo < g.from_day - 1 then lo := g.from_day - 1; end if;

  -- a food's place: their own copy (p:), else the shared-list one (s:), else just its name (n:).
  -- to_jsonb() so this also works where links.sql, website.sql or hours.sql hasn't run
  select coalesce(jsonb_agg(
      jsonb_build_object('day', x.e -> 'day', 'slot', x.e -> 'slot', 'name', x.e -> 'name', 'qty', x.e -> 'qty', 'n', x.e -> 'n',
                         'photo', x.e -> 'photos' -> 0 ->> 't')
      || case when x.k is null then '{}'::jsonb else jsonb_build_object('place', x.k) end
      order by x.day, x.created_at), '[]'::jsonb)
    into foods
  from (
    select e.day, e.created_at, to_jsonb(e) as e,
      case when not g.places then null
        when e.place_id is not null then 'p:' || e.place_id::text
        when to_jsonb(e) ->> 'shared_place_id' is not null then 's:' || (to_jsonb(e) ->> 'shared_place_id')
        when nullif(trim(to_jsonb(e) ->> 'place_name'), '') is not null then 'n:' || left(trim(to_jsonb(e) ->> 'place_name'), 160)
      end as k
    from public.intake_entries e
    where e.owner = p_owner and e.day > lo and e.day <= hi
  ) x;

  if g.places then
    select coalesce(jsonb_object_agg(k.k, jsonb_strip_nulls(jsonb_build_object(
        'name', coalesce(d.p ->> 'name', case when k.k like 'n:%' then substr(k.k, 3) end),
        'cuisine', d.p -> 'cuisine', 'hood', d.p -> 'hood', 'address', d.p -> 'address', 'price', d.p -> 'price',
        'lat', d.p -> 'lat', 'lng', d.p -> 'lng', 'website', d.p -> 'website', 'hours', d.p -> 'hours'))), '{}'::jsonb)
      into spots
    from (select distinct f ->> 'place' as k from jsonb_array_elements(foods) f where f ? 'place') k
    left join lateral (
      select to_jsonb(p) as p from public.places p where k.k = 'p:' || p.id::text and p.owner = p_owner
      union all
      select to_jsonb(sp) from public.shared_places sp where k.k = 's:' || sp.id::text
    ) d on true
    where d.p is not null or k.k like 'n:%';
  end if;

  return jsonb_build_object(
    'name',  (select p.name from public.profiles p where p.id = p_owner),
    'from',  g.from_day,
    'until', g.until_day,
    'goals', g.goals,
    'since', lo + 1,
    'more',  exists (select 1 from public.intake_entries e where e.owner = p_owner and e.day <= lo
                       and (g.from_day is null or e.day >= g.from_day)),
    'places', spots,
    'entries', foods
  );
end;
$$;
revoke all on function public.shared_meals(uuid, date, int) from public, anon;
grant execute on function public.shared_meals(uuid, date, int) to authenticated;
