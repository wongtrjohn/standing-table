-- A picture on each product
-- ===========================================================================
-- Run in the Supabase SQL editor after item_photos.sql. Safe to run again.
-- If you have run products.sql, products have no picture button until this has run;
-- if you haven't, products are kept in your settings and already have pictures.
--
-- A product's picture is one photo { id, t: thumbnail url, f: full url }, already made
-- small on the phone. Logging the product, or a saved meal, shows that same file:
-- nothing is uploaded again. A photo's files are only removed once nothing of yours
-- (an item, a visit, a saved meal or a product) still shows it.

-- Only if you have the products table (products.sql). Without it your products live in your
-- settings, where a picture needs no change here, so this part is skipped.
do $$
begin
  if to_regclass('public.products') is not null then
    alter table public.products add column if not exists photo jsonb;
    alter table public.products drop constraint if exists products_photo_small;
    alter table public.products add constraint products_photo_small
      check (photo is null or (jsonb_typeof(photo) = 'object' and octet_length(photo::text) <= 1000));
  end if;
end $$;

-- Finding which photos are still shown, quickly
create index if not exists intake_entries_photos on public.intake_entries using gin (photos jsonb_path_ops);
create index if not exists saved_meals_items on public.saved_meals using gin (items jsonb_path_ops);
create index if not exists visits_photos on public.visits using gin (photos jsonb_path_ops);
