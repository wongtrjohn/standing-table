-- Photo memory: photo reading learns from what you pick — Supabase schema change
-- ===========================================================================
-- Run it after photo_reading.sql, in the Supabase SQL editor. Nothing to fill in. Safe to re-run:
-- what's remembered is kept. Then paste the newest supabase/functions/read-photo over the old one.
-- Until both are in place, photo reading works as before and remembers nothing.
--
-- How it learns: when you add food from a photo, a small copy of that photo is kept here with the
-- names you settled on. With your next photo, the function looks up the most alike of them and
-- shows those to the AI with their right names, and tells it which names you've had to correct.
--
-- What is kept, for each person: small photos (the 10 newest of each dish, and 300 in all; the oldest go first), the names, what the
-- AI had said, and "look", the numbers that say what the photo looks like. Each person's is theirs
-- only: nobody else can read it through the app, the owner of photo reading included. They can see
-- and delete it in the app (your account → Photo reading). It's all deleted if the owner switches
-- them off or their account goes.

do $$ begin
  if to_regprocedure('public.photo_ai_can(uuid)') is null then
    raise exception 'Run photo_reading.sql first, then this one. Nothing was changed.';
  end if;
end $$;

create table if not exists public.photo_ai_memory (
  id      uuid primary key default gen_random_uuid(),
  person  uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default clock_timestamp(),
  photo   bytea not null,          -- a small JPEG
  dishes  jsonb not null,          -- [{ name, said }]: said is the AI's name for it; none if you added it
  wrong   jsonb not null default '[]'::jsonb, -- names the AI gave that you left out
  look    real[]                   -- 768 numbers, length 1; empty if they couldn't be made
);
create index if not exists photo_ai_memory_mine on public.photo_ai_memory (person, at desc);
alter table public.photo_ai_memory enable row level security;
revoke all on public.photo_ai_memory from public, anon, authenticated; -- only through the functions below

-- may this person's photos be kept? They must have agreed to the notice that says so (its 2nd wording).
create or replace function public.photo_ai_learns(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p is not null and public.photo_ai_can(p)
     and exists (select 1 from public.photo_ai_agreed a where a.person = p and a.words >= 2);
$$;

-- ── keep one: asked by the app once you've added the food ────────────────
create or replace function public.photo_ai_remember(p_photo text, p_dishes jsonb, p_wrong jsonb, p_look real[]) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pic bytea; ds jsonb; ws jsonb; size float8;
begin
  if not public.photo_ai_learns(me) then return false; end if;
  if p_photo is null or length(p_photo) > 140000 then return false; end if; -- about 100 KB
  pic := decode(p_photo, 'base64');
  if substring(pic from 1 for 3) <> '\xffd8ff'::bytea then return false; end if; -- not a JPEG

  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name', n, 'said', nullif(s, ''))) order by i) into ds from (
    select i, left(trim(regexp_replace(d->>'name', '\s+', ' ', 'g')), 100) as n, left(trim(regexp_replace(d->>'said', '\s+', ' ', 'g')), 100) as s
    from jsonb_array_elements(case when jsonb_typeof(p_dishes) = 'array' then p_dishes else '[]'::jsonb end) with ordinality x(d, i)
    where jsonb_typeof(d) = 'object' and i <= 12) t
  where n <> '';
  if ds is null then return false; end if;
  select coalesce(jsonb_agg(w), '[]'::jsonb) into ws from (
    select left(trim(regexp_replace(d, '\s+', ' ', 'g')), 100) as w
    from jsonb_array_elements_text(case when jsonb_typeof(p_wrong) = 'array' then p_wrong else '[]'::jsonb end) with ordinality x(d, i) where i <= 6) t
  where w <> '';

  -- the look, made length 1, so two can be compared by multiplying them
  if array_length(p_look, 1) = 768 and array_position(p_look, null) is null then
    select sqrt(sum(v::float8 * v)) into size from unnest(p_look) v;
    if size > 0 and size < 1e6 then select array_agg((v / size)::real order by i) into p_look from unnest(p_look) with ordinality x(v, i); else p_look := null; end if;
  else p_look := null; end if;

  insert into public.photo_ai_memory (person, photo, dishes, wrong, look) values (me, pic, ds, ws, p_look);
  -- 10 of each dish: a photo goes once it's not among the 10 newest of any dish in it, so one with a
  -- dish you rarely have stays. Then 300 in all.
  delete from public.photo_ai_memory where person = me and id not in (
    select id from (
      select id, row_number() over (partition by dish order by at desc, id) as nth
      from (select distinct m.id, m.at, lower(d->>'name') as dish from public.photo_ai_memory m, jsonb_array_elements(m.dishes) d where m.person = me) x) y
    where nth <= 10);
  delete from public.photo_ai_memory where person = me and id not in
    (select id from public.photo_ai_memory where person = me order by at desc, id limit 300);
  return true;
exception when invalid_parameter_value then return false; -- not base64
end $$;

-- ── look up: asked by the function before it asks the AI ─────────────────
-- photos: your most alike ones, the most alike first, no dish more than twice.
-- fixes: names you've had to correct, the most often first: [{ said, name, times }]
create or replace function public.photo_ai_recall(p_look real[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  ph jsonb; fx jsonb;
begin
  if not public.photo_ai_learns(me) then return jsonb_build_object('learns', false); end if;
  if array_length(p_look, 1) = 768 then
    select jsonb_agg(jsonb_build_object('image', replace(encode(m.photo, 'base64'), E'\n', ''), 'dishes', m.dishes, 'wrong', m.wrong, 'alike', round(a.alike::numeric, 3)) order by a.alike desc) into ph
    from (
      select id, alike from (
        select id, alike, row_number() over (partition by dishes->0->>'name' order by alike desc) as nth
        from (
          select id, dishes, (select sum(x.a::float8 * x.b) from unnest(m.look, p_look) x(a, b)) as alike
          from public.photo_ai_memory m where person = me and look is not null) l) r
      where nth <= 2 order by alike desc limit 4) a
    join public.photo_ai_memory m on m.id = a.id;
  end if;
  select jsonb_agg(jsonb_build_object('said', said, 'name', name, 'times', times) order by times desc, last desc) into fx from (
    select d->>'said' as said, d->>'name' as name, count(*) as times, max(at) as last
    from public.photo_ai_memory, jsonb_array_elements(dishes) d
    where person = me and d ? 'said' and lower(d->>'said') <> lower(d->>'name')
    group by 1, 2 order by 3 desc, 4 desc limit 30) f;
  return jsonb_build_object('learns', true, 'photos', coalesce(ph, '[]'::jsonb), 'fixes', coalesce(fx, '[]'::jsonb));
end $$;

-- ── see them, and delete them ────────────────────────────────────────────
-- 12 at a time, newest first; p_before: the "at" of the last one you have. most: how many it holds,
-- and each: how many of one dish. They're the same numbers as in photo_ai_remember above, for the app to show.
create or replace function public.photo_ai_kept(p_before timestamptz default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', (select count(*) from public.photo_ai_memory where person = auth.uid()),
    'most', 300, 'each', 10,
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'at', at, 'image', replace(encode(photo, 'base64'), E'\n', ''), 'dishes', dishes, 'wrong', wrong) order by at desc)
      from (select * from public.photo_ai_memory where person = auth.uid() and (p_before is null or at < p_before) order by at desc limit 12) t), '[]'::jsonb));
$$;

-- one of them, or, with nothing, all of them; gives back how many are left
create or replace function public.photo_ai_forget(p_id uuid default null) returns int
language plpgsql security definer set search_path = public as $$
begin
  delete from public.photo_ai_memory where person = auth.uid() and (p_id is null or id = p_id);
  return (select count(*) from public.photo_ai_memory where person = auth.uid());
end $$;

-- switched off by the owner: theirs is deleted too
create or replace function public.photo_ai_forget_them() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.photo_ai_memory where person = old.person;
  return null;
end $$;
drop trigger if exists photo_ai_forget_them on public.photo_ai_people;
create trigger photo_ai_forget_them after delete on public.photo_ai_people for each row execute function public.photo_ai_forget_them();

-- signed-in people only; the helpers for no one
revoke all on function public.photo_ai_learns(uuid), public.photo_ai_forget_them(), public.photo_ai_remember(text, jsonb, jsonb, real[]), public.photo_ai_recall(real[]),
  public.photo_ai_kept(timestamptz), public.photo_ai_forget(uuid) from public, anon, authenticated;
grant execute on function public.photo_ai_remember(text, jsonb, jsonb, real[]), public.photo_ai_recall(real[]), public.photo_ai_kept(timestamptz), public.photo_ai_forget(uuid) to authenticated;

select 'Photo memory is ready: up to 300 photos each, the 10 newest of each dish.' as done;
