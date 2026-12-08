import type { CategoryIdentity } from "@/lib/categories";
import { groupListingsIntoSections } from "@/lib/listing-sections";
import type { GroupCardData } from "@/components/listing-group-card";

export type CatalogRow = { id: string; profile_id: string; category_id: string | null };

export type CatalogUnit =
  | { kind: "listing"; id: string }
  | { kind: "group"; profileId: string; categoryId: string; listingIds: string[] };

// A seller's listings in one category become a single group card in the
// catalog once there are at least this many (smaller sets stay as cards).
export const GROUP_MIN = 3; // same as the smallest profile shelf

// "Visi sludinājumi" cards. With `group` on, each seller's listings are put
// on the same shelves as their Pro profile page (groupListingsIntoSections)
// and every shelf of GROUP_MIN or more listings becomes one group card, so a
// shop that imports 70 products shows ~7 cards instead of 70 and other
// sellers stay on the first page. `rows` come newest first; a card keeps the
// position of its newest listing, and a group's listings keep that order.
export function buildCatalogUnits(
  rows: CatalogRow[],
  categories: CategoryIdentity[],
  { group, groupMin = GROUP_MIN }: { group: boolean; groupMin?: number },
): CatalogUnit[] {
  if (!group) return rows.map((r) => ({ kind: "listing", id: r.id }));

  const position = new Map(rows.map((r, i) => [r.id, i]));
  const byProfile = new Map<string, CatalogRow[]>();
  for (const r of rows) byProfile.set(r.profile_id, [...(byProfile.get(r.profile_id) ?? []), r]);

  const placed: { unit: CatalogUnit; at: number }[] = [];
  for (const [profileId, list] of byProfile) {
    const grouped = new Set<string>();
    if (list.length >= groupMin) {
      for (const s of groupListingsIntoSections(list, categories)) {
        if (s.listingIds.length < groupMin) continue;
        const listingIds = [...s.listingIds].sort((a, b) => position.get(a)! - position.get(b)!);
        placed.push({ unit: { kind: "group", profileId, categoryId: s.categoryId, listingIds }, at: position.get(listingIds[0])! });
        for (const id of listingIds) grouped.add(id);
      }
    }
    for (const r of list) if (!grouped.has(r.id)) placed.push({ unit: { kind: "listing", id: r.id }, at: position.get(r.id)! });
  }
  return placed.sort((a, b) => a.at - b.at).map((p) => p.unit);
}

// 1-based page of `items`; a page past the end comes back empty with
// `outOfRange` set (the page 404s rather than showing an empty list).
export function paginate<T>(items: T[], page: number, perPage: number) {
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const current = Number.isInteger(page) && page >= 1 ? page : 1;
  return {
    items: items.slice((current - 1) * perPage, current * perPage),
    page: current,
    pageCount,
    outOfRange: current > pageCount,
  };
}

// Page numbers to show in the pager: first, last, and a window around the
// current page, with null where a gap ("…") goes.
export function pageNumbers(page: number, pageCount: number, around = 1): (number | null)[] {
  const keep = new Set([1, pageCount]);
  for (let p = page - around; p <= page + around; p++) if (p >= 1 && p <= pageCount) keep.add(p);
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] === 2) out.push(p - 1);
    else if (i > 0 && p - sorted[i - 1] > 2) out.push(null);
    out.push(p);
  });
  return out;
}

// Grouping is for browsing. Once the buyer narrows things down (a search,
// an attribute filter, or a category with no subcategories) every listing
// is its own card again.
export function shouldGroupListings(
  categories: CategoryIdentity[],
  focusCategoryId: string | null | undefined,
  narrowed: boolean,
): boolean {
  if (narrowed) return false;
  return !focusCategoryId || categories.some((c) => c.parent_id === focusCategoryId);
}

// The card for one group: cheapest price, first photos, seller.
export function describeGroup<R extends { price: number | string | null }>(
  unit: Extract<CatalogUnit, { kind: "group" }>,
  ctx: {
    row: (id: string) => R;
    image: (id: string) => string | null | undefined;
    priceText: (row: R) => string;
    category: { slug: string | null; name: string } | undefined;
    seller: { slug: string; name: string; avatar: string | null; isPro: boolean; verified?: boolean };
    text: { from: string; priceOnRequest: string; offers: (n: number) => string; seeAll: (n: number) => string };
  },
): GroupCardData {
  const rows = unit.listingIds.map(ctx.row);
  const cheapest = rows.filter((r) => r.price != null).sort((a, b) => Number(a.price) - Number(b.price))[0];
  const n = unit.listingIds.length;
  return {
    id: `group-${unit.profileId}-${unit.categoryId}`,
    href: `/profiles/${ctx.seller.slug}${ctx.category?.slug ? `?plaukts=${ctx.category.slug}` : ""}`,
    title: ctx.category?.name ?? "",
    priceText: cheapest ? `${ctx.text.from} ${ctx.priceText(cheapest)}` : ctx.text.priceOnRequest,
    images: unit.listingIds
      .map(ctx.image)
      .filter((x): x is string => !!x)
      .slice(0, 3),
    count: n,
    offersText: ctx.text.offers(n),
    seeAllText: ctx.text.seeAll(n),
    sellerName: ctx.seller.name,
    sellerAvatar: ctx.seller.avatar,
    isPro: ctx.seller.isPro,
    verified: !!ctx.seller.verified,
  };
}
