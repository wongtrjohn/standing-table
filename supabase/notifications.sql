-- Notifications: a ping in someone's inbox — Supabase schema change
-- ===========================================================================
-- Run once in the Supabase SQL editor, after meal_shares.sql. Safe to re-run.
-- Until it has run, the app has no bell and sends no pings; everything else
-- works as before.
--
-- A notification goes from you to one person, and only to someone on at least
-- one shared list with you. The app sends one when you:
--   * add them to a visit ("Did you eat at … with …?"): it carries what they
--     need to answer: the place, the day, who came, the dishes and your review
--   * invite them to one of your shared lists (they tap Join)
--   * share your food log (and goals) with them
--   * share a set of nutrition goals with friends
-- Only the two of you can see it. They can mark it read and answer it (yes or
-- no); nothing else about it can be changed. Either of you can delete it.

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  recipient   uuid not null references auth.users(id) on delete cascade,
  sender      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('visit_tag', 'list_invite', 'food_share', 'goal_set', 'day_plan')),
  data        jsonb not null default '{}'::jsonb
              check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 40000),
  read_at     timestamptz,
  answer      text check (answer is null or answer in ('yes', 'no')),
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  check (recipient <> sender)
);
create index if not exists notifications_recipient on public.notifications (recipient, created_at desc);
create index if not exists notifications_sender on public.notifications (sender, created_at desc);

alter table public.notifications enable row level security;

-- "Is this person on a shared list with me?" (also in meal_shares.sql, shared_sets.sql, products.sql)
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

drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications
  for select using (recipient = auth.uid() or sender = auth.uid());

drop policy if exists notifications_send on public.notifications;
create policy notifications_send on public.notifications
  for insert with check (sender = auth.uid() and recipient <> auth.uid() and public.shares_a_list_with_me(recipient));

drop policy if exists notifications_answer on public.notifications;
create policy notifications_answer on public.notifications
  for update using (recipient = auth.uid()) with check (recipient = auth.uid());

drop policy if exists notifications_remove on public.notifications;
create policy notifications_remove on public.notifications
  for delete using (recipient = auth.uid() or sender = auth.uid());

-- the recipient may only mark it read and answer it
revoke update on public.notifications from anon, authenticated;
grant update (read_at, answer, answered_at) on public.notifications to authenticated;

-- At most 100 pings a day from one person, so a mistake can't flood anyone.
create or replace function public.notifications_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.notifications
       where sender = new.sender and created_at > now() - interval '1 day') >= 100 then
    raise exception 'That''s a lot of notifications today — try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists notifications_cap on public.notifications;
create trigger notifications_cap before insert on public.notifications
  for each row execute function public.notifications_cap();

-- Pings arrive at once while the app is open (it also checks every minute).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end $$;
