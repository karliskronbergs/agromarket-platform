import type { CategoryIdentity } from "@/lib/categories";

export type ListingSection = { categoryId: string; listingIds: string[] };

// Groups a profile's listings into shelves for the Pro profile page: each
// listing starts in its own category; a group with fewer than `min`
// listings merges into its parent category, repeatedly, until every group
// is big enough or has reached a root category. So one lonely "Rutki" and
// one "Sinepes" end up together under "Krustzieži" instead of as two
// one-card shelves. Sections come back biggest first (ties keep the
// categories' order); listings without a known category are left out.
export function groupListingsIntoSections(
  listings: { id: string; category_id: string | null }[],
  categories: CategoryIdentity[],
  min = 3,
): ListingSection[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const order = new Map(categories.map((c, i) => [c.id, i]));
  const groups = new Map<string, string[]>();
  for (const l of listings) {
    if (!l.category_id || !byId.has(l.category_id)) continue;
    groups.set(l.category_id, [...(groups.get(l.category_id) ?? []), l.id]);
  }

  // Merge the smallest, deepest groups first so a merged parent can itself
  // still roll up further if it stays too small.
  const depth = (id: string) => {
    let d = 0;
    for (let c = byId.get(id); c?.parent_id; c = byId.get(c.parent_id)) d++;
    return d;
  };
  for (;;) {
    const small = [...groups.entries()]
      .filter(([id, ids]) => ids.length < min && byId.get(id)?.parent_id && byId.has(byId.get(id)!.parent_id!))
      .sort((a, b) => depth(b[0]) - depth(a[0]));
    if (small.length === 0) break;
    const [id, ids] = small[0];
    const parent = byId.get(id)!.parent_id!;
    groups.delete(id);
    groups.set(parent, [...(groups.get(parent) ?? []), ...ids]);
  }

  // Sibling shelves stay next to each other (e.g. the three "Zālāju
  // maisījumi …" shelves): families (same parent category) are ordered by
  // their total, then by their biggest shelf; shelves within a family by
  // size, then category order.
  const sections = [...groups.entries()].map(([categoryId, listingIds]) => ({ categoryId, listingIds }));
  const familyOf = (id: string) => byId.get(id)?.parent_id ?? id;
  const familyTotal = new Map<string, number>();
  const familyMax = new Map<string, number>();
  for (const s of sections) {
    const f = familyOf(s.categoryId);
    familyTotal.set(f, (familyTotal.get(f) ?? 0) + s.listingIds.length);
    familyMax.set(f, Math.max(familyMax.get(f) ?? 0, s.listingIds.length));
  }
  return sections.sort((a, b) => {
    const fa = familyOf(a.categoryId);
    const fb = familyOf(b.categoryId);
    return (
      familyTotal.get(fb)! - familyTotal.get(fa)! ||
      familyMax.get(fb)! - familyMax.get(fa)! ||
      (fa === fb ? 0 : (order.get(fa) ?? 0) - (order.get(fb) ?? 0)) ||
      b.listingIds.length - a.listingIds.length ||
      (order.get(a.categoryId) ?? 0) - (order.get(b.categoryId) ?? 0)
    );
  });
}
