import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, getMessages } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import {
  buildCategoryTree,
  categoryMapPath,
  findCategoryPath,
  getSelfAndDescendantIds,
  type LocalizedCategoryRow,
} from "@/lib/categories";
import { getAttributesByProfileIds, makeListingAttributeFilter } from "@/lib/attributes";
import { priceUnitSuffix, formatRelativeDays } from "@/lib/format";
import { MapView, type MapMode, type MapPoint } from "@/components/map-view";
import { pageMetadata } from "@/lib/metadata";
import { getProProfileIds } from "@/lib/pro";
import { buildCatalogUnits, describeGroup, shouldGroupListings } from "@/lib/catalog-units";
import { fetchAllByIds, fetchAllRows } from "@/lib/supabase/fetch-all";
import { categoryHasContent } from "@/lib/category-content";
import { applyListingSearch, applyProfileSearch, buildSearch, byRank, rankListing, rankProfile } from "@/lib/search";
import { pickMessages } from "@/lib/messages";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, safeJsonLd } from "@/lib/structured-data";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";

export type MapFilters = {
  mode?: string;
  category?: string;
  subcategories?: string;
  breed?: string;
  ageMin?: string;
  ageMax?: string;
  quantityMin?: string;
  priceMin?: string;
  priceMax?: string;
  condition?: string;
  manufacturer?: string;
  model?: string;
  title?: string;
  organic?: string;
  sort?: string;
  q?: string;
  lat?: string;
  lng?: string;
  zoom?: string;
};

// design_handoff_v2/FLUID.md "3b. Category heading on the map page (SEO)":
// each category's own seo_h1 / seo_h1_companies / seo_description drive
// both the page's <title>/<meta description> and the on-page <h1> -- so
// this and MapPageBody below both need the same lookup.
export async function resolveMapSeo(mode: MapMode, category: string | undefined, locale: string) {
  const t = await getTranslations({ locale, namespace: "Map" });
  const supabase = await createClient();
  const isProfiles = mode === "profiles";

  let h1 = isProfiles ? t("seoFallbackProfilesH1") : t("seoFallbackListingsH1");
  let description = isProfiles ? t("seoFallbackProfilesDescription") : t("seoFallbackListingsDescription");
  let metaTitle: string | null = null;

  if (category) {
    // Two independent queries, not one with both column sets: the _en
    // columns are a newer migration (0042) that might not be applied in
    // every environment yet, and a single query erroring on an unknown
    // column would fall all the way back to the generic translated copy --
    // silently regressing the Latvian pages that already work via 0041.
    const [{ data }, { data: enData }] = await Promise.all([
      supabase
        .from("categories")
        .select("name_lv, name_en, seo_h1, seo_h1_companies, seo_description, meta_title")
        .eq("id", category)
        .maybeSingle(),
      supabase
        .from("categories")
        .select("seo_h1_en, seo_h1_companies_en, seo_description_en, meta_title_en")
        .eq("id", category)
        .maybeSingle(),
    ]);
    if (data) {
      const isEn = locale === "en";
      // Categories without hand-written SEO copy (most subcategories) get
      // copy generated from their own name, so every category page has a
      // distinct title/h1/description instead of the generic fallback.
      const name = isEn ? (data.name_en ?? data.name_lv) : data.name_lv;
      if (name) {
        h1 = t(mode === "sell" ? "seoCategorySellH1" : mode === "buy" ? "seoCategoryBuyH1" : "seoCategoryProfilesH1", {
          category: name,
        });
        description = t(isProfiles ? "seoCategoryProfilesDescription" : "seoCategoryListingsDescription", {
          category: name,
        });
      }
      h1 =
        (isProfiles
          ? isEn
            ? (enData?.seo_h1_companies_en ?? data.seo_h1_companies)
            : data.seo_h1_companies
          : isEn
            ? (enData?.seo_h1_en ?? data.seo_h1)
            : data.seo_h1) ?? h1;
      description = (isEn ? (enData?.seo_description_en ?? data.seo_description) : data.seo_description) ?? description;
      metaTitle = (isEn ? (enData?.meta_title_en ?? data.meta_title) : data.meta_title) ?? null;
    }
  }

  return { h1, description, metaTitle };
}

export async function buildMapMetadata(
  locale: string,
  mode: MapMode,
  category: string | undefined,
  pathAndQuery: string,
): Promise<Metadata> {
  const { h1, description, metaTitle } = await resolveMapSeo(mode, category, locale);
  const metadata = pageMetadata({ locale, pathAndQuery, title: metaTitle ?? h1, description });
  // A category page with nothing on it stays out of the index (its links
  // are still followed) until something is listed there.
  if (category) {
    const supabase = await createClient();
    const { data: all } = await supabase.from("categories").select("id, parent_id");
    if (!(await categoryHasContent(supabase, all ?? [], category, mode))) {
      metadata.robots = { index: false, follow: true };
    }
  }
  // meta_title is an admin-authored override (categories.meta_title) that
  // already has its own "| lauks24.lv"-style suffix baked in -- going
  // through the root layout's title template on top of that doubles it.
  // The h1 fallback has no such suffix, so it's fine to let the template
  // apply normally.
  if (metaTitle) {
    metadata.title = { absolute: metaTitle };
  }
  return metadata;
}

export function resolveMode(rawMode: string | undefined): MapMode {
  return rawMode === "sell" || rawMode === "buy" ? rawMode : "profiles";
}

export async function MapPageBody({ locale, filters }: { locale: string; filters: MapFilters }) {
  const {
    mode: rawMode,
    category,
    subcategories,
    breed,
    ageMin,
    ageMax,
    quantityMin,
    priceMin,
    priceMax,
    condition,
    manufacturer,
    model,
    title: titleSearch,
    organic,
    sort,
    q,
    lat,
    lng,
    zoom,
  } = filters;
  const mode = resolveMode(rawMode);
  const selectedSubcategoryIds = subcategories ? subcategories.split(",").filter(Boolean) : [];
  const initialView =
    lat && lng && zoom && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng)) && !Number.isNaN(Number(zoom))
      ? { lat: Number(lat), lng: Number(lng), zoom: Number(zoom) }
      : undefined;

  const tListing = await getTranslations("Listing");
  const tProfile = await getTranslations("Profile");
  const tNav = await getTranslations("Nav");
  const t = await getTranslations("Map");
  const supabase = await createClient();
  // The page is about the single selected subcategory when there is one
  // (/map/<mode>/<root>/<sub>), otherwise the root category.
  const focusCategory = selectedSubcategoryIds.length === 1 ? selectedSubcategoryIds[0] : category;
  const seo = await resolveMapSeo(mode, focusCategory, locale);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: categories } = await supabase
    .from("categories")
    .select("id, slug, name_lv, name_en, parent_id")
    .order("sort_order")
    .order("name_lv");

  // The search field understands words, categories and places
  // (src/lib/search.ts), not just exact titles.
  const search = await buildSearch(supabase, q, categories ?? []);

  let points: MapPoint[] = [];
  const categoryIds =
    selectedSubcategoryIds.length > 0
      ? Array.from(
          new Set(selectedSubcategoryIds.flatMap((id) => getSelfAndDescendantIds(categories ?? [], id))),
        )
      : category
        ? getSelfAndDescendantIds(categories ?? [], category)
        : null;

  // Counts for every descendant of the currently open top category (at
  // every depth, not just its direct children -- the real tree goes 3-4
  // levels deep, e.g. Lopkopība -> Dzīvnieki -> Gaļas liellopi -> Vaislas
  // govis un teles), for the subcategory dropdown's per-row counts and its
  // "Rādīt N rezultātus" preview. Each row's count includes its own
  // descendants (a listing tagged further down still counts toward an
  // ancestor row). Scoped to mode + search only (not the other active
  // filters), same as the chip row itself.
  //
  // Computed as: exact per-category counts (no descendant rollup) over the
  // whole subtree in one query, then each node's displayed count is the
  // sum of exact counts across itself and its own descendants -- cheap
  // since the tree is small (a couple hundred nodes at most).
  const subcategoryCounts: Record<string, number> = {};
  if (category) {
    const subtreeIds = getSelfAndDescendantIds(categories ?? [], category).filter((id) => id !== category);
    if (subtreeIds.length > 0) {
      const exactCounts: Record<string, number> = {};

      if (mode === "profiles") {
        let countQuery = supabase
          .from("profile_categories")
          .select("category_id, profiles!inner(status)")
          .in("category_id", subtreeIds)
          .eq("profiles.status", "active");
        countQuery = applyProfileSearch(countQuery, search, "profiles");
        const { data: countRows } = await countQuery;
        for (const row of countRows ?? []) {
          exactCounts[row.category_id] = (exactCounts[row.category_id] ?? 0) + 1;
        }
      } else {
        let countQuery = supabase
          .from("listings")
          .select("category_id")
          .in("category_id", subtreeIds)
          .eq("status", "active")
          .eq("listing_type", mode)
          .gt("expires_at", new Date().toISOString());
        countQuery = applyListingSearch(countQuery, search);
        const { data: countRows } = await countQuery;
        for (const row of countRows ?? []) {
          exactCounts[row.category_id] = (exactCounts[row.category_id] ?? 0) + 1;
        }
      }

      for (const id of subtreeIds) {
        subcategoryCounts[id] = getSelfAndDescendantIds(categories ?? [], id).reduce(
          (sum, descId) => sum + (exactCounts[descId] ?? 0),
          0,
        );
      }
    }
  }

  if (mode === "profiles") {
    // Supabase returns at most 1000 rows per request: read in pages (stable
    // order by id) so a bigger result isn't silently cut off.
    const profilesQuery = () => {
      let query = categoryIds
        ? supabase
            .from("profiles")
            .select(
              "id, business_name, slug, address, lat, lng, avatar_url, verified, admin_badge, view_count, listing_view_count, profile_categories!inner(category_id)",
            )
            .eq("status", "active")
            .not("lat", "is", null)
            .in("profile_categories.category_id", categoryIds)
        : supabase
            .from("profiles")
            .select(
              "id, business_name, slug, address, lat, lng, avatar_url, verified, admin_badge, view_count, listing_view_count",
            )
            .eq("status", "active")
            .not("lat", "is", null);
      query = applyProfileSearch(query, search);
      return query.order("id");
    };
    const data = await fetchAllRows((from, to) => profilesQuery().range(from, to));

    // Active listings per business ("· 4 sludinājumi" on its row). Only the
    // profile_id column, so even thousands of listings stay light.
    const nowIso = new Date().toISOString();
    const listingRows = await fetchAllByIds(
      data.map((p) => p.id),
      (chunk, from, to) =>
        supabase
          .from("listings")
          .select("profile_id")
          .in("profile_id", chunk)
          .eq("status", "active")
          .gt("expires_at", nowIso)
          .order("id")
          .range(from, to),
    );
    const listingCount = new Map<string, number>();
    for (const r of listingRows) listingCount.set(r.profile_id, (listingCount.get(r.profile_id) ?? 0) + 1);

    // Searching: clear matches (name, category, place) before description-
    // only ones. Then admin first, businesses with live listings, the rest;
    // by views within each.
    const rankOf = new Map(search ? data.map((p) => [p.id, rankProfile(search, p)]) : []);
    data.sort((a, b) => {
      const rankDiff = (rankOf.get(a.id) ?? 0) - (rankOf.get(b.id) ?? 0);
      if (rankDiff !== 0) return rankDiff;
      const adminDiff = Number(b.admin_badge) - Number(a.admin_badge);
      if (adminDiff !== 0) return adminDiff;
      const activeDiff = Number((listingCount.get(b.id) ?? 0) > 0) - Number((listingCount.get(a.id) ?? 0) > 0);
      if (activeDiff !== 0) return activeDiff;
      const aScore = (a.view_count ?? 0) + (a.listing_view_count ?? 0);
      const bScore = (b.view_count ?? 0) + (b.listing_view_count ?? 0);
      return bScore - aScore;
    });

    const profileIds = data.map((p) => p.id);
    // No .order() on purpose: the badge is a profile's first category in
    // insertion order, as before. Chunks of 100 profiles stay far under
    // 1000 rows, so no chunk needs a second (order-dependent) page.
    const profileCategories = await fetchAllByIds(
      profileIds,
      (chunk, from, to) =>
        supabase
          .from("profile_categories")
          .select("profile_id, categories(name_lv, name_en)")
          .in("profile_id", chunk)
          .range(from, to),
      { chunkSize: 100 },
    );

    const badgeByProfile = new Map<string, string>();
    for (const pc of profileCategories ?? []) {
      if (badgeByProfile.has(pc.profile_id)) continue;
      const cat = pc.categories as unknown as { name_lv: string; name_en: string } | null;
      if (cat) badgeByProfile.set(pc.profile_id, locale === "lv" ? cat.name_lv : cat.name_en);
    }

    const [attributesByProfile, proProfileIds] = await Promise.all([
      getAttributesByProfileIds(supabase, profileIds),
      getProProfileIds(supabase, profileIds),
    ]);

    points = (data ?? []).map((p) => ({
      id: p.id,
      title: p.business_name,
      subtitle: p.address ?? "",
      lat: p.lat as number,
      lng: p.lng as number,
      href: `/${locale}/profiles/${p.slug}`,
      imageUrl: p.avatar_url ?? undefined,
      verified: p.verified ?? false,
      adminBadge: p.admin_badge ?? false,
      pro: proProfileIds.has(p.id),
      badge: badgeByProfile.get(p.id),
      listingCountText: listingCount.get(p.id)
        ? t("resultCountListings", { count: listingCount.get(p.id)! })
        : undefined,
      attributes: attributesByProfile.get(p.id) ?? [],
    }));
  } else {
    // Read in pages of 1000 (Supabase's per-request cap), as the catalog does.
    const listingsQuery = () => {
      let query = supabase
        .from("listings")
        .select(
          "id, title, price, price_unit, price_plus_vat, breed, age_months, quantity, condition, manufacturer, model, organic_certified, availability, category_id, lat, lng, created_at, profile_id, profiles!inner(id, slug, business_name, avatar_url, lat, lng, address, verified), categories(name_lv, name_en), listing_images(url, sort_order)",
        )
        .eq("status", "active")
        .eq("listing_type", mode)
        .eq("profiles.status", "active")
        .not("lat", "is", null)
        .gt("expires_at", new Date().toISOString());

      if (categoryIds) query = query.in("category_id", categoryIds);
      if (breed) query = query.eq("breed", breed);
      if (ageMin) query = query.gte("age_months", Number(ageMin));
      if (ageMax) query = query.lte("age_months", Number(ageMax));
      if (quantityMin) query = query.gte("quantity", Number(quantityMin));
      if (priceMin) query = query.gte("price", Number(priceMin));
      if (priceMax) query = query.lte("price", Number(priceMax));
      if (condition) query = query.eq("condition", condition);
      if (manufacturer) query = query.ilike("manufacturer", `%${manufacturer}%`);
      if (model) query = query.ilike("model", `%${model}%`);
      if (titleSearch) query = query.ilike("title", `%${titleSearch}%`);
      query = applyListingSearch(query, search);
      if (organic) query = query.eq("organic_certified", true);

      if (sort === "price-asc") query = query.order("price", { ascending: true, nullsFirst: false });
      else if (sort === "price-desc") query = query.order("price", { ascending: false, nullsFirst: false });
      else if (sort === "age-asc") query = query.order("age_months", { ascending: true, nullsFirst: false });
      else if (sort === "age-desc") query = query.order("age_months", { ascending: false, nullsFirst: false });
      // Newest first otherwise (and as the tie-break), which is also where a
      // group of listings sits in the list: at its newest one.
      return query.order("created_at", { ascending: false }).order("id");
    };
    const fetched = await fetchAllRows((from, to) => listingsQuery().range(from, to));
    // Searching without a chosen sort: clear matches (title, category,
    // place) before description-only ones, newest first within each.
    const data =
      search && !sort
        ? byRank(fetched, (l) =>
            rankListing(search, {
              title: l.title as string,
              category_id: l.category_id as string | null,
              profile_id: l.profile_id as string,
              manufacturer: l.manufacturer as string | null,
              model: l.model as string | null,
            }),
          )
        : fetched;

    const listingProfileIds = Array.from(
      new Set(
        (data ?? [])
          .map((l) => (Array.isArray(l.profiles) ? l.profiles[0] : l.profiles)?.id)
          .filter((id): id is string => !!id),
      ),
    );
    const attributesByProfile = await getAttributesByProfileIds(supabase, listingProfileIds);
    const listingAttributeFilter = makeListingAttributeFilter(categories ?? []);

    // Same grouping as the catalog: a seller's shelf of 3+ listings is one
    // row (and one pin) linking to that shelf on their profile.
    const rows = data ?? [];
    const rowById = new Map(rows.map((r) => [r.id as string, r]));
    const narrowed = [breed, ageMin, ageMax, quantityMin, priceMin, priceMax, condition, manufacturer, model, titleSearch, q, organic].some(
      Boolean,
    );
    const units = buildCatalogUnits(
      rows.map((r) => ({ id: r.id as string, profile_id: r.profile_id as string, category_id: r.category_id as string | null })),
      categories ?? [],
      { group: shouldGroupListings(categories ?? [], focusCategory, narrowed) },
    );
    // Pro sellers: coral pins and the Pro mark on group rows.
    const proIds = await getProProfileIds(
      supabase,
      rows.map((r) => r.profile_id as string),
    );
    const tCatalog = await getTranslations("Catalog");
    const categoryById = new Map((categories ?? []).map((c) => [c.id, c]));
    const firstImageOf = (l: (typeof rows)[number]) =>
      [...((l.listing_images ?? []) as { url: string; sort_order: number }[])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
    const priceTextOf = (l: (typeof rows)[number]) =>
      l.price != null
        ? `€${l.price}${priceUnitSuffix(l.price_unit, locale)}${l.price_plus_vat ? ` ${tListing("plusVat")}` : ""}`
        : tListing("priceOnRequest");

    points = units
      .map((u): MapPoint | null => {
        if (u.kind === "listing") return null;
        const first = rowById.get(u.listingIds[0])!;
        const profile = Array.isArray(first.profiles) ? first.profiles[0] : first.profiles;
        const lat = (first.lat as number | null) ?? profile?.lat ?? null;
        const lng = (first.lng as number | null) ?? profile?.lng ?? null;
        if (lat == null || lng == null) return null;
        const cat = categoryById.get(u.categoryId);
        const g = describeGroup(u, {
          row: (id) => rowById.get(id)!,
          image: (id) => firstImageOf(rowById.get(id)!),
          priceText: priceTextOf,
          category: cat && { slug: cat.slug, name: locale === "lv" ? cat.name_lv : cat.name_en },
          seller: {
            slug: profile?.slug ?? "",
            name: profile?.business_name ?? "",
            avatar: profile?.avatar_url ?? null,
            verified: !!profile?.verified,
            isPro: proIds.has(u.profileId),
          },
          text: {
            from: tCatalog("groupFrom"),
            priceOnRequest: tListing("priceOnRequest"),
            offers: (count) => tCatalog("groupOffers", { count }),
            seeAll: (count) => tCatalog("groupSeeAll", { count }),
          },
        });
        return {
          id: g.id,
          title: g.title,
          subtitle: [g.sellerName, profile?.address].filter(Boolean).join(" · "),
          price: g.priceText,
          lat,
          lng,
          href: `/${locale}${g.href}`,
          badge: g.offersText,
          imageUrl: g.images[0],
          groupCount: g.count,
          pro: proIds.has(u.profileId),
          attributes: [],
        };
      })
      .filter((p): p is MapPoint => p !== null);
    const groupPointByUnit = new Map(points.map((p) => [p.id, p]));
    const listingPoints = new Map(
      (data ?? [])
      .map((l) => {
        const profile = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
        const cat = Array.isArray(l.categories) ? l.categories[0] : l.categories;
        const images = (l.listing_images ?? []) as { url: string; sort_order: number }[];
        const firstImage = [...images].sort((a, b) => a.sort_order - b.sort_order)[0];
        const lat = (l.lat as number | null) ?? profile?.lat ?? null;
        const lng = (l.lng as number | null) ?? profile?.lng ?? null;
        const priceText =
          l.price != null
            ? `€${l.price}${priceUnitSuffix(l.price_unit, locale)}${l.price_plus_vat ? ` ${tListing("plusVat")}` : ""}`
            : tListing("priceOnRequest");
        const locationAndDate = [profile?.address, formatRelativeDays(l.created_at as string, locale)]
          .filter(Boolean)
          .join(" · ");
        return {
          id: l.id as string,
          title: l.title as string,
          subtitle: locationAndDate,
          price: priceText,
          lat,
          lng,
          href: `/${locale}/listings/${l.id}`,
          badge: cat ? (locale === "lv" ? cat.name_lv : cat.name_en) : undefined,
          imageUrl: firstImage?.url,
          reservation: mode === "sell" && l.availability === "reservation",
          pro: !!profile?.id && proIds.has(profile.id),
          attributes: profile?.id
            ? listingAttributeFilter(attributesByProfile.get(profile.id) ?? [], {
                listingType: mode,
                categoryId: l.category_id as string | null,
                organicCertified: !!l.organic_certified,
                breed: l.breed as string | null,
              })
            : [],
        };
      })
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => [p.id, p as MapPoint] as const),
    );
    // Back in list order: listings and groups interleaved as units say.
    points = units
      .map((u) =>
        u.kind === "listing" ? listingPoints.get(u.id) : groupPointByUnit.get(`group-${u.profileId}-${u.categoryId}`),
      )
      .filter((p): p is MapPoint => !!p);
  }

  const messages = await getMessages();

  // Client-bound: resolve to one locale's name here so the unused language's
  // ~150 category names (and this component's own re-renders) don't also
  // have to carry the other locale across the server/client boundary.
  const localizedCategories: LocalizedCategoryRow[] = (categories ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    parent_id: c.parent_id,
    name: locale === "lv" ? c.name_lv : c.name_en,
  }));

  // Full path down to the page's category, each step at its own clean URL.
  const focusPath = focusCategory ? findCategoryPath(buildCategoryTree(categories ?? []), focusCategory) : [];
  const breadcrumbJsonLd =
    focusPath.length > 0
      ? buildBreadcrumbJsonLd([
          { name: tNav("tabHome"), url: `${SITE_URL}/${locale}` },
          ...focusPath.map((c) => ({
            name: locale === "lv" ? c.name_lv : c.name_en,
            url: `${SITE_URL}/${locale}${categoryMapPath(categories ?? [], c.id, mode) ?? `/map?mode=${mode}&category=${c.id}`}`,
          })),
        ])
      : null;
  const itemListJsonLd = points.length > 0 ? buildItemListJsonLd(points.map((p) => `${SITE_URL}${p.href}`)) : null;

  return (
    <>
      {breadcrumbJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }} />
      )}
      {itemListJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListJsonLd) }} />
      )}
      <NextIntlClientProvider messages={pickMessages(messages, ["Map"])}>
        <MapView
          mode={mode}
          points={points}
          seoH1={seo.h1}
          loggedOut={!user}
          categories={localizedCategories}
          selectedCategory={category}
          selectedSubcategories={selectedSubcategoryIds}
          subcategoryCounts={subcategoryCounts}
          initialView={initialView}
          locale={locale}
          sort={sort}
          search={q}
          livestockFilters={{
            breed,
            ageMin,
            ageMax,
            quantityMin,
            priceMin,
            priceMax,
            organic,
          }}
          equipmentFilters={{ condition, priceMin, priceMax }}
          machineryFilters={{ manufacturer, model, condition, priceMin, priceMax }}
          seedsFilters={{ title: titleSearch, priceMin, priceMax, organic }}
          labels={{
            profiles: t("modeProfiles"),
            sell: t("modeSell"),
            buy: t("modeBuy"),
            all: t("allCategories"),
            filtri: t("filtri"),
            back: t("back"),
            filterBreed: t("filterBreed"),
            anyBreed: t("anyBreed"),
            filterAge: t("filterAge"),
            ageMinPlaceholder: t("ageMinPlaceholder"),
            ageMaxPlaceholder: t("ageMaxPlaceholder"),
            filterQuantity: t("filterQuantity"),
            quantityMinPlaceholder: t("quantityMinPlaceholder"),
            filterPrice: t("filterPrice"),
            priceMinPlaceholder: t("priceMinPlaceholder"),
            priceMaxPlaceholder: t("priceMaxPlaceholder"),
            apply: t("apply"),
            clearFilters: t("clearFilters"),
            ageMonthsShort: tListing("ageMonthsShort"),
            filterCondition: t("filterCondition"),
            anyCondition: t("anyCondition"),
            filterManufacturer: t("filterManufacturer"),
            manufacturerPlaceholder: t("manufacturerPlaceholder"),
            filterModel: t("filterModel"),
            modelPlaceholder: t("modelPlaceholder"),
            filterTitle: tListing("title"),
            titlePlaceholder: t("titlePlaceholder"),
            organicCertified: t("organicCertified"),
            sortLabel: t("sortLabel"),
            sortDefault: t("sortDefault"),
            sortPriceAsc: t("sortPriceAsc"),
            sortPriceDesc: t("sortPriceDesc"),
            sortAgeAsc: t("sortAgeAsc"),
            sortAgeDesc: t("sortAgeDesc"),
            searchPlaceholderProfiles: t("searchPlaceholderProfiles"),
            searchPlaceholderListings: t("searchPlaceholderListings"),
            searchPlaceholderSell: t("searchPlaceholderSell"),
            searchPlaceholderBuy: t("searchPlaceholderBuy"),
            empty: t("empty"),
            resultLabel:
              mode === "profiles"
                ? t("resultCountProfiles", { count: points.length })
                : t("resultCountListings", { count: points.reduce((n, p) => n + (p.groupCount ?? 1), 0) }),
            noResultsTitle: t("noResultsTitle"),
            noResultsBody: t("noResultsBody"),
            addListingCta: t("addListingCta"),
            createProfileCta: t("createProfileCta"),
            verifiedShort: tProfile("verifiedShort"),
            reservation: tListing("availabilityReservation"),
            closePin: t("closePin"),
            // "{count}" is filled in on the client (count known only there)
            spotTitle: t.raw("spotTitle") as string,
            spotShowAll: t("spotShowAll"),
          }}
        />
      </NextIntlClientProvider>
    </>
  );
}
