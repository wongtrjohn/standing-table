-- social_supps.sql — choose who sees each supplement or medicine (run after shared_supps.sql)
-- ===========================================================================
-- Run once in the Supabase SQL editor. Safe to re-run. Nothing you've saved is changed.
--
-- Sharing supplements now works like sharing your Daily summary: in Intake → Social → Share
-- you pick a person, which of your supplements and medicines they see, and for how long.
-- Before this, a supplement switched to "Share with friends" was seen by everyone on your
-- shared lists. After it, no one sees one until you pick them.
--
-- Who can see what:
--   * intake_viewers.supps: the ids of the ones each person sees; supps_until: until when.
--   * shared_supps holds only the product (name, brand, serving, nutrients, label picture,
--     HealthHub link), never your doses, days, plans or notes. A row is seen only by the
--     people whose list has it.

alter table public.intake_viewers add column if not exists supps text[] not null default '{}';
alter table public.intake_viewers add column if not exists supps_until date;   -- null: until you stop
alter table public.intake_viewers drop constraint if exists intake_viewers_supps_size;
alter table public.intake_viewers add constraint intake_viewers_supps_size check (cardinality(supps) <= 60);

-- something has to be shared
alter table public.intake_viewers drop constraint if exists intake_viewers_shares_something;
alter table public.intake_viewers add constraint intake_viewers_shares_something
  check (summary or goal or cardinality(supps) > 0);

-- someone sees a share only while something in it is still shared
drop policy if exists intake_viewers_viewer_read on public.intake_viewers;
create policy intake_viewers_viewer_read on public.intake_viewers
  for select using (
    viewer = auth.uid() and active and public.shares_a_list_with_me(owner)
    and ((summary and (until_day is null or until_day >= current_date))
      or (goal and (goal_until is null or goal_until >= current_date))
      or (cardinality(supps) > 0 and (supps_until is null or supps_until >= current_date))));

-- "Has this person shared this supplement with me, and is it still shared?"
create or replace function public.supp_shared_with_me(p_owner uuid, p_supp text)
returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.shares_a_list_with_me(p_owner) and exists (
    select 1 from public.intake_viewers v
    where v.owner = p_owner and v.viewer = auth.uid() and v.active
      and p_supp = any(v.supps) and (v.supps_until is null or v.supps_until >= current_date)
  );
$$;
revoke all on function public.supp_shared_with_me(uuid, text) from public, anon;
grant execute on function public.supp_shared_with_me(uuid, text) to authenticated;

-- only the people you picked see a shared supplement (it was everyone on your lists)
do $$
begin
  if to_regclass('public.shared_supps') is null then
    raise exception 'Run supabase/shared_supps.sql first, then this.';
  end if;
  drop policy if exists shared_supps_friends_read on public.shared_supps;
  create policy shared_supps_friends_read on public.shared_supps
    for select using (public.supp_shared_with_me(owner, supp_id));
end $$;
