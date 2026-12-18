-- Size limits and abuse guards for the Intake tables (optional, recommended)
-- ===========================================================================
-- Run once in the Supabase SQL editor. Safe to re-run.
-- The app already keeps itself inside these limits; they stop a buggy or
-- hostile client (anyone who signs in) from filling your database.
-- Existing rows are not checked (NOT VALID), only new writes.

do $$ begin
  alter table public.intake_settings add constraint intake_settings_size
    check (octet_length(settings::text) <= 400000) not valid;          -- ~300 products
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.intake_entries add constraint intake_entries_sizes
    check (char_length(name) <= 200
       and octet_length(base::text) <= 4000
       and octet_length(n::text) <= 4000
       and coalesce(char_length(src), 0) <= 40) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.saved_meals add constraint saved_meals_sizes
    check (char_length(name) <= 200 and octet_length(items::text) <= 100000) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.visits add constraint visits_sizes
    check (coalesce(char_length(note), 0) <= 20000
       and octet_length(dishes::text) <= 100000
       and octet_length(meals::text) <= 100000
       and octet_length(people::text) <= 20000) not valid;
exception when duplicate_object then null; end $$;

-- At most 300 foods on one day, and 60,000 in total, per person.
create or replace function public.intake_entries_cap() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.intake_entries where owner = new.owner and day = new.day) >= 300 then
    raise exception 'Too many foods logged on one day (limit 300).';
  end if;
  if (select count(*) from public.intake_entries where owner = new.owner) >= 60000 then
    raise exception 'Intake history is full (limit 60,000 foods).';
  end if;
  return new;
end $$;
drop trigger if exists intake_entries_cap on public.intake_entries;
create trigger intake_entries_cap before insert on public.intake_entries
  for each row execute function public.intake_entries_cap();

-- At most 500 saved meals per person.
create or replace function public.saved_meals_cap() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select count(*) from public.saved_meals where owner = new.owner) >= 500 then
    raise exception 'Saved meals are full (limit 500).';
  end if;
  return new;
end $$;
drop trigger if exists saved_meals_cap on public.saved_meals;
create trigger saved_meals_cap before insert on public.saved_meals
  for each row execute function public.saved_meals_cap();
