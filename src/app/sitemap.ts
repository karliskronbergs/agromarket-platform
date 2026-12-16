import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { routing } from "@/i18n/routing";
import { getActiveRegions } from "@/lib/regions";
import { categoryMapPath } from "@/lib/categories";
import { categoriesWithContent } from "@/lib/category-content";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";

const MAP_MODES = ["sell", "buy", "profiles"] as const;

// Only pages with real content: every active business and live listing (read
// page by page -- Supabase silently caps a request at 1000 rows), and a
// category page (/map/<mode>/<root>[/<sub>]) only for the modes it has
// something in. Empty category pages are also noindex (map/shared.tsx).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const [profiles, listings, { data: categories }, regions, profileUpdated, listingUpdated] = await Promise.all([
    fetchAllRows<{ id: string; slug: string; created_at: string }>((from, to) =>
      supabase.from("profiles").select("id, slug, created_at").eq("status", "active").order("id").range(from, to),
    ),
    fetchAllRows<{ id: string; created_at: string }>((from, to) =>
      supabase
        .from("listings")
        .select("id, created_at, profiles!inner(status)")
        .eq("status", "active")
        .eq("profiles.status", "active")
        .gt("expires_at", nowIso)
        .order("id")
        .range(from, to),
    ),
    supabase.from("categories").select("id, slug, parent_id"),
    getActiveRegions(supabase),
    // updated_at (migration 0053) in its own queries: if the column isn't
    // there yet they come back empty and created_at is used instead, rather
    // than failing the whole sitemap.
    fetchAllRows<{ id: string; updated_at: string }>((from, to) =>
      supabase.from("profiles").select("id, updated_at").eq("status", "active").order("id").range(from, to),
    ),
    fetchAllRows<{ id: string; updated_at: string }>((from, to) =>
      supabase
        .from("listings")
        .select("id, updated_at")
        .eq("status", "active")
        .gt("expires_at", nowIso)
        .order("id")
        .range(from, to),
    ),
  ]);

  const profileChanged = new Map(profileUpdated.map((r) => [r.id, r.updated_at]));
  const listingChanged = new Map(listingUpdated.map((r) => [r.id, r.updated_at]));

  const categoryPaths: string[] = [];
  for (const mode of MAP_MODES) {
    const withContent = await categoriesWithContent(supabase, categories ?? [], mode);
    for (const id of withContent) {
      const path = categoryMapPath(categories ?? [], id, mode);
      if (path) categoryPaths.push(path);
    }
  }

  const entries: MetadataRoute.Sitemap = [];

  for (const locale of routing.locales) {
    entries.push({ url: `${SITE_URL}/${locale}`, changeFrequency: "weekly" });
    entries.push({ url: `${SITE_URL}/${locale}/map`, changeFrequency: "daily" });
    entries.push({ url: `${SITE_URL}/${locale}/sludinajumi`, changeFrequency: "daily" });
    for (const path of categoryPaths) {
      entries.push({ url: `${SITE_URL}/${locale}${path}`, changeFrequency: "daily" });
    }
    // One landing page per region with businesses (/uznemumi/dobeles-novads).
    for (const r of regions) {
      entries.push({ url: `${SITE_URL}/${locale}/uznemumi/${r.slug}`, changeFrequency: "weekly" });
    }
    for (const p of profiles) {
      entries.push({
        url: `${SITE_URL}/${locale}/profiles/${p.slug}`,
        lastModified: new Date(profileChanged.get(p.id) ?? p.created_at),
        changeFrequency: "weekly",
      });
    }
    for (const l of listings) {
      entries.push({
        url: `${SITE_URL}/${locale}/listings/${l.id}`,
        lastModified: new Date(listingChanged.get(l.id) ?? l.created_at),
        changeFrequency: "weekly",
      });
    }
  }

  return entries;
}
