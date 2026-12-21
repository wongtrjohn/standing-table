-- Ensure Plus (vanilla) and Resource 2.0 (vanilla): the pack labels' numbers everywhere
-- =====================================================================================
-- One-off. Run in the Supabase SQL editor. Safe to run again (a second run changes nothing).
--
-- Why: a logged food keeps the numbers it had when you logged it. Before 18 Dec 2026 both
-- drinks came from the makers' website panels (Ensure Plus had no vitamin A, sodium,
-- potassium, vitamin K, iron or phosphorus). They were then changed to the pack labels, but
-- food logged before that, saved meals, visit dishes and your own copies kept the old
-- numbers. On 21 Dec 2026 both were checked line by line against photos of the packs and
-- three Ensure values corrected (vitamin A, vitamin D, copper — see below).
--
-- ENSURE PLUS (vanilla), per 237 ml pack — as printed unless noted
--   Energy 356 kcal · Protein 14.81 g · Fat 11.66 g · Saturated 1.40 g · Carbohydrate 47.9 g
--   Sugars 11.4 g · Sodium 284 mg · Potassium 474 mg · Calcium 277 mg · Phosphorus 218 mg
--   Magnesium 71 mg · Iron 5.0 mg · Zinc 3.8 mg · Manganese 1.2 mg · Vitamin K1 28 mcg
--   Vitamin C 28 mg · Folic acid 78 mcg · Vitamin B6 0.64 mg · Vitamin B12 1.54 mcg
--   Converted:
--   • Vitamin A 276.8 µg RE. The pack gives two lines in IU:
--       692 IU vitamin A palmitate (retinol): 1 IU = 0.3 µg retinol → 692 × 0.3 = 207.6 µg
--       692 IU beta-carotene: 1 IU = 0.6 µg beta-carotene → 415.2 µg; 6 µg beta-carotene
--         = 1 µg retinol equivalent → 415.2 ÷ 6 = 69.2 µg RE
--       207.6 + 69.2 = 276.8 µg RE (was stored as 277)
--   • Vitamin D3 3.975 µg: 159 IU, and 1 µg = 40 IU → 159 ÷ 40 = 3.975 (was stored as 4)
--   • Copper 0.427 mg: 427 mcg ÷ 1000 (was stored as 0.43)
--   • Fluid 237 ml: the volume you drink (the pack gives no water content)
--   Not on the pack, left blank: fibre.
--
-- RESOURCE 2.0 (vanilla), per 200 ml bottle — as printed unless noted
--   Energy 400 kcal · Fat 17.4 g · Saturates 2.2 g · Carbohydrate 42.8 g · Sugars 11.2 g
--   Fibre 0.0 g · Protein 18 g · Sodium 220 mg · Potassium 380 mg · Calcium 350 mg
--   Phosphorus 240 mg · Magnesium 40 mg · Iron 2.6 mg · Zinc 2.8 mg · Copper 0.30 mg
--   Vitamin A 288 µg RE (already in µg on the label) · Vitamin D 3.4 µg · Vitamin K 26 µg
--   Vitamin C 30 mg · Vitamin B6 0.60 mg · Folic acid 70 µg · Vitamin B12 0.54 µg
--   Converted:
--   • Manganese 0.56 mg: 560 µg ÷ 1000
--   • Fluid 200 ml: the volume you drink (the label's water content is 140 ml, 70 g/100 ml)
--
-- What it changes, for both drinks:
--   1) every logged one, past and present: its per-serving numbers, and its totals
--      (per-serving × how many you logged)
--   2) inside saved meals   3) as a dish on a visit   4) your own copy of the item (picture
--   and name kept)   5) a copy kept in your settings (from before products.sql)
-- Names matched (any capitals and spaces): "Ensure Plus (vanilla)", "Ensure Plus vanilla",
-- "Ensure Plus", "Resource 2.0 (vanilla)", "Resource 2.0 vanilla", "Resource 2.0".
-- Other Ensure or Resource drinks (Gold, Fruit, chocolate…) are left alone and counted.
-- Afterwards, close and reopen the app (or pull to refresh) so it loads the new numbers.

begin;

-- the label for a name (null if it's neither drink)
create or replace function pg_temp.label_for(nm text) returns jsonb language sql immutable as $$
  select case
    when lower(regexp_replace(btrim(coalesce(nm, '')), '\s+', ' ', 'g')) in ('ensure plus (vanilla)', 'ensure plus vanilla', 'ensure plus')
      then '{"kcal":356,"fluid":237,"protein":14.81,"fat":11.66,"satfat":1.4,"carbs":47.9,"sugar":11.4,"sodium":284,"potassium":474,"calcium":277,"phosphorus":218,"magnesium":71,"iron":5,"zinc":3.8,"copper":0.427,"manganese":1.2,"vita":276.8,"vitd":3.975,"vitk":28,"vitc":28,"b6":0.64,"folate":78,"b12":1.54}'::jsonb
    when lower(regexp_replace(btrim(coalesce(nm, '')), '\s+', ' ', 'g')) in ('resource 2.0 (vanilla)', 'resource 2.0 vanilla', 'resource 2.0')
      then '{"kcal":400,"fluid":200,"protein":18,"fat":17.4,"satfat":2.2,"carbs":42.8,"sugar":11.2,"fiber":0,"sodium":220,"potassium":380,"calcium":350,"phosphorus":240,"magnesium":40,"iron":2.6,"zinc":2.8,"copper":0.3,"manganese":0.56,"vita":288,"vitd":3.4,"vitk":26,"vitc":30,"b6":0.6,"folate":70,"b12":0.54}'::jsonb
  end
$$;
-- an item copied from a built-in: its label by where it came from, else by its name
create or replace function pg_temp.label_item(nm text, from_sample text) returns jsonb language sql immutable as $$
  select coalesce(case from_sample when 'sample-ensure-plus' then pg_temp.label_for('ensure plus')
                                   when 'sample-resource-2' then pg_temp.label_for('resource 2.0') end, pg_temp.label_for(nm))
$$;
-- a label × qty, rounded like the app (3 decimals keeps 3.975 and 0.427 whole)
create or replace function pg_temp.times(b jsonb, q numeric) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, round((v #>> '{}')::numeric * coalesce(q, 1), 3)), '{}'::jsonb) from jsonb_each(b) as t(k, v)
$$;

-- 1) Logged food ----------------------------------------------------------------------
update public.intake_entries e
   set base = pg_temp.label_for(e.name), n = pg_temp.times(pg_temp.label_for(e.name), e.qty)
 where pg_temp.label_for(e.name) is not null
   and (e.base is distinct from pg_temp.label_for(e.name) or e.n is distinct from pg_temp.times(pg_temp.label_for(e.name), e.qty));

-- 2) Saved meals --------------------------------------------------------------------------
update public.saved_meals m
   set items = (select jsonb_agg(case when pg_temp.label_for(x.it->>'name') is not null
                                      then x.it || jsonb_build_object('base', pg_temp.label_for(x.it->>'name')) else x.it end order by x.ord)
                  from jsonb_array_elements(m.items) with ordinality as x(it, ord))
 where jsonb_typeof(m.items) = 'array'
   and exists (select 1 from jsonb_array_elements(m.items) it
                where pg_temp.label_for(it->>'name') is not null and (it->'base') is distinct from pg_temp.label_for(it->>'name'));

-- 3) Dishes on visits (a dish's numbers are for one pack or bottle) -------------------------
update public.visits v
   set dishes = (select jsonb_agg(case when pg_temp.label_for(x.d->>'name') is not null
                                       then x.d || jsonb_build_object('base', pg_temp.label_for(x.d->>'name')) else x.d end order by x.ord)
                   from jsonb_array_elements(v.dishes) with ordinality as x(d, ord))
 where jsonb_typeof(v.dishes) = 'array'
   and exists (select 1 from jsonb_array_elements(v.dishes) d
                where pg_temp.label_for(d->>'name') is not null and (d->'base') is distinct from pg_temp.label_for(d->>'name'));

-- 4) Your own copies of the items (only if products.sql has run) ------------------------------
do $$ begin
  if to_regclass('public.products') is not null then
    update public.products p
       set n = pg_temp.label_item(p.name, p.from_sample),
           serving = case when pg_temp.label_item(p.name, p.from_sample)->>'fluid' = '200' then '1 bottle · 200 ml' else '1 pack · 237 ml' end,
           updated_at = now()
     where pg_temp.label_item(p.name, p.from_sample) is not null
       and p.n is distinct from pg_temp.label_item(p.name, p.from_sample);
  end if;
end $$;

-- 5) Copies kept in settings (before products.sql) ------------------------------------------
update public.intake_settings s
   set settings = jsonb_set(s.settings, '{products}', (
         select jsonb_agg(case when pg_temp.label_item(x.it->>'name', x.it->>'fromSample') is not null
                               then x.it || jsonb_build_object('n', pg_temp.label_item(x.it->>'name', x.it->>'fromSample'))
                               else x.it end order by x.ord)
           from jsonb_array_elements(s.settings->'products') with ordinality as x(it, ord)))
 where jsonb_typeof(s.settings->'products') = 'array'
   and exists (select 1 from jsonb_array_elements(s.settings->'products') it
                where pg_temp.label_item(it->>'name', it->>'fromSample') is not null
                  and (it->'n') is distinct from pg_temp.label_item(it->>'name', it->>'fromSample'));

commit;

-- What's there now (every *_wrong should be 0) ---------------------------------------------------
select
  (select count(*) from public.intake_entries e where pg_temp.label_for(e.name)->>'fluid' = '237') as ensure_logged,
  (select count(*) from public.intake_entries e where pg_temp.label_for(e.name)->>'fluid' = '200') as resource_logged,
  (select count(*) from public.intake_entries e where pg_temp.label_for(e.name) is not null
      and (e.base is distinct from pg_temp.label_for(e.name) or e.n is distinct from pg_temp.times(pg_temp.label_for(e.name), e.qty))) as logged_wrong,
  (select count(*) from public.saved_meals m where jsonb_typeof(m.items) = 'array' and exists (select 1 from jsonb_array_elements(m.items) it
      where pg_temp.label_for(it->>'name') is not null and (it->'base') is distinct from pg_temp.label_for(it->>'name'))) as saved_meals_wrong,
  (select count(*) from public.visits v where jsonb_typeof(v.dishes) = 'array' and exists (select 1 from jsonb_array_elements(v.dishes) d
      where pg_temp.label_for(d->>'name') is not null and (d->'base') is distinct from pg_temp.label_for(d->>'name'))) as visit_dishes_wrong,
  (select count(*) from public.intake_entries e where (e.name ilike '%ensure%' or e.name ilike '%resource%') and pg_temp.label_for(e.name) is null) as other_ensure_resource_left_alone;
