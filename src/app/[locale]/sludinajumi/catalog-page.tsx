import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { buildCatalogUnits, pageNumbers, paginate } from "@/lib/catalog-units";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, getMessages } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { pickMessages } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, getSelfAndDescendantIds, type CategoryRow, type LocalizedCategoryRow } from "@/lib/categories";
import { ProfileCard } from "@/components/profile-card";
import { getActiveRegions } from "@/lib/regions";
import { catalogHref, categoryMapPath, type CategoryIdentity } from "@/lib/categories";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CatalogFilters } from "./catalog-filters";
import { CatalogAttributeFilters } from "./catalog-attribute-filters";
import { CatalogSearchBar } from "./catalog-search-bar";
import { getAnimalGroupForCategory } from "@/lib/livestock";
import { getEquipmentCategoryIds } from "@/lib/equipment";
import { getMachineryCategoryIds } from "@/lib/machinery";
import { getSeedsCategoryIds } from "@/lib/seeds";
import { getFeedCategoryIds } from "@/lib/feed";
import { priceUnitSuffix, formatRelativeDays } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, safeJsonLd } from "@/lib/structured-data";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";

// The SEO catalog hub ("Visi sludinājumi"): category is the primary
// drill-down axis (chips), region is a filter inside it (chips, populated
// from profiles.region_name/region_code -- see the region-capture work),
// content renders as a plain card grid (not the map's pin list) so it's
// fully server-rendered, crawlable HTML, with real <Link>s, a single h1,
// and BreadcrumbList/ItemList JSON-LD per filtered view (see sitemap.ts for
// which combinations get indexed). Rendered by /sludinajumi (no category)
// and by the clean category routes /sludinajumi/<mode>/<root>[/<sub>].
type Mode = "profiles" | "sell" | "buy";

function resolveMode(raw: string | undefined): Mode {
  return raw === "profiles" || raw === "buy" ? raw : "sell";
}

export type CatalogFilterState = {
  mode?: string;
  category?: string;
  subcategories?: string;
  region?: string;
  q?: string;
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
  page?: string;
};

// Cards per catalog page (divides evenly into 2, 3 and 4 columns).
const PER_PAGE = 48;

const pageOf = (raw: string | undefined) => {
  const n = Number(raw ?? "1");
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

// The catalog URL for a filter state (the indexable axes only): clean
// /sludinajumi/<mode>/<root>[/<sub>] path + remaining filters as query.
function pathAndQueryFor(filters: CatalogFilterState, categories: CategoryIdentity[]): string {
  const { pathname, query } = catalogHref(categories, {
    mode: filters.mode,
    category: filters.category,
    subcategories: filters.subcategories,
    region: filters.region,
  });
  const qs = new URLSearchParams(query).toString();
  return `${pathname}${qs ? `?${qs}` : ""}`;
}

// A catalog view that shows exactly what a clean landing page shows points
// its canonical there, so the two URLs don't compete in search: a bare
// category filter (or one subcategory) -> its /map/<mode>/<root>[/<sub>]
// page, a bare region filter on businesses -> /uznemumi/<region>. Anything
// narrower stays self-canonical.
async function canonicalPathFor(filters: CatalogFilterState): Promise<string> {
  const mode = resolveMode(filters.mode);
  const { category, region } = filters;
  const subIds = filters.subcategories ? filters.subcategories.split(",").filter(Boolean) : [];
  const supabase = await createClient();
  const { data: all } = await supabase.from("categories").select("id, slug, parent_id");
  if (subIds.length > 1 || (category && region)) return pathAndQueryFor(filters, all ?? []);

  const focus = subIds[0] ?? category;
  if (focus) {
    const path = categoryMapPath(all ?? [], focus, mode);
    if (path) return path;
  } else if (region && mode === "profiles") {
    const match = (await getActiveRegions(supabase)).find((r) => r.code === region);
    if (match) return `/uznemumi/${match.slug}`;
  }
  return pathAndQueryFor(filters, all ?? []);
}

export async function catalogMetadata(locale: string, filters: CatalogFilterState): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "Catalog" });
  // Page 2+ is its own page (canonical to itself) -- it lists different
  // things than page 1, and pointing it at page 1 would hide them.
  const page = pageOf(filters.page);
  if (page > 1) {
    const supabase = await createClient();
    const { data: all } = await supabase.from("categories").select("id, slug, parent_id");
    const base = pathAndQueryFor(filters, all ?? []);
    return pageMetadata({
      locale,
      pathAndQuery: `${base}${base.includes("?") ? "&" : "?"}page=${page}`,
      title: t("pageTitle", { title: t("title"), page }),
      description: t("description"),
    });
  }
  return pageMetadata({
    locale,
    pathAndQuery: await canonicalPathFor(filters),
    title: t("title"),
    description: t("description"),
  });
}

export async function CatalogPageBody({ locale, filters }: { locale: string; filters: CatalogFilterState }) {
  const mode = resolveMode(filters.mode);
  const categoryId = filters.category;
  const regionCode = filters.region;
  const selectedSubcategoryIds = filters.subcategories ? filters.subcategories.split(",").filter(Boolean) : [];
  const { q, breed, ageMin, ageMax, quantityMin, priceMin, priceMax, condition, manufacturer, model, title: titleSearch, organic } =
    filters;

  const t = await getTranslations("Catalog");
  const tMap = await getTranslations("Map");
  const tListing = await getTranslations("Listing");
  const tNav = await getTranslations("Nav");
  const messages = await getMessages();
  const supabase = await createClient();

  const { data: allCategories } = await supabase
    .from("categories")
    .select("id, slug, name_lv, name_en, parent_id")
    .order("sort_order")
    .order("name_lv");
  const categoryById = new Map((allCategories ?? []).map((c) => [c.id, c]));
  const rootCategories = buildCategoryTree<CategoryRow>(allCategories ?? []);
  // Client-bound: resolve to one locale's name here so the unused
  // language's ~150 category names don't also cross the server/client
  // boundary (same reasoning as the map page's localizedCategories).
  const localizedCategories: LocalizedCategoryRow[] = (allCategories ?? []).map((c) => ({
    id: c.id,
    slug: c.slug,
    parent_id: c.parent_id,
    name: locale === "lv" ? c.name_lv : c.name_en,
  }));

  const categoryIds =
    selectedSubcategoryIds.length > 0
      ? Array.from(new Set(selectedSubcategoryIds.flatMap((id) => getSelfAndDescendantIds(allCategories ?? [], id))))
      : categoryId
        ? getSelfAndDescendantIds(allCategories ?? [], categoryId)
        : null;

  // Same "most specific subcategory wins" signal map-view.tsx uses to pick
  // which attribute filter panel applies (a root like Lopkopība bundles
  // animals and several unrelated equipment groups -- see AGENTS.md).
  const effectiveCategoryId = selectedSubcategoryIds[0] ?? categoryId;
  const animalGroup = mode !== "profiles" ? getAnimalGroupForCategory(allCategories ?? [], effectiveCategoryId) : null;
  const isEquipment =
    mode !== "profiles" && !!effectiveCategoryId && getEquipmentCategoryIds(allCategories ?? []).has(effectiveCategoryId);
  const isMachinery =
    mode !== "profiles" && !!effectiveCategoryId && getMachineryCategoryIds(allCategories ?? []).has(effectiveCategoryId);
  const isSeeds =
    mode !== "profiles" &&
    !!effectiveCategoryId &&
    (getSeedsCategoryIds(allCategories ?? []).has(effectiveCategoryId) || getFeedCategoryIds(allCategories ?? []).has(effectiveCategoryId));
  const attributeKind = animalGroup ? "livestock" : isEquipment ? "equipment" : isMachinery ? "machinery" : isSeeds ? "seeds" : null;

  // Subcategory dropdown counts -- same pattern as the map page's
  // subcategoryCounts: exact per-category counts over the whole subtree,
  // then each node's displayed count rolls up its own descendants.
  // Scoped to mode only (not region), matching the map page's convention.
  const subcategoryCounts: Record<string, number> = {};
  if (categoryId) {
    const subtreeIds = getSelfAndDescendantIds(allCategories ?? [], categoryId).filter((id) => id !== categoryId);
    if (subtreeIds.length > 0) {
      const exactCounts: Record<string, number> = {};
      if (mode === "profiles") {
        const { data: countRows } = await supabase
          .from("profile_categories")
          .select("category_id, profiles!inner(status)")
          .in("category_id", subtreeIds)
          .eq("profiles.status", "active");
        for (const row of countRows ?? []) exactCounts[row.category_id] = (exactCounts[row.category_id] ?? 0) + 1;
      } else {
        const { data: countRows } = await supabase
          .from("listings")
          .select("category_id")
          .in("category_id", subtreeIds)
          .eq("status", "active")
          .eq("listing_type", mode)
          .gt("expires_at", new Date().toISOString());
        for (const row of countRows ?? []) exactCounts[row.category_id] = (exactCounts[row.category_id] ?? 0) + 1;
      }
      for (const id of subtreeIds) {
        subcategoryCounts[id] = getSelfAndDescendantIds(allCategories ?? [], id).reduce(
          (sum, descId) => sum + (exactCounts[descId] ?? 0),
          0,
        );
      }
    }
  }

  type Item = {
    id: string;
    href: string;
    title: string;
    subtitle: string | null;
    imageUrl: string | null;
    priceText?: string;
    badgeText?: string;
    verified?: boolean;
    adminBadge?: boolean;
    // A seller's shelf shown as one card (see catalog-units.ts).
    group?: {
      images: string[];
      count: number;
      offersText: string;
      seeAllText: string;
      sellerName: string;
      sellerAvatar: string | null;
      isPro: boolean;
    };
  };

  let items: Item[] = [];
  const requestedPage = pageOf(filters.page);
  let pager = { page: 1, pageCount: 1 };
  const regionCounts = new Map<string, { name: string; count: number }>();

  if (mode === "profiles") {
    let countsQuery = categoryIds
      ? supabase
          .from("profiles")
          .select("region_code, region_name, profile_categories!inner(category_id)")
          .eq("status", "active")
          .not("region_code", "is", null)
          .in("profile_categories.category_id", categoryIds)
      : supabase.from("profiles").select("region_code, region_name").eq("status", "active").not("region_code", "is", null);
    if (q) countsQuery = countsQuery.ilike("business_name", `%${q}%`);
    const { data: countsData } = await countsQuery;
    for (const p of countsData ?? []) {
      if (!p.region_code) continue;
      const entry = regionCounts.get(p.region_code) ?? { name: p.region_name ?? p.region_code, count: 0 };
      entry.count += 1;
      regionCounts.set(p.region_code, entry);
    }

    let query = categoryIds
      ? supabase
          .from("profiles")
          .select(
            "id, business_name, slug, address, avatar_url, verified, admin_badge, region_code, profile_categories!inner(category_id)",
          )
          .eq("status", "active")
          .in("profile_categories.category_id", categoryIds)
      : supabase
          .from("profiles")
          .select("id, business_name, slug, address, avatar_url, verified, admin_badge, region_code")
          .eq("status", "active");
    if (regionCode) query = query.eq("region_code", regionCode);
    if (q) query = query.ilike("business_name", `%${q}%`);
    const { data: allProfiles } = await query.order("business_name").limit(1000);
    const pg = paginate(allProfiles ?? [], requestedPage, PER_PAGE);
    if (pg.outOfRange) notFound();
    pager = pg;

    items = pg.items.map((p) => ({
      id: p.id,
      href: `/profiles/${p.slug}`,
      title: p.business_name,
      subtitle: p.address,
      imageUrl: p.avatar_url,
      verified: !!p.verified,
      adminBadge: !!p.admin_badge,
    }));
  } else {
    let countsQuery = supabase
      .from("listings")
      .select("profiles!inner(region_code, region_name)")
      .eq("status", "active")
      .eq("listing_type", mode)
      .eq("profiles.status", "active")
      .gt("expires_at", new Date().toISOString())
      .not("profiles.region_code", "is", null);
    if (categoryIds) countsQuery = countsQuery.in("category_id", categoryIds);
    if (q) countsQuery = countsQuery.ilike("title", `%${q}%`);
    const { data: countsData } = await countsQuery;
    for (const l of countsData ?? []) {
      const profile = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
      if (!profile?.region_code) continue;
      const entry = regionCounts.get(profile.region_code) ?? { name: profile.region_name ?? profile.region_code, count: 0 };
      entry.count += 1;
      regionCounts.set(profile.region_code, entry);
    }

    // Every matching listing (light columns, no images), so grouping and
    // paging see the whole result; images are fetched for one page only.
    const listingQuery = () => {
      let query = supabase
        .from("listings")
        .select(
          "id, title, price, price_unit, price_plus_vat, created_at, profile_id, category_id, profiles!inner(address, region_code, slug, business_name, avatar_url), categories(slug, name_lv, name_en)",
        )
        .eq("status", "active")
        .eq("listing_type", mode)
        .eq("profiles.status", "active")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .order("id");
      if (categoryIds) query = query.in("category_id", categoryIds);
      if (regionCode) query = query.eq("profiles.region_code", regionCode);
      if (q) query = query.ilike("title", `%${q}%`);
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
      if (organic) query = query.eq("organic_certified", true);
      return query;
    };
    type Row = NonNullable<Awaited<ReturnType<typeof listingQuery>>["data"]>[number];
    const rows: Row[] = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data } = await listingQuery().range(from, from + 999);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }

    // Group a seller's shelves into one card, except when the buyer is
    // narrowing things down (a search, an attribute filter, or a category
    // with no subcategories): then every listing is its own card.
    const narrowed = [q, breed, ageMin, ageMax, quantityMin, priceMin, priceMax, condition, manufacturer, model, titleSearch, organic].some(
      Boolean,
    );
    const focusIsLeaf = !!effectiveCategoryId && !(allCategories ?? []).some((c) => c.parent_id === effectiveCategoryId);
    const units = buildCatalogUnits(rows, allCategories ?? [], { group: !narrowed && !focusIsLeaf });
    const pg = paginate(units, requestedPage, PER_PAGE);
    if (pg.outOfRange) notFound();
    pager = pg;

    const rowById = new Map(rows.map((r) => [r.id, r]));
    const groupUnits = pg.items.filter((u) => u.kind === "group");
    const imageIds = pg.items.flatMap((u) => (u.kind === "group" ? u.listingIds.slice(0, 3) : [u.id]));
    const groupProfileIds = [...new Set(groupUnits.map((u) => u.profileId))];
    const [{ data: imageRows }, { data: proRows }] = await Promise.all([
      imageIds.length > 0
        ? supabase.from("listing_images").select("listing_id, url, sort_order").in("listing_id", imageIds)
        : Promise.resolve({ data: [] as { listing_id: string; url: string; sort_order: number }[] }),
      // Own query: a missing is_pro column mustn't break the catalog.
      groupProfileIds.length > 0
        ? supabase.from("profiles").select("id, is_pro").in("id", groupProfileIds)
        : Promise.resolve({ data: [] as { id: string; is_pro: boolean }[] }),
    ]);
    const firstImage = new Map<string, { url: string; sort_order: number }>();
    for (const img of imageRows ?? []) {
      const cur = firstImage.get(img.listing_id);
      if (!cur || img.sort_order < cur.sort_order) firstImage.set(img.listing_id, img);
    }
    const proIds = new Set((proRows ?? []).filter((p) => p.is_pro).map((p) => p.id));

    const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
    const priceTextOf = (r: Row) =>
      r.price != null
        ? `€${r.price}${priceUnitSuffix(r.price_unit, locale)}${r.price_plus_vat ? ` ${tListing("plusVat")}` : ""}`
        : tListing("priceOnRequest");
    const categoryName = (id: string) => {
      const c = categoryById.get(id);
      return c ? (locale === "lv" ? c.name_lv : c.name_en) : "";
    };

    items = pg.items.map((u): Item => {
      if (u.kind === "listing") {
        const l = rowById.get(u.id)!;
        const profile = one(l.profiles);
        const category = one(l.categories);
        return {
          id: l.id,
          href: `/listings/${l.id}`,
          title: l.title,
          subtitle: [profile?.address, formatRelativeDays(l.created_at, locale)].filter(Boolean).join(" · "),
          imageUrl: firstImage.get(l.id)?.url ?? null,
          priceText: priceTextOf(l),
          badgeText: category ? (locale === "lv" ? category.name_lv : category.name_en) : undefined,
        };
      }
      const groupRows = u.listingIds.map((id) => rowById.get(id)!);
      const profile = one(groupRows[0].profiles);
      const cheapest = groupRows
        .filter((r) => r.price != null)
        .sort((a, b) => Number(a.price) - Number(b.price))[0];
      const shelfSlug = categoryById.get(u.categoryId)?.slug;
      return {
        id: `group-${u.profileId}-${u.categoryId}`,
        href: `/profiles/${profile?.slug}${shelfSlug ? `?plaukts=${shelfSlug}` : ""}`,
        title: categoryName(u.categoryId),
        subtitle: null,
        imageUrl: null,
        priceText: cheapest ? `${t("groupFrom")} ${priceTextOf(cheapest)}` : tListing("priceOnRequest"),
        group: {
          images: u.listingIds
            .slice(0, 3)
            .map((id) => firstImage.get(id)?.url)
            .filter((x): x is string => !!x),
          count: u.listingIds.length,
          offersText: t("groupOffers", { count: u.listingIds.length }),
          seeAllText: t("groupSeeAll", { count: u.listingIds.length }),
          sellerName: profile?.business_name ?? "",
          sellerAvatar: profile?.avatar_url ?? null,
          isPro: proIds.has(u.profileId),
        },
      };
    });
  }

  const sortedRegions = Array.from(regionCounts.entries())
    .map(([code, v]) => ({ code, ...v }))
    .sort((a, b) => b.count - a.count);

  const categoryQueryNoRegion: Record<string, string> = {};
  if (categoryId) categoryQueryNoRegion.category = categoryId;
  if (selectedSubcategoryIds.length > 0) categoryQueryNoRegion.subcategories = selectedSubcategoryIds.join(",");
  const categoryQuery: Record<string, string> = { ...categoryQueryNoRegion };
  if (regionCode) categoryQuery.region = regionCode;

  // Every link/navigation on this page goes through catalogHref, so a
  // selected category always shows as /sludinajumi/<mode>/<root>[/<sub>].
  const hrefFor = (query: Record<string, string | undefined>) => catalogHref(allCategories ?? [], query);
  const attributeBase = hrefFor({ mode, ...categoryQuery, q });
  // Same view, another page: keeps every active filter.
  const pageHref = (n: number) => hrefFor({
      ...filters,
      mode: mode === "sell" ? undefined : mode, // the default; keeps /sludinajumi?page=2 clean
      page: n > 1 ? String(n) : undefined,
    });

  const attributeLabels = {
    filterBreed: tMap("filterBreed"),
    anyBreed: tMap("anyBreed"),
    filterAge: tMap("filterAge"),
    ageMinPlaceholder: tMap("ageMinPlaceholder"),
    ageMaxPlaceholder: tMap("ageMaxPlaceholder"),
    filterQuantity: tMap("filterQuantity"),
    quantityMinPlaceholder: tMap("quantityMinPlaceholder"),
    filterPrice: tMap("filterPrice"),
    priceMinPlaceholder: tMap("priceMinPlaceholder"),
    priceMaxPlaceholder: tMap("priceMaxPlaceholder"),
    apply: tMap("apply"),
    clearFilters: tMap("clearFilters"),
    ageMonthsShort: tListing("ageMonthsShort"),
    organicCertified: tMap("organicCertified"),
    filterCondition: tMap("filterCondition"),
    anyCondition: tMap("anyCondition"),
    filterManufacturer: tMap("filterManufacturer"),
    manufacturerPlaceholder: tMap("manufacturerPlaceholder"),
    filterModel: tMap("filterModel"),
    modelPlaceholder: tMap("modelPlaceholder"),
    filterTitle: tListing("title"),
    titlePlaceholder: tMap("titlePlaceholder"),
  };

  const searchPlaceholder =
    mode === "profiles" ? tMap("searchPlaceholderProfiles") : mode === "sell" ? tMap("searchPlaceholderSell") : tMap("searchPlaceholderBuy");

  const breadcrumbCategory = effectiveCategoryId ? categoryById.get(effectiveCategoryId) : undefined;
  const breadcrumbRegion = regionCode ? sortedRegions.find((r) => r.code === regionCode) : undefined;
  const breadcrumbItems = [{ name: tNav("tabHome"), url: `${SITE_URL}/${locale}` }];
  if (breadcrumbCategory) {
    breadcrumbItems.push({
      name: locale === "lv" ? breadcrumbCategory.name_lv : breadcrumbCategory.name_en,
      url: `${SITE_URL}/${locale}${pathAndQueryFor({ mode, category: categoryId, subcategories: filters.subcategories }, allCategories ?? [])}`,
    });
  }
  if (breadcrumbRegion) {
    breadcrumbItems.push({
      name: breadcrumbRegion.name,
      url: `${SITE_URL}/${locale}${pathAndQueryFor({ ...filters, mode }, allCategories ?? [])}`,
    });
  }
  const breadcrumbJsonLd = breadcrumbItems.length > 1 ? buildBreadcrumbJsonLd(breadcrumbItems) : null;
  const itemListJsonLd = items.length > 0 ? buildItemListJsonLd(items.map((i) => `${SITE_URL}/${locale}${i.href}`)) : null;

  const modeItems = [
    { value: "profiles" as const, label: tMap("modeProfiles"), href: hrefFor({ mode: "profiles", ...categoryQuery }) },
    { value: "sell" as const, label: tMap("modeSell"), href: hrefFor({ mode: "sell", ...categoryQuery }) },
    { value: "buy" as const, label: tMap("modeBuy"), href: hrefFor({ mode: "buy", ...categoryQuery }) },
  ];

  return (
    <>
      {breadcrumbJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }} />
      )}
      {itemListJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListJsonLd) }} />
      )}
      <main className="mx-auto flex w-full max-w-[1328px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-3">
        <h1 className="m-0 text-balance text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink sm:text-[32px]">
          {t("title")}
        </h1>
        <SegmentedControl items={modeItems} value={mode} fill={false} className="w-fit" />
      </div>

      <NextIntlClientProvider messages={pickMessages(messages, ["Map"])}>
        <CatalogFilters
          categories={localizedCategories}
          mode={mode}
          selectedCategory={categoryId}
          selectedSubcategories={selectedSubcategoryIds}
          counts={subcategoryCounts}
          locale={locale}
          allLabel={tMap("allCategories")}
          region={regionCode}
        />
      </NextIntlClientProvider>

      {attributeKind ? (
        <CatalogAttributeFilters
          kind={attributeKind}
          animalGroup={animalGroup}
          locale={locale}
          basePath={attributeBase.pathname}
          baseQuery={attributeBase.query}
          livestockFilters={{ breed, ageMin, ageMax, quantityMin, priceMin, priceMax, organic }}
          equipmentFilters={{ condition, priceMin, priceMax }}
          machineryFilters={{ manufacturer, model, condition, priceMin, priceMax }}
          seedsFilters={{ title: titleSearch, priceMin, priceMax, organic }}
          labels={attributeLabels}
        />
      ) : (
        <div className="w-full max-w-sm">
          <CatalogSearchBar value={q} placeholder={searchPlaceholder} basePath={attributeBase.pathname} baseQuery={attributeBase.query} />
        </div>
      )}

      {sortedRegions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-muted">{t("regionLabel")}:</span>
          <Link
            href={hrefFor({ mode, ...categoryQueryNoRegion })}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${
              !regionCode
                ? "border-action bg-action-soft text-action-ink"
                : "border-line bg-white text-ink hover:border-action"
            }`}
          >
            {t("allRegions")}
          </Link>
          {sortedRegions.map((r) => (
            <Link
              key={r.code}
              href={hrefFor({ mode, ...categoryQuery, region: r.code })}
              className={`rounded-full border px-3 py-1.5 text-sm transition ${
                regionCode === r.code
                  ? "border-action bg-action-soft text-action-ink"
                  : "border-line bg-white text-ink hover:border-action"
              }`}
            >
              {r.name} <span className="text-faint">({r.count})</span>
            </Link>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center text-muted">
          <p className="m-0">{t("noResults")}</p>
        </div>
      ) : mode === "profiles" ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {items.map((p) => (
            <ProfileCard key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(230px,1fr))]">
          {items.map((l) =>
            l.group ? (
              <GroupCard key={l.id} item={l} group={l.group} />
            ) : (
            <Link
              key={l.id}
              href={l.href}
              className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
            >
              <div className="relative h-[150px] bg-subtle">
                {l.imageUrl && <Image src={l.imageUrl} alt={l.title} fill sizes="230px" className="object-cover" />}
              </div>
              <div className="flex flex-1 flex-col gap-1 p-3.5">
                {l.badgeText && <div className="text-xs text-muted">{l.badgeText}</div>}
                <div className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{l.title}</div>
                {l.priceText && <div className="text-base font-semibold text-ink">{l.priceText}</div>}
                {l.subtitle && <div className="mt-auto truncate text-xs text-muted">{l.subtitle}</div>}
              </div>
            </Link>
            ),
          )}
        </div>
      )}

      {pager.pageCount > 1 && (
        <nav aria-label={t("pagination")} className="flex flex-wrap items-center justify-center gap-2 pt-2">
          {pager.page > 1 && (
            <Link href={pageHref(pager.page - 1)} rel="prev" className={pagerClass(false)}>
              {t("prevPage")}
            </Link>
          )}
          {pageNumbers(pager.page, pager.pageCount).map((n, i) =>
            n === null ? (
              <span key={`gap-${i}`} className="px-1 text-muted">
                …
              </span>
            ) : (
              <Link
                key={n}
                href={pageHref(n)}
                aria-current={n === pager.page ? "page" : undefined}
                className={pagerClass(n === pager.page)}
              >
                {n}
              </Link>
            ),
          )}
          {pager.page < pager.pageCount && (
            <Link href={pageHref(pager.page + 1)} rel="next" className={pagerClass(false)}>
              {t("nextPage")}
            </Link>
          )}
        </nav>
      )}
      </main>
    </>
  );
}

const pagerClass = (current: boolean) =>
  `min-w-10 rounded-full border px-3 py-2 text-center text-sm font-medium tabular-nums transition ${
    current ? "border-action bg-action text-white" : "border-line bg-white text-ink hover:border-action"
  }`;

// One seller's shelf (e.g. 24 "Zālāju maisījumi pļaušanai") as a single
// card: a photo collage over two offset sheets reads as "several", and the
// link opens that shelf on the seller's profile.
function GroupCard({
  item,
  group,
}: {
  item: { href: string; title: string; priceText?: string };
  group: {
    images: string[];
    count: number;
    offersText: string;
    seeAllText: string;
    sellerName: string;
    sellerAvatar: string | null;
    isPro: boolean;
  };
}) {
  const [main, second, third] = group.images;
  return (
    <div className="relative isolate mb-2.5 flex">
      <div aria-hidden className="absolute inset-x-6 -bottom-2.5 top-4 -z-10 rounded-2xl border border-line bg-white" />
      <div aria-hidden className="absolute inset-x-3 -bottom-[5px] top-2 -z-10 rounded-2xl border border-line bg-white" />
      <Link
        href={item.href}
        className="flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
      >
        <div className="grid h-[150px] grid-cols-[1.4fr_1fr] grid-rows-2 gap-0.5 bg-white">
          <div className="relative row-span-2 bg-subtle">
            {main && <Image src={main} alt="" fill sizes="160px" className="object-cover" />}
          </div>
          <div className="relative bg-subtle">
            {second && <Image src={second} alt="" fill sizes="110px" className="object-cover" />}
          </div>
          <div className="relative bg-subtle">
            {third && <Image src={third} alt="" fill sizes="110px" className="object-cover" />}
            {/* The rest of the group behind the third photo; a group of 3
                has nothing behind it, so no "+1". */}
            {group.count > 3 && (
              <span className="absolute inset-0 grid place-items-center bg-ink/55 text-[15px] font-semibold text-white">
                +{group.count - 2}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3.5">
          <div className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{item.title}</div>
          <div className="text-[13px] font-semibold text-action-ink">{group.offersText}</div>
          {item.priceText && <div className="text-base font-semibold text-ink">{item.priceText}</div>}
          <div className="mt-auto flex min-w-0 items-center gap-2 pt-2 text-[13px] text-ink">
            {group.sellerAvatar ? (
              <Image
                src={group.sellerAvatar}
                alt=""
                width={22}
                height={22}
                className="h-[22px] w-[22px] flex-none rounded-full border border-line bg-white object-contain"
              />
            ) : null}
            <span className="truncate">{group.sellerName}</span>
            {group.isPro && (
              <span className="flex-none rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Pro
              </span>
            )}
          </div>
          <div className="text-[13px] font-semibold text-action">{group.seeAllText}</div>
        </div>
      </Link>
    </div>
  );
}
