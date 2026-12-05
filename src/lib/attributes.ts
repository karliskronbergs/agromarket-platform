import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttributeInfo } from "@/components/attribute-badges";
import { OTHER_BREED_VALUE } from "@/lib/livestock";

// profile_attribute_links are business-level trust badges ("this business is
// organic-certified", "this is a recognized pedigree farm") -- correct to
// show on the profile page itself, but showing them unfiltered on every one
// of that seller's listings is misleading: a certified-organic farm's plain
// (non-organic) hay would still show "Organic", and a pedigree farm's
// explicitly-crossbred animal would still show "Pedigree farm". Suppress
// those two specific badges when the listing's own facts contradict them;
// everything else (seed grower, equipment warranty, official dealer) is a
// genuine business-wide attestation that isn't tied to one listing's data,
// so it passes through untouched. Matched by icon, same as
// CERTIFICATION_ICONS in attribute-badges.tsx -- each icon maps to exactly
// one attribute in the seed data (0020_profile_attributes.sql).
export function filterListingAttributes(
  attributes: AttributeInfo[],
  listing: { organicCertified: boolean; breed?: string | null },
): AttributeInfo[] {
  return attributes.filter((a) => {
    if (a.icon === "leaf") return listing.organicCertified;
    if (a.icon === "medal") return listing.breed !== OTHER_BREED_VALUE;
    return true;
  });
}

export async function getAttributesByProfileIds(
  supabase: SupabaseClient,
  profileIds: string[],
): Promise<Map<string, AttributeInfo[]>> {
  const map = new Map<string, AttributeInfo[]>();
  if (profileIds.length === 0) return map;

  const { data } = await supabase
    .from("profile_attribute_links")
    .select("profile_id, attributes(icon, name_lv, name_en)")
    .in("profile_id", profileIds);

  for (const row of data ?? []) {
    const attr = row.attributes as unknown as AttributeInfo | null;
    if (!attr) continue;
    const list = map.get(row.profile_id) ?? [];
    list.push(attr);
    map.set(row.profile_id, list);
  }
  return map;
}
