-- Rename "Clear Whey Isolate (Peach Tea)" → "MyProtein Clear Whey (Peach Tea)"
-- ===========================================================================
-- One-off. Run in the Supabase SQL editor. Safe to run again (the second run changes nothing).
-- Renames every place the old name is stored, so nothing loses its link:
--   • logged food (Intake, past and present), so totals, ml, one-tap suggestions,
--     share links and meal photos all keep working (photos are kept by day and meal, not by name)
--   • saved meals that contain it, so they still match your history
--   • your own copies of the built-in product
--   • one-tap suggestions you chose to hide (they're remembered by food name)
-- The older short name "Clear Whey Isolate" is renamed too.
-- Afterwards, close and reopen the app (or pull to refresh) so it loads the new names.

begin;

-- 1) Logged food --------------------------------------------------------------------
update public.intake_entries
   set name = 'MyProtein Clear Whey (Peach Tea)'
 where lower(btrim(name)) in ('clear whey isolate (peach tea)', 'clear whey isolate');

-- 2) Saved meals: each item, and a meal named after it ------------------------------
update public.saved_meals m
   set items = case jsonb_typeof(m.items) when 'array' then coalesce((
         select jsonb_agg(case when lower(btrim(x.it->>'name')) in ('clear whey isolate (peach tea)', 'clear whey isolate')
                               then jsonb_set(x.it, '{name}', to_jsonb('MyProtein Clear Whey (Peach Tea)'::text))
                               else x.it end order by x.ord)
           from jsonb_array_elements(m.items) with ordinality as x(it, ord)), '[]'::jsonb)
         else m.items end,
       name = case when lower(btrim(m.name)) in ('clear whey isolate (peach tea)', 'clear whey isolate')
                   then 'MyProtein Clear Whey (Peach Tea)' else m.name end
 where m.items::text ilike '%clear whey isolate%' or m.name ilike '%clear whey isolate%';

-- 3) Your own copies of the product (only if products.sql has run) ---------------------
do $$ begin
  if to_regclass('public.products') is not null then
    update public.products
       set name = 'MyProtein Clear Whey (Peach Tea)', brand = 'MyProtein', updated_at = now()
     where lower(btrim(name)) in ('clear whey isolate (peach tea)', 'clear whey isolate');
  end if;
end $$;

-- 4) Settings ---------------------------------------------------------------------------
-- a) hidden one-tap suggestions: each is "h:" + its foods as "name×qty", sorted, joined by "+"
update public.intake_settings s
   set settings = jsonb_set(s.settings, '{prefs,hideUsual}', coalesce((
         select jsonb_agg(case when k.v like 'h:%' then 'h:' || (
                    select string_agg(p.part, '+' order by p.part collate "C")
                      from (select regexp_replace(part0, '^clear whey isolate( \(peach tea\))?×', 'myprotein clear whey (peach tea)×') as part
                              from unnest(string_to_array(substr(k.v, 3), '+')) as part0) p)
                  else k.v end order by k.ord)
           from jsonb_array_elements_text(s.settings->'prefs'->'hideUsual') with ordinality as k(v, ord)), '[]'::jsonb))
 where jsonb_typeof(s.settings->'prefs'->'hideUsual') = 'array'
   and (s.settings->'prefs'->'hideUsual')::text ilike '%clear whey isolate%';

-- b) products kept in settings (before products.sql)
update public.intake_settings s
   set settings = jsonb_set(s.settings, '{products}', coalesce((
         select jsonb_agg(case when lower(btrim(x.it->>'name')) in ('clear whey isolate (peach tea)', 'clear whey isolate')
                               then x.it || jsonb_build_object('name', 'MyProtein Clear Whey (Peach Tea)', 'brand', 'MyProtein')
                               else x.it end order by x.ord)
           from jsonb_array_elements(s.settings->'products') with ordinality as x(it, ord)), '[]'::jsonb))
 where jsonb_typeof(s.settings->'products') = 'array'
   and (s.settings->'products')::text ilike '%clear whey isolate%';

commit;

-- What's left with the old name (all should be 0)
select (select count(*) from public.intake_entries where name ilike '%clear whey isolate%') as entries_left,
       (select count(*) from public.saved_meals where items::text ilike '%clear whey isolate%' or name ilike '%clear whey isolate%') as saved_meals_left,
       (select count(*) from public.intake_entries where name = 'MyProtein Clear Whey (Peach Tea)') as entries_now_renamed;
