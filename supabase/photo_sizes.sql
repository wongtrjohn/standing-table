-- Photo sizes — a read-only check of everything in the photos bucket
-- ===========================================================================
-- Run in the Supabase SQL editor whenever you like. It changes nothing.
-- Targets: place photos and full meal photos ≤ 110 KB, meal thumbnails ≤ 16 KB,
-- WebP or JPEG only. "Check photo sizes" in the app (Account → Photo storage)
-- shrinks any that are over.

-- 1) The whole bucket at a glance
select count(*)                                                       as photo_files,
       pg_size_pretty(sum((metadata->>'size')::bigint))               as total,
       pg_size_pretty(avg((metadata->>'size')::bigint)::bigint)       as average,
       pg_size_pretty(max((metadata->>'size')::bigint))               as largest,
       count(*) filter (where (metadata->>'size')::bigint >
         case when name ~ '/meals/[^/]*-t\.[a-z]+$' then 16 * 1024 else 110 * 1024 end) as over_budget,
       count(*) filter (where metadata->>'mimetype' not in ('image/webp', 'image/jpeg')) as not_webp_or_jpeg,
       round(100.0 * sum((metadata->>'size')::bigint) / (1024 * 1024 * 1024), 2) as percent_of_free_1gb
  from storage.objects
 where bucket_id = 'photos';

-- 2) The 50 largest files (anything over budget is listed first)
select name,
       pg_size_pretty((metadata->>'size')::bigint) as size,
       metadata->>'mimetype'                        as type,
       (metadata->>'size')::bigint > case when name ~ '/meals/[^/]*-t\.[a-z]+$' then 16 * 1024 else 110 * 1024 end as over_budget,
       created_at
  from storage.objects
 where bucket_id = 'photos'
 order by (metadata->>'size')::bigint desc
 limit 50;
