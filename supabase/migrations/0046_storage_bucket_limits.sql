-- None of the storage buckets set a size/type limit at creation (0004,
-- 0005, 0018, 0032) -- RLS only checks that an upload path matches the
-- uploader's own folder, not what's in the file, so any authenticated user
-- could currently push an arbitrarily large or non-image file into
-- avatars/covers/listing-images. Capping both closes that off; the app
-- only ever uploads images here (every uploader is accept="image/*"), so
-- this doesn't restrict anything the app itself does.
--
-- Includes heic/heif: lib/compress-image.ts re-encodes to the browser's
-- native canvas output, but canvas can't decode HEIC on every platform --
-- when that re-encode throws, it falls back to uploading the original file
-- (silently, by design -- see its comment), which on an iPhone photo is
-- often still image/heic. Excluding it would turn that fallback into a
-- hard upload failure for exactly the users it exists to protect.

update storage.buckets
set
  file_size_limit = 8388608, -- 8 MiB
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
where id in ('avatars', 'covers', 'listing-images', 'izsole-images');

-- site-assets is admin-only (site_assets_admin_write/update/delete all
-- require is_admin) and holds the site logo, which is sometimes an SVG --
-- same size cap, slightly wider type list for that reason.
update storage.buckets
set
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
where id = 'site-assets';
