-- social.sql — what you share with someone, and for how long (run after meal_shares.sql)
--
-- Sharing with a person (Intake → Social → Share) can now be:
--   * your Daily summary: what you ate each day and how your goals went (as before), and/or
--   * your Nutrition goals: the goals you use, to look at or copy.
-- Each can last until you stop it, or until a day you choose.
-- A shared Daily summary also shows a small picture of each food that has one.
--
-- Safe to run more than once. Nothing is deleted: everyone you already share with
-- keeps seeing your Daily summary, until you stop it.

alter table public.intake_viewers add column if not exists summary boolean not null default true;
alter table public.intake_viewers add column if not exists goal boolean not null default false;
alter table public.intake_viewers add column if not exists until_day date;   -- Daily summary: last day it's shared (null: until you stop)
alter table public.intake_viewers add column if not exists goal_until date;  -- Nutrition goals: the same

-- something has to be shared
alter table public.intake_viewers drop constraint if exists intake_viewers_shares_something;
alter table public.intake_viewers add constraint intake_viewers_shares_something check (summary or goal);

-- someone sees a share only while something in it is still shared
drop policy if exists intake_viewers_viewer_read on public.intake_viewers;
create policy intake_viewers_viewer_read on public.intake_viewers
  for select using (
    viewer = auth.uid() and active and public.shares_a_list_with_me(owner)
    and ((summary and (until_day is null or until_day >= current_date))
      or (goal and (goal_until is null or goal_until >= current_date))));

-- the Daily summary someone shares with you: only while it's shared, with the first
-- picture of each food (a small thumbnail; photos are already public links)
create or replace function public.shared_meals(p_owner uuid, p_until date, p_days int)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  g public.intake_viewers;
  lo date;
  hi date;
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
  return jsonb_build_object(
    'name',  (select p.name from public.profiles p where p.id = p_owner),
    'from',  g.from_day,
    'until', g.until_day,
    'goals', g.goals,
    'since', lo + 1,
    'more',  exists (select 1 from public.intake_entries e where e.owner = p_owner and e.day <= lo
                       and (g.from_day is null or e.day >= g.from_day)),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('day', e.day, 'slot', e.slot, 'name', e.name, 'qty', e.qty, 'n', e.n,
                                          'photo', to_jsonb(e) -> 'photos' -> 0 ->> 't')
                       order by e.day, e.created_at)
      from public.intake_entries e
      where e.owner = p_owner and e.day > lo and e.day <= hi
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.shared_meals(uuid, date, int) from public, anon;
grant execute on function public.shared_meals(uuid, date, int) to authenticated;
