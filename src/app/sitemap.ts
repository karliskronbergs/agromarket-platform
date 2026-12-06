import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { routing } from "@/i18n/routing";
import { getActiveRegions } from "@/lib/regions";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";

const MAP_MODES = ["sell", "buy", "profiles"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient();

  const [{ data: profiles }, { data: listings }, { data: rootCategories }, regions] = await Promise.all([
    supabase.from("profiles").select("slug, created_at").eq("status", "active").limit(500),
    supabase
      .from("listings")
      .select("id, created_at")
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString())
      .limit(500),
    supabase.from("categories").select("id, slug").is("parent_id", null),
    getActiveRegions(supabase),
  ]);

  const entries: MetadataRoute.Sitemap = [];

  for (const locale of routing.locales) {
    entries.push({ url: `${SITE_URL}/${locale}`, changeFrequency: "weekly" });
    entries.push({ url: `${SITE_URL}/${locale}/map`, changeFrequency: "daily" });
    entries.push({ url: `${SITE_URL}/${locale}/sludinajumi`, changeFrequency: "daily" });
    // design_handoff_v2/FLUID.md "3b": each root category's clean URL,
    // for every mode. The catalog's ?category= views canonicalize to these,
    // so they are not listed separately.
    for (const c of rootCategories ?? []) {
      for (const mode of MAP_MODES) {
        entries.push({ url: `${SITE_URL}/${locale}/map/${mode}/${c.slug}`, changeFrequency: "daily" });
      }
    }
    // One landing page per region (/uznemumi/dobeles-novads).
    for (const r of regions) {
      entries.push({ url: `${SITE_URL}/${locale}/uznemumi/${r.slug}`, changeFrequency: "weekly" });
    }
    for (const p of profiles ?? []) {
      // created_at, not a real updated_at (profiles doesn't have one) -- still
      // a better signal for crawl freshness than omitting lastModified.
      entries.push({
        url: `${SITE_URL}/${locale}/profiles/${p.slug}`,
        lastModified: new Date(p.created_at),
        changeFrequency: "weekly",
      });
    }
    for (const l of listings ?? []) {
      entries.push({
        url: `${SITE_URL}/${locale}/listings/${l.id}`,
        lastModified: new Date(l.created_at),
        changeFrequency: "weekly",
      });
    }
  }

  return entries;
}
