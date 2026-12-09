import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttributeInfo } from "@/components/attribute-badges";
import { OTHER_BREED_VALUE } from "@/lib/livestock";
import type { CategoryIdentity } from "@/lib/categories";
import { getSeedsCategoryIds } from "@/lib/seeds";
import { getEquipmentCategoryIds } from "@/lib/equipment";
import { getMachineryCategoryIds } from "@/lib/machinery";
import { fetchAllByIds } from "@/lib/supabase/fetch-all";

// profile_attribute_links are business-level trust badges ("organic-
// certified", "pedigree farm", ...). They belong on the profile page; on a
// listing a badge only shows when it says something about *that* listing:
//   - never on a "buy" (wanted) listing -- the seller's credentials don't
//     describe what someone is looking to buy
//   - organic (leaf): only if the listing itself is organic-certified
//   - pedigree farm (medal): only on animals with a real breed
//   - certified seed grower (grain): only in the seeds category tree
//   - equipment warranty / official dealer (wrench, star): only on
//     equipment and machinery
// Any other (future) badge stays profile-only until it gets a rule here.
// Matched by icon -- each icon maps to exactly one attribute in the seed
// data (0020_profile_attributes.sql), same as CERTIFICATION_ICONS in
// attribute-badges.tsx. Build the filter once per page (it precomputes the
// category sets), then call it per listing.
export type ListingFacts = {
  listingType: string;
  categoryId: string | null;
  organicCertified: boolean;
  breed?: string | null;
};

export function makeListingAttributeFilter(categories: CategoryIdentity[]) {
  const seeds = getSeedsCategoryIds(categories);
  const gear = new Set([...getEquipmentCategoryIds(categories), ...getMachineryCategoryIds(categories)]);
  return (attributes: AttributeInfo[], listing: ListingFacts): AttributeInfo[] => {
    if (listing.listingType !== "sell") return [];
    const inSet = (set: Set<string>) => !!listing.categoryId && set.has(listing.categoryId);
    return attributes.filter((attr) => {
      switch (attr.icon) {
        case "leaf":
          return listing.organicCertified;
        case "medal":
          return !!listing.breed && listing.breed !== OTHER_BREED_VALUE;
        case "grain":
          return inSet(seeds);
        case "wrench":
        case "star":
          return inSet(gear);
        default:
          return false;
      }
    });
  };
}

export async function getAttributesByProfileIds(
  supabase: SupabaseClient,
  profileIds: string[],
): Promise<Map<string, AttributeInfo[]>> {
  const map = new Map<string, AttributeInfo[]>();
  if (profileIds.length === 0) return map;

  const data = await fetchAllByIds(profileIds, (chunk, from, to) =>
    supabase
      .from("profile_attribute_links")
      .select("profile_id, attributes(icon, name_lv, name_en)")
      .in("profile_id", chunk)
      .order("profile_id")
      .order("attribute_id")
      .range(from, to),
  );

  for (const row of data) {
    const attr = row.attributes as unknown as AttributeInfo | null;
    if (!attr) continue;
    const list = map.get(row.profile_id) ?? [];
    list.push(attr);
    map.set(row.profile_id, list);
  }
  return map;
}
