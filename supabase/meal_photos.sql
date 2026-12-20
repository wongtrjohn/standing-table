-- Meal photos — Supabase schema changes
-- ===========================================================================
-- Run this in the Supabase SQL editor (after intake.sql), then item_photos.sql. Idempotent — safe to re-run.
-- Until it has run, the app hides the photo buttons on visits and meals.
--
-- Photos are made small on the phone before they're stored: a full version
-- (at most 1080 px, about 110 KB) and a square thumbnail (about 16 KB), as WebP
-- or JPEG, with location and camera details removed. Lists only load the
-- thumbnails. Step 3 makes the storage bucket refuse anything else, so even an
-- old app or a bug can't store a large photo.

-- 1) Photos on a visit (your review): [{ id, t: thumbnail url, f: full url, dish }]
alter table public.visits add column if not exists photos jsonb not null default '[]'::jsonb;

-- 2) Photos on a meal in Intake (one row per day and meal) — replaced by photos on each
--    item (item_photos.sql moves them); kept so that step can find them ------------
create table if not exists public.intake_photos (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  slot       text not null,
  photos     jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (owner, day, slot)
);
alter table public.intake_photos enable row level security;
drop policy if exists "intake_photos: owner" on public.intake_photos;
create policy "intake_photos: owner" on public.intake_photos
  for all using (owner = auth.uid()) with check (owner = auth.uid());

-- 3) The photos bucket: small JPEG or WebP files only (300 KB at most) ---------
-- Place photos are shrunk the same way, so they fit too.
update storage.buckets
   set file_size_limit = 307200,
       allowed_mime_types = array['image/jpeg', 'image/webp']
 where id = 'photos';

-- Your own folder only: photos/<your user id>/...
-- (reading the list and replacing a file are for the app's "Check photo sizes",
-- which shrinks older photos under the same name; anyone can still view a photo by its link)
drop policy if exists "photos: owner lists" on storage.objects;
create policy "photos: owner lists" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: owner replaces" on storage.objects;
create policy "photos: owner replaces" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: owner uploads" on storage.objects;
create policy "photos: owner uploads" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "photos: owner deletes" on storage.objects;
create policy "photos: owner deletes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
