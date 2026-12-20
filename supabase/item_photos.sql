-- Photos on each logged item (not the whole meal)
-- ===========================================================================
-- Run in the Supabase SQL editor after meal_photos.sql. Safe to run again.
-- Until it has run, the app hides photos in Intake and on visits.
--
-- A photo now belongs to what you ate: each item in Intake keeps its own photos,
-- and on a visit each photo is of a dish (with a choice to include it in the
-- review). An item logged from a visit also shows its dish's photos from there.

-- 1) Photos on each logged item: [{ id, t: thumbnail url, f: full url }] -------------
alter table public.intake_entries add column if not exists photos jsonb not null default '[]'::jsonb;

-- 2) Photos added to a whole meal before this move onto an item in that meal ---------
-- (the meal's first item; open it in Intake to see them). The meal's row is then cleared.
do $$ begin
  if to_regclass('public.intake_photos') is not null then
    update public.intake_entries e
       set photos = e.photos || coalesce((
             select jsonb_agg(x.p order by x.ord)
               from jsonb_array_elements(ip.photos) with ordinality as x(p, ord)
              where not exists (select 1 from jsonb_array_elements(e.photos) y where y->>'id' = x.p->>'id')), '[]'::jsonb)
      from public.intake_photos ip
     where ip.owner = e.owner and ip.day = e.day and ip.slot = e.slot
       and jsonb_typeof(ip.photos) = 'array' and jsonb_typeof(e.photos) = 'array'
       and e.id = (select e2.id from public.intake_entries e2
                    where e2.owner = ip.owner and e2.day = ip.day and e2.slot = ip.slot
                    order by e2.created_at, e2.id limit 1);
    delete from public.intake_photos ip
     where exists (select 1 from public.intake_entries e where e.owner = ip.owner and e.day = ip.day and e.slot = ip.slot);
  end if;
end $$;

-- What moved (one row per item that now has photos)
select day, slot, name, jsonb_array_length(photos) as photos
  from public.intake_entries
 where jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) > 0
 order by day desc, created_at;
