import type { SupabaseClient } from "@supabase/supabase-js";
import { getSelfAndDescendantIds } from "@/lib/categories";

// Free-text search for the map and the catalog (the hero search box, the
// map's search field). A query matches:
// - listings: title, description, manufacturer, model; listings in a
//   category whose name matches (and everything under it); listings of
//   businesses whose address/region matches (a place: "Dobele").
// - businesses: name, description, address, region; businesses in a
//   matching category (and everything under it).
// Descriptions are left out when the query names a category (see below).
// The result is PostgREST `or` filters to put on the listings / profiles
// query: `.or(search.listingOr)` / `.or(search.profileOr)`.

export type SearchFilter = { listingOr: string; profileOr: string };

type CategoryRow = { id: string; parent_id: string | null; name_lv: string; name_en: string };

// Id lists go into the request URL; keep them well under its length limit.
const MAX_IDS = 200;

// Lower case, Latvian diacritics folded (ā -> a, ļ -> l, ...), so "gala"
// finds "Gaļas liellopi" too.
export function foldText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Characters that would break out of a PostgREST filter value (or act as a
// wildcard) are dropped; runs of spaces collapse.
function cleanQuery(q: string): string {
  return q
    .replace(/[,()"'\\%*_:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Categories whose name contains the query (or that the query names, as in
// "pārdod gaļas liellopus"), plus all their descendants.
export function matchingCategoryIds(q: string, categories: CategoryRow[]): string[] {
  const needle = foldText(q);
  if (needle.length < 3) return [];
  const ids = new Set<string>();
  for (const c of categories) {
    const names = [foldText(c.name_lv), foldText(c.name_en)];
    const hit = names.some((n) => n.includes(needle) || (n.length >= 4 && needle.includes(n)));
    if (hit) for (const id of getSelfAndDescendantIds(categories, c.id)) ids.add(id);
  }
  return [...ids];
}

export async function buildSearchFilter(
  supabase: SupabaseClient,
  rawQuery: string | undefined,
  categories: CategoryRow[],
): Promise<SearchFilter | null> {
  if (!rawQuery) return null;
  const q = cleanQuery(rawQuery);
  if (!q) return null;
  const like = `"%${q}%"`;
  const categoryIds = matchingCategoryIds(q, categories).slice(0, MAX_IDS);

  // Businesses in a matching category, and businesses in a matching place.
  const [byCategory, byPlace] = await Promise.all([
    categoryIds.length > 0
      ? supabase
          .from("profile_categories")
          .select("profile_id, profiles!inner(status)")
          .in("category_id", categoryIds)
          .eq("profiles.status", "active")
          .limit(1000)
      : Promise.resolve({ data: [] as { profile_id: string }[] }),
    supabase
      .from("profiles")
      .select("id")
      .eq("status", "active")
      .or(`address.ilike.${like},region_name.ilike.${like}`)
      .limit(MAX_IDS),
  ]);
  const profileIdsByCategory = [...new Set((byCategory.data ?? []).map((r) => r.profile_id))].slice(0, MAX_IDS);
  const profileIdsByPlace = (byPlace.data ?? []).map((r) => r.id);

  // A query that names a category ("liellopi") means that category: its
  // descriptions are not searched, or every grass-seed mix "for dairy
  // cattle" would turn up too. Other words ("āboliņš", "ganībām") still
  // search descriptions.
  const searchDescriptions = categoryIds.length === 0;

  const listingOr = [
    `title.ilike.${like}`,
    ...(searchDescriptions ? [`description.ilike.${like}`] : []),
    `manufacturer.ilike.${like}`,
    `model.ilike.${like}`,
    ...(categoryIds.length > 0 ? [`category_id.in.(${categoryIds.join(",")})`] : []),
    ...(profileIdsByPlace.length > 0 ? [`profile_id.in.(${profileIdsByPlace.join(",")})`] : []),
  ].join(",");

  const profileOr = [
    `business_name.ilike.${like}`,
    ...(searchDescriptions ? [`description.ilike.${like}`] : []),
    `address.ilike.${like}`,
    `region_name.ilike.${like}`,
    ...(profileIdsByCategory.length > 0 ? [`id.in.(${profileIdsByCategory.join(",")})`] : []),
  ].join(",");

  return { listingOr, profileOr };
}
