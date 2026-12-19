-- Food log share links — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor, after intake.sql. Safe to re-run.
-- Needed for "Share a link" in Intake's Daily summary. Without it the app
-- says so, and everything else in Intake works as before.
--
-- A link is a long random code. Anyone who has it can read, without signing in:
--   * the foods logged on the days the link covers (name, amount, meal, nutrients)
--   * the goals the owner shared with it, and the owner's display name
-- Nothing else: no weight, age, sex, places, photos or reviews.
-- The owner can turn a link off (it stops working at once, and works again
-- when turned back on), change its dates, or delete it.

create table if not exists public.intake_shares (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token       text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
                check (char_length(token) between 32 and 80),
  label       text check (label is null or char_length(label) <= 60),
  from_day    date not null,
  to_day      date,                          -- null: up to today, and it keeps going
  active      boolean not null default true,
  goals       jsonb check (goals is null or octet_length(goals::text) <= 20000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (to_day is null or to_day >= from_day)
);
create index if not exists intake_shares_owner on public.intake_shares (owner);

alter table public.intake_shares enable row level security;

-- only the owner sees or changes their links; viewers go through shared_food_log()
drop policy if exists intake_shares_owner_all on public.intake_shares;
create policy intake_shares_owner_all on public.intake_shares
  for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

-- at most 20 links each
create or replace function public.intake_shares_cap() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.intake_shares where owner = new.owner) >= 20 then
    raise exception 'You can have up to 20 share links. Delete one first.';
  end if;
  return new;
end;
$$;
drop trigger if exists intake_shares_cap on public.intake_shares;
create trigger intake_shares_cap before insert on public.intake_shares
  for each row execute function public.intake_shares_cap();

-- What a link shows. Returns null when the code is wrong or the link is off.
-- Days are capped at 400 so one link never returns more than about a year.
create or replace function public.shared_food_log(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s public.intake_shares;
  last_day date;
begin
  if p_token is null or char_length(p_token) < 32 then return null; end if;
  select * into s from public.intake_shares where token = p_token and active;
  if not found then return null; end if;
  last_day := coalesce(s.to_day, s.from_day + 400);
  if last_day > s.from_day + 400 then last_day := s.from_day + 400; end if;
  return jsonb_build_object(
    'name',  (select p.name from public.profiles p where p.id = s.owner),
    'label', s.label,
    'from',  s.from_day,
    'to',    s.to_day,
    'goals', s.goals,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('day', e.day, 'slot', e.slot, 'name', e.name, 'qty', e.qty, 'n', e.n)
                       order by e.day, e.created_at)
      from public.intake_entries e
      where e.owner = s.owner and e.day between s.from_day and last_day
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.shared_food_log(text) from public;
grant execute on function public.shared_food_log(text) to anon, authenticated;
