import type { SupabaseClient } from "@supabase/supabase-js";
import { getSelfAndDescendantIds } from "@/lib/categories";
import { fetchAllRows } from "@/lib/supabase/fetch-all";

// Which category pages (/map/<mode>/<root>[/<sub>]) have something on them.
// Empty ones are left out of the sitemap and marked noindex, follow; they
// become indexable on their own once something is listed. "Something" means
// what the map page itself would show: active, unexpired listings of that
// type (sell/buy) or active businesses (profiles), from active sellers, with
// a location.

type Mode = "sell" | "buy" | "profiles";
type CategoryNode = { id: string; parent_id: string | null };

// Category ids that tag at least one visible item of `mode` (exact tags only,
// no ancestors), read page by page past Supabase's 1000-row cap.
async function taggedCategoryIds(supabase: SupabaseClient, mode: Mode): Promise<string[]> {
  if (mode === "profiles") {
    const rows = await fetchAllRows<{ category_id: string }>((from, to) =>
      supabase
        .from("profile_categories")
        .select("category_id, profile_id, profiles!inner(status, lat)")
        .eq("profiles.status", "active")
        .not("profiles.lat", "is", null)
        .order("profile_id")
        .order("category_id")
        .range(from, to),
    );
    return rows.map((r) => r.category_id);
  }
  const nowIso = new Date().toISOString();
  const rows = await fetchAllRows<{ category_id: string | null }>((from, to) =>
    supabase
      .from("listings")
      .select("id, category_id, profiles!inner(status)")
      .eq("status", "active")
      .eq("listing_type", mode)
      .eq("profiles.status", "active")
      .not("lat", "is", null)
      .gt("expires_at", nowIso)
      .order("id")
      .range(from, to),
  );
  return rows.map((r) => r.category_id).filter((id): id is string => !!id);
}

// Every category with content for `mode`, ancestors included (a root has
// content when any of its descendants does).
export async function categoriesWithContent(
  supabase: SupabaseClient,
  categories: CategoryNode[],
  mode: Mode,
): Promise<Set<string>> {
  const parentOf = new Map(categories.map((c) => [c.id, c.parent_id]));
  const withContent = new Set<string>();
  for (const id of await taggedCategoryIds(supabase, mode)) {
    let current: string | null | undefined = id;
    const seen = new Set<string>();
    while (current && !seen.has(current)) {
      seen.add(current);
      withContent.add(current);
      current = parentOf.get(current);
    }
  }
  return withContent;
}

// Whether one category page has anything on it: a single cheap count.
export async function categoryHasContent(
  supabase: SupabaseClient,
  categories: CategoryNode[],
  categoryId: string,
  mode: Mode,
): Promise<boolean> {
  const ids = getSelfAndDescendantIds(categories, categoryId);
  if (mode === "profiles") {
    const { count, error } = await supabase
      .from("profile_categories")
      .select("profile_id, profiles!inner(status, lat)", { count: "exact", head: true })
      .in("category_id", ids)
      .eq("profiles.status", "active")
      .not("profiles.lat", "is", null);
    // On a failed count, err towards indexable rather than hiding a real page.
    return error ? true : (count ?? 0) > 0;
  }
  const { count, error } = await supabase
    .from("listings")
    .select("id, profiles!inner(status)", { count: "exact", head: true })
    .in("category_id", ids)
    .eq("status", "active")
    .eq("listing_type", mode)
    .eq("profiles.status", "active")
    .not("lat", "is", null)
    .gt("expires_at", new Date().toISOString());
  return error ? true : (count ?? 0) > 0;
}
