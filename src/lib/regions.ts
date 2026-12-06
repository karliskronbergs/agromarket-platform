import type { SupabaseClient } from "@supabase/supabase-js";

// "Dobeles novads" -> "dobeles-novads", "Rīga" -> "riga". Region pages are
// addressed by this slug; the stable identifier stays region_code (see
// 0044_profile_region.sql), so the slug is only ever derived, never stored.
export function regionSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export type Region = { code: string; name: string; slug: string; count: number };

// Regions that have at least one active business, most businesses first.
export async function getActiveRegions(supabase: SupabaseClient): Promise<Region[]> {
  const { data } = await supabase
    .from("profiles")
    .select("region_code, region_name")
    .eq("status", "active")
    .not("region_code", "is", null);

  const byCode = new Map<string, Region>();
  for (const row of data ?? []) {
    if (!row.region_code) continue;
    const name = row.region_name ?? row.region_code;
    const entry = byCode.get(row.region_code) ?? { code: row.region_code, name, slug: regionSlug(name), count: 0 };
    entry.count += 1;
    byCode.set(row.region_code, entry);
  }
  return [...byCode.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "lv"));
}
