-- Ensure Plus (vanilla): put the pack label's numbers on every stored copy
-- ===========================================================================
-- One-off. Run in the Supabase SQL editor. Safe to run again (a second run changes nothing).
--
-- Why it's needed: a logged food keeps the numbers it had when you logged it. Before
-- 18 Dec 2026 the built-in Ensure Plus came from Abbott's website panel, which had no
-- vitamin A, sodium, potassium, vitamin K, iron or phosphorus, and rounded protein and fat
-- (14.8 g, 11.7 g). It was then changed to the Singapore pack label, but food logged
-- before that, saved meals, visit dishes and your own copy of the item kept the old
-- numbers. This sets all of them to the label values below.
--
-- The label values, per 1 pack (237 ml), in the units the app uses:
--   Energy 356 kcal · Fluid 237 ml · Protein 14.81 g · Fat 11.66 g · Saturated fat 1.4 g
--   Carbohydrate 47.9 g · Sugars 11.4 g · Sodium 284 mg · Potassium 474 mg
--   Calcium 277 mg · Phosphorus 218 mg · Magnesium 71 mg · Iron 5 mg · Zinc 3.8 mg
--   Copper 0.43 mg · Manganese 1.2 mg · Vitamin C 28 mg · Vitamin B6 0.64 mg
--   Folate 78 µg · Vitamin B12 1.54 µg · Vitamin K 28 µg · Vitamin D 4 µg
--   Vitamin A 277 µg (RE): from 692 IU retinol + 692 IU beta-carotene
--     692 IU retinol × 0.3 µg per IU = 207.6 µg retinol
--     692 IU beta-carotene × 0.6 µg per IU = 415.2 µg beta-carotene; ÷ 6 = 69.2 µg RE
--     207.6 + 69.2 = 276.8, rounded to 277 µg RE
--   Fibre isn't listed on the pack, so it stays blank (not 0).
--
-- What it changes:
--   1) every logged Ensure Plus (past and present): its per-pack numbers, and its totals
--      (per-pack × the number of packs you logged)
--   2) Ensure Plus inside saved meals
--   3) Ensure Plus as a dish on a visit
--   4) your own copy of the item (its picture and name are kept)
--   5) a copy kept in your settings (from before products.sql)
-- It matches the names "Ensure Plus (vanilla)", "Ensure Plus vanilla" and "Ensure Plus"
-- (any capitals and spaces). Other Ensure drinks (Gold, chocolate…) are left alone and
-- counted at the end so you can see them.
-- Afterwards, close and reopen the app (or pull to refresh) so it loads the new numbers.

begin;

create or replace function pg_temp.label() returns jsonb language sql immutable as $$
  select '{"kcal":356,"fluid":237,"protein":14.81,"fat":11.66,"satfat":1.4,"carbs":47.9,"sugar":11.4,"sodium":284,"potassium":474,"calcium":277,"phosphorus":218,"magnesium":71,"iron":5,"zinc":3.8,"copper":0.43,"manganese":1.2,"vita":277,"vitd":4,"vitk":28,"vitc":28,"b6":0.64,"folate":78,"b12":1.54}'::jsonb
$$;
create or replace function pg_temp.is_ensure(nm text) returns boolean language sql immutable as $$
  select lower(regexp_replace(btrim(coalesce(nm, '')), '\s+', ' ', 'g')) in ('ensure plus (vanilla)', 'ensure plus vanilla', 'ensure plus')
$$;
-- the label's numbers × qty, rounded like the app (2 decimals)
create or replace function pg_temp.times(b jsonb, q numeric) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, round((v #>> '{}')::numeric * coalesce(q, 1), 2)), '{}'::jsonb) from jsonb_each(b) as t(k, v)
$$;

-- 1) Logged food ----------------------------------------------------------------------
update public.intake_entries e
   set base = pg_temp.label(), n = pg_temp.times(pg_temp.label(), e.qty)
 where pg_temp.is_ensure(e.name)
   and (e.base is distinct from pg_temp.label() or e.n is distinct from pg_temp.times(pg_temp.label(), e.qty));

-- 2) Saved meals --------------------------------------------------------------------------
update public.saved_meals m
   set items = (select jsonb_agg(case when pg_temp.is_ensure(x.it->>'name') then x.it || jsonb_build_object('base', pg_temp.label()) else x.it end order by x.ord)
                  from jsonb_array_elements(m.items) with ordinality as x(it, ord))
 where jsonb_typeof(m.items) = 'array'
   and exists (select 1 from jsonb_array_elements(m.items) it where pg_temp.is_ensure(it->>'name') and (it->'base') is distinct from pg_temp.label());

-- 3) Dishes on visits (a dish's numbers are for the whole dish: one pack) -------------------
update public.visits v
   set dishes = (select jsonb_agg(case when pg_temp.is_ensure(x.d->>'name') then x.d || jsonb_build_object('base', pg_temp.label()) else x.d end order by x.ord)
                   from jsonb_array_elements(v.dishes) with ordinality as x(d, ord))
 where jsonb_typeof(v.dishes) = 'array'
   and exists (select 1 from jsonb_array_elements(v.dishes) d where pg_temp.is_ensure(d->>'name') and (d->'base') is distinct from pg_temp.label());

-- 4) Your own copy of the item (only if products.sql has run) --------------------------------
do $$ begin
  if to_regclass('public.products') is not null then
    update public.products p
       set n = pg_temp.label(), serving = '1 pack · 237 ml', updated_at = now()
         where (p.from_sample = 'sample-ensure-plus' or pg_temp.is_ensure(p.name))
       and p.n is distinct from pg_temp.label();
  end if;
end $$;

-- 5) A copy kept in settings (before products.sql) ----------------------------------------
update public.intake_settings s
   set settings = jsonb_set(s.settings, '{products}', (
         select jsonb_agg(case when pg_temp.is_ensure(x.it->>'name') or x.it->>'fromSample' = 'sample-ensure-plus'
                               then x.it || jsonb_build_object('n', pg_temp.label(), 'serving', '1 pack · 237 ml') else x.it end order by x.ord)
           from jsonb_array_elements(s.settings->'products') with ordinality as x(it, ord)))
 where jsonb_typeof(s.settings->'products') = 'array'
   and exists (select 1 from jsonb_array_elements(s.settings->'products') it
                where (pg_temp.is_ensure(it->>'name') or it->>'fromSample' = 'sample-ensure-plus') and (it->'n') is distinct from pg_temp.label());

commit;

-- What it found (the *_wrong columns should all be 0) -----------------------------------------
select
  (select count(*) from public.intake_entries e where pg_temp.is_ensure(e.name)) as ensure_logged,
  (select count(*) from public.intake_entries e where pg_temp.is_ensure(e.name) and (e.base is distinct from pg_temp.label() or e.n is distinct from pg_temp.times(pg_temp.label(), e.qty))) as logged_wrong,
  (select count(*) from public.saved_meals m where jsonb_typeof(m.items) = 'array' and exists (select 1 from jsonb_array_elements(m.items) it where pg_temp.is_ensure(it->>'name') and (it->'base') is distinct from pg_temp.label())) as saved_meals_wrong,
  (select count(*) from public.visits v where jsonb_typeof(v.dishes) = 'array' and exists (select 1 from jsonb_array_elements(v.dishes) d where pg_temp.is_ensure(d->>'name') and (d->'base') is distinct from pg_temp.label())) as visit_dishes_wrong,
  (select count(*) from public.intake_entries e where e.name ilike '%ensure%' and not pg_temp.is_ensure(e.name)) as other_ensure_left_alone;
