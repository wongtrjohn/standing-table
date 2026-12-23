-- Photo reading: a photo of your food, or of a label, read by an AI — Supabase schema change
-- ===========================================================================
-- Before you run it: put YOUR email on the line just below, between the quotes. It must be the
-- email you sign in to the app with. That account becomes the owner: the one who picks which
-- friends can use this. (Don't save your email in the copy on GitHub: anyone can read that one.)

select set_config('photo_ai.owner_email', 'PUT-YOUR-EMAIL-HERE', false);

-- Then run the whole file in the Supabase SQL editor. Safe to re-run: your friends, your settings
-- and today's counts are kept. If something is wrong it stops with a message and changes nothing.
-- It goes with the function in supabase/functions/read-photo (see the README for the setup).
-- Until both are in place the app shows no photo reading; everything else works as before.
--
-- Who can use it: the owner, and the friends the owner switches on in the app (your account →
-- Photo reading). A friend is someone on at least one shared list with the owner; once they're on
-- none, it stops for them too. Each person must first agree to the notice in the app.
--
-- What is kept: who's switched on, who agreed and when, and how many photos each person read
-- today and yesterday. Never a photo, and never what was in it.
-- (photo_memory.sql, if you run it too, keeps small food photos so it can learn. It says what.)

-- ── settings: one row ────────────────────────────────────────────────────
create table if not exists public.photo_ai (
  one_row     boolean primary key default true check (one_row),
  owner       uuid not null references auth.users(id) on delete cascade,
  running     boolean not null default true,                       -- the owner's switch for everyone
  engine      text not null default 'google' check (engine in ('google', 'claude')),
  model       text check (char_length(model) between 1 and 80),    -- empty: the function's own choice for that AI
  per_person  int not null default 15  check (per_person between 1 and 500),   -- photos a day, each
  per_day     int not null default 450 check (per_day between 1 and 100000),   -- photos a day, everyone together (Google's free plan: 500)
  per_minute  int not null default 12  check (per_minute between 1 and 1000)   -- photos a minute, everyone together (Google's free plan: 15)
);

create table if not exists public.photo_ai_people (
  person      uuid primary key references auth.users(id) on delete cascade,
  added_at    timestamptz not null default now()
);

-- words: which wording of the notice they agreed to, and engine: which AI it was about.
-- Nothing in words means they've switched photo reading off for themselves.
create table if not exists public.photo_ai_agreed (
  person      uuid primary key references auth.users(id) on delete cascade,
  words       int,
  engine      text,
  at          timestamptz not null default now()
);

create table if not exists public.photo_ai_days (
  person      uuid not null references auth.users(id) on delete cascade,
  day         date not null,
  n           int not null default 0,
  ticket      uuid,             -- the last photo's, so one the AI never answered can be given back
  primary key (person, day)
);
create table if not exists public.photo_ai_minutes (
  minute      timestamptz primary key,
  n           int not null default 0
);

-- Nobody reads or writes these directly, the owner included: only through the functions below.
alter table public.photo_ai         enable row level security;
alter table public.photo_ai_people  enable row level security;
alter table public.photo_ai_agreed  enable row level security;
alter table public.photo_ai_days    enable row level security;
alter table public.photo_ai_minutes enable row level security;
revoke all on public.photo_ai, public.photo_ai_people, public.photo_ai_agreed, public.photo_ai_days, public.photo_ai_minutes from public, anon, authenticated;

-- ── the day: Google's free allowance starts again at midnight in California ──
-- (4 pm in Singapore; 3 pm from mid-March to early November)
create or replace function public.photo_ai_day() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'America/Los_Angeles')::date;
$$;
create or replace function public.photo_ai_resets() returns timestamptz
language sql stable set search_path = public as $$
  select ((public.photo_ai_day() + 1)::timestamp at time zone 'America/Los_Angeles');
$$;

-- "Is this person on a shared list with me?" (also created by products.sql, shared_sets.sql,
-- meal_shares.sql, notifications.sql and shared_supps.sql, all the same)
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

-- the owner, or a friend the owner switched on who is still on a shared list with them
create or replace function public.photo_ai_can(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.photo_ai s
    where s.owner = p
       or (exists (select 1 from public.photo_ai_people x where x.person = p)
           and exists (select 1 from public.shared_table_members a
                       join public.shared_table_members b on b.table_id = a.table_id
                       where a.user_id = s.owner and b.user_id = p))
  );
$$;

-- ── what the app asks when it opens ──────────────────────────────────────
create or replace function public.photo_ai_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s public.photo_ai;
  a public.photo_ai_agreed;
  used int;
begin
  select * into s from public.photo_ai;
  if me is null or s.owner is null or not public.photo_ai_can(me) then
    return jsonb_build_object('allowed', false);
  end if;
  if not s.running and me <> s.owner then
    return jsonb_build_object('allowed', false);
  end if;
  select * into a from public.photo_ai_agreed where person = me;
  select n into used from public.photo_ai_days where person = me and day = public.photo_ai_day();
  return jsonb_build_object(
    'allowed', true,
    'owner', me = s.owner,
    'running', s.running,
    'engine', s.engine,
    'agreed', case when a.engine = s.engine then a.words end,
    'off', a.person is not null and a.words is null,
    'per_person', s.per_person,
    'left', greatest(0, s.per_person - coalesce(used, 0)),
    'resets', public.photo_ai_resets());
end $$;

-- Agree to the notice (p_words: its wording, p_engine: the AI it names), or, with no wording,
-- switch photo reading off for yourself. If the owner changed the AI meanwhile, nothing is kept
-- and the app shows the new notice.
create or replace function public.photo_ai_agree(p_words int, p_engine text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  now_engine text;
begin
  if me is null or not public.photo_ai_can(me) then return jsonb_build_object('allowed', false); end if;
  select engine into now_engine from public.photo_ai;
  if p_words is null or p_engine = now_engine then
    insert into public.photo_ai_agreed (person, words, engine, at) values (me, p_words, p_engine, now())
    on conflict (person) do update set words = excluded.words, engine = excluded.engine, at = excluded.at;
  end if;
  return public.photo_ai_me();
end $$;

-- ── for the owner ────────────────────────────────────────────────────────
create or replace function public.photo_ai_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s public.photo_ai;
begin
  select * into s from public.photo_ai;
  if auth.uid() is null or s.owner is distinct from auth.uid() then return null; end if;
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(person order by added_at) from public.photo_ai_people), '[]'::jsonb),
    'running', s.running, 'engine', s.engine, 'model', s.model,
    'per_person', s.per_person, 'per_day', s.per_day,
    'used', coalesce((select sum(n) from public.photo_ai_days where day = public.photo_ai_day()), 0));
end $$;

-- switch one friend on or off
create or replace function public.photo_ai_let(p_person uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.photo_ai where owner = auth.uid()) then
    raise exception 'Only the owner can choose who uses photo reading.';
  end if;
  if p_on then
    if p_person = auth.uid() or not public.shares_a_list_with_me(p_person) then
      raise exception 'They need to be on a shared list with you first.';
    end if;
    insert into public.photo_ai_people (person) values (p_person) on conflict do nothing;
  else
    delete from public.photo_ai_people where person = p_person;
  end if;
  return public.photo_ai_admin();
end $$;

-- pause it for everyone, or change which AI reads the photos (everyone is asked to agree again,
-- as the notice names it). Leave a value empty to keep it as it is.
create or replace function public.photo_ai_change(p_running boolean, p_engine text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.photo_ai where owner = auth.uid()) then
    raise exception 'Only the owner can change photo reading.';
  end if;
  update public.photo_ai set
    running = coalesce(p_running, running),
    model   = case when p_engine is not null and p_engine <> engine then null else model end,
    engine  = coalesce(p_engine, engine);
  return public.photo_ai_admin();
end $$;

-- ── one photo: asked by the function before it sends anything to the AI ──
-- Checks everything, counts the photo, and says which AI to use. The settings row is locked while
-- it does, so two photos at the same moment can't both take the last one.
create or replace function public.photo_ai_take() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  s public.photo_ai;
  a public.photo_ai_agreed;
  today date := public.photo_ai_day();
  this_minute timestamptz := date_trunc('minute', now());
  mine int; everyone int; lately int;
  t uuid := gen_random_uuid();
begin
  if me is null then return jsonb_build_object('ok', false, 'why', 'signin'); end if;
  if not public.photo_ai_can(me) then return jsonb_build_object('ok', false, 'why', 'no'); end if;
  select * into s from public.photo_ai for update;
  if not s.running then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  select * into a from public.photo_ai_agreed where person = me;
  if a.words is null or a.engine is distinct from s.engine then return jsonb_build_object('ok', false, 'why', 'agree'); end if;

  select coalesce(max(n) filter (where person = me), 0), coalesce(sum(n), 0) into mine, everyone from public.photo_ai_days where day = today;
  if mine >= s.per_person then
    return jsonb_build_object('ok', false, 'why', 'person', 'per_person', s.per_person, 'left', 0, 'resets', public.photo_ai_resets());
  end if;
  if everyone >= s.per_day then
    return jsonb_build_object('ok', false, 'why', 'app', 'resets', public.photo_ai_resets());
  end if;
  select coalesce(max(n), 0) into lately from public.photo_ai_minutes where minute = this_minute;
  if lately >= s.per_minute then
    return jsonb_build_object('ok', false, 'why', 'busy', 'wait', greatest(3, ceil(60 - extract(second from now()))::int + 1));
  end if;

  insert into public.photo_ai_days (person, day, n, ticket) values (me, today, 1, t)
    on conflict (person, day) do update set n = photo_ai_days.n + 1, ticket = excluded.ticket;
  insert into public.photo_ai_minutes (minute, n) values (this_minute, 1)
    on conflict (minute) do update set n = photo_ai_minutes.n + 1;
  delete from public.photo_ai_days where day < today - 1;
  delete from public.photo_ai_minutes where minute < now() - interval '10 minutes';
  return jsonb_build_object('ok', true, 'engine', s.engine, 'model', s.model, 'ticket', t,
    'per_person', s.per_person, 'left', s.per_person - mine - 1, 'resets', public.photo_ai_resets());
end $$;

-- the AI didn't answer: that photo doesn't count towards your day. Only the function knows the ticket.
create or replace function public.photo_ai_give_back(p_ticket uuid) returns void
language sql security definer set search_path = public as $$
  update public.photo_ai_days set n = greatest(0, n - 1), ticket = null
  where person = auth.uid() and ticket = p_ticket;
$$;

-- signed-in people only; the helpers for no one
revoke all on function public.photo_ai_day(), public.photo_ai_resets(), public.photo_ai_can(uuid), public.photo_ai_me(), public.photo_ai_agree(int, text),
  public.photo_ai_admin(), public.photo_ai_let(uuid, boolean), public.photo_ai_change(boolean, text), public.photo_ai_take(), public.photo_ai_give_back(uuid) from public, anon, authenticated;
grant execute on function public.photo_ai_me(), public.photo_ai_agree(int, text), public.photo_ai_admin(), public.photo_ai_let(uuid, boolean),
  public.photo_ai_change(boolean, text), public.photo_ai_take(), public.photo_ai_give_back(uuid) to authenticated;

-- ── the owner, from the email at the top ─────────────────────────────────
do $$
declare
  mail text := lower(trim(current_setting('photo_ai.owner_email', true)));
  who uuid;
begin
  if coalesce(mail, '') in ('', 'put-your-email-here') then
    if exists (select 1 from public.photo_ai) then return; end if; -- run again without it: the owner stays
    raise exception 'Put your email at the top of this file first, then run it again. Nothing was changed.';
  end if;
  select id into who from auth.users where lower(email) = mail;
  if who is null then
    raise exception 'No one signs in to the app with that email. Check it at the top of this file, then run it again. Nothing was changed.';
  end if;
  insert into public.photo_ai (owner) values (who) on conflict (one_row) do update set owner = excluded.owner;
end $$;
select set_config('photo_ai.owner_email', '', false);

select 'Photo reading is ready for the function.' as done;
