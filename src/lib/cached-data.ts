import "server-only";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { getActiveRegions } from "@/lib/regions";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

// Public data that every page needs but that rarely changes, cached across
// requests so the header and footer don't query (and re-process) it on every
// page view. Server CPU on Vercel is billed per request, so this matters.
//
// Kept for 5 minutes; admin edits clear it at once via revalidateTag
// (CACHE_TAGS.categories in admin/categories/actions.ts).

export const CACHE_TAGS = { categories: "categories", siteSettings: "site-settings", regions: "regions" } as const;

export type CachedCategory = {
  id: string;
  slug: string;
  name_lv: string;
  name_en: string;
  parent_id: string | null;
};

export const getCategoriesCached = unstable_cache(
  async (): Promise<CachedCategory[]> => {
    const { data, error } = await createPublicClient()
      .from("categories")
      .select("id, slug, name_lv, name_en, parent_id")
      .order("sort_order")
      .order("name_lv");
    // Throwing (instead of returning []) keeps a failed read out of the cache.
    if (error) throw error;
    return (data ?? []) as CachedCategory[];
  },
  ["categories-all-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.categories] },
);

export const getLogoUrlCached = unstable_cache(
  async (): Promise<string | null> => {
    const { data, error } = await createPublicClient()
      .from("site_settings")
      .select("value")
      .eq("key", "logo_url")
      .maybeSingle();
    if (error) throw error;
    return data?.value ?? null;
  },
  ["site-logo-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.siteSettings] },
);

// Every active business's map position (the exit popup's map, shown to
// logged-out visitors on any page).
export const getMapPointsCached = unstable_cache(
  async (): Promise<{ lat: number; lng: number }[]> => {
    const supabase = createPublicClient();
    const rows = await fetchAllRows<{ lat: number | null; lng: number | null }>((from, to) =>
      supabase
        .from("profiles")
        .select("id, lat, lng")
        .eq("status", "active")
        .not("lat", "is", null)
        .order("id")
        .range(from, to),
    );
    return rows
      .filter((r) => r.lat != null && r.lng != null)
      .map((r) => ({ lat: Math.round(r.lat! * 1e4) / 1e4, lng: Math.round(r.lng! * 1e4) / 1e4 }));
  },
  ["map-points-v1"],
  { revalidate: 600 },
);

export const getActiveRegionsCached = unstable_cache(
  async () => getActiveRegions(createPublicClient()),
  ["active-regions-v1"],
  { revalidate: 300, tags: [CACHE_TAGS.regions] },
);
