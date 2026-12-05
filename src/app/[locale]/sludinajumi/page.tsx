import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, getSelfAndDescendantIds, type CategoryRow } from "@/lib/categories";
import { CATEGORY_ICONS, IconCheck, IconShield } from "@/components/icons";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { priceUnitSuffix, formatRelativeDays } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";

// First draft of the SEO catalog hub ("Visi sludinājumi"): category is the
// primary drill-down axis (chips), region is a filter inside it (chips,
// populated from profiles.region_name/region_code -- see the region-capture
// work), content renders as a plain card grid (not the map's pin list) so
// it's fully server-rendered, crawlable HTML. This is a visual/structural
// draft to review before wiring up full JSON-LD/canonical/sitemap entries.
export const dynamic = "force-dynamic";

type Mode = "profiles" | "sell" | "buy";

function resolveMode(raw: string | undefined): Mode {
  return raw === "profiles" || raw === "buy" ? raw : "sell";
}

type Filters = { mode?: string; category?: string; region?: string };

function pathAndQueryFor(filters: Filters): string {
  const q = new URLSearchParams();
  if (filters.mode) q.set("mode", filters.mode);
  if (filters.category) q.set("category", filters.category);
  if (filters.region) q.set("region", filters.region);
  const qs = q.toString();
  return `/sludinajumi${qs ? `?${qs}` : ""}`;
}

export async function generateMetadata({
  searchParams,
  params,
}: {
  searchParams: Promise<Filters>;
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const filters = await searchParams;
  const t = await getTranslations({ locale, namespace: "Catalog" });
  return pageMetadata({
    locale,
    pathAndQuery: pathAndQueryFor(filters),
    title: t("title"),
    description: t("description"),
  });
}

export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Filters>;
}) {
  const { locale } = await params;
  const filters = await searchParams;
  const mode = resolveMode(filters.mode);
  const categoryId = filters.category;
  const regionCode = filters.region;

  const t = await getTranslations("Catalog");
  const tMap = await getTranslations("Map");
  const tListing = await getTranslations("Listing");
  const supabase = await createClient();

  const { data: allCategories } = await supabase
    .from("categories")
    .select("id, slug, name_lv, name_en, parent_id")
    .order("sort_order")
    .order("name_lv");
  const rootCategories = buildCategoryTree<CategoryRow>(allCategories ?? []);
  const categoryIds = categoryId ? getSelfAndDescendantIds(allCategories ?? [], categoryId) : null;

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
  };

  let items: Item[] = [];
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
    const { data } = await query.limit(60);

    items = (data ?? []).map((p) => ({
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
      .gt("expires_at", new Date().toISOString())
      .not("profiles.region_code", "is", null);
    if (categoryIds) countsQuery = countsQuery.in("category_id", categoryIds);
    const { data: countsData } = await countsQuery;
    for (const l of countsData ?? []) {
      const profile = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
      if (!profile?.region_code) continue;
      const entry = regionCounts.get(profile.region_code) ?? { name: profile.region_name ?? profile.region_code, count: 0 };
      entry.count += 1;
      regionCounts.set(profile.region_code, entry);
    }

    let query = supabase
      .from("listings")
      .select(
        "id, title, price, price_unit, price_plus_vat, availability, created_at, profiles!inner(address, region_code), categories(name_lv, name_en), listing_images(url, sort_order)",
      )
      .eq("status", "active")
      .eq("listing_type", mode)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });
    if (categoryIds) query = query.in("category_id", categoryIds);
    if (regionCode) query = query.eq("profiles.region_code", regionCode);
    const { data } = await query.limit(60);

    items = (data ?? []).map((l) => {
      const profile = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
      const category = Array.isArray(l.categories) ? l.categories[0] : l.categories;
      const images = (l.listing_images ?? []) as { url: string; sort_order: number }[];
      const firstImage = [...images].sort((a, b) => a.sort_order - b.sort_order)[0];
      const priceText =
        l.price != null
          ? `€${l.price}${priceUnitSuffix(l.price_unit, locale)}${l.price_plus_vat ? ` ${tListing("plusVat")}` : ""}`
          : tListing("priceOnRequest");
      return {
        id: l.id,
        href: `/listings/${l.id}`,
        title: l.title,
        subtitle: [profile?.address, formatRelativeDays(l.created_at, locale)].filter(Boolean).join(" · "),
        imageUrl: firstImage?.url ?? null,
        priceText,
        badgeText: category ? (locale === "lv" ? category.name_lv : category.name_en) : undefined,
      };
    });
  }

  const sortedRegions = Array.from(regionCounts.entries())
    .map(([code, v]) => ({ code, ...v }))
    .sort((a, b) => b.count - a.count);

  const modeItems = [
    { value: "profiles" as const, label: tMap("modeProfiles"), href: { pathname: "/sludinajumi", query: { mode: "profiles", ...(categoryId ? { category: categoryId } : {}) } } },
    { value: "sell" as const, label: tMap("modeSell"), href: { pathname: "/sludinajumi", query: { mode: "sell", ...(categoryId ? { category: categoryId } : {}) } } },
    { value: "buy" as const, label: tMap("modeBuy"), href: { pathname: "/sludinajumi", query: { mode: "buy", ...(categoryId ? { category: categoryId } : {}) } } },
  ];

  return (
    <main className="mx-auto flex w-full max-w-[1328px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-3">
        <h1 className="m-0 text-balance text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1d2329] sm:text-[32px]">
          {t("title")}
        </h1>
        <SegmentedControl items={modeItems} value={mode} fill={false} className="w-fit" />
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Link
          href={{ pathname: "/sludinajumi", query: { mode } }}
          className={`flex-shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition ${
            !categoryId ? "bg-[#3f6e4a] text-white" : "bg-[#f0f2f0] text-[#1d2329] hover:bg-[#e3e6e8]"
          }`}
        >
          {tMap("allCategories")}
        </Link>
        {rootCategories.map((c) => {
          const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
          const active = categoryId === c.id;
          return (
            <Link
              key={c.id}
              href={{ pathname: "/sludinajumi", query: { mode, category: c.id } }}
              className={`flex flex-shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition ${
                active ? "bg-[#3f6e4a] text-white" : "bg-[#f0f2f0] text-[#1d2329] hover:bg-[#e3e6e8]"
              }`}
            >
              {CategoryIcon && <CategoryIcon className="h-4 w-4" />}
              {locale === "lv" ? c.name_lv : c.name_en}
            </Link>
          );
        })}
      </div>

      {sortedRegions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-[#5d6670]">{t("regionLabel")}:</span>
          <Link
            href={{ pathname: "/sludinajumi", query: { mode, ...(categoryId ? { category: categoryId } : {}) } }}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${
              !regionCode
                ? "border-[#3f6e4a] bg-[#eef3ee] text-[#2f5538]"
                : "border-[#e3e6e8] bg-white text-[#1d2329] hover:border-[#3f6e4a]"
            }`}
          >
            {t("allRegions")}
          </Link>
          {sortedRegions.map((r) => (
            <Link
              key={r.code}
              href={{
                pathname: "/sludinajumi",
                query: { mode, ...(categoryId ? { category: categoryId } : {}), region: r.code },
              }}
              className={`rounded-full border px-3 py-1.5 text-sm transition ${
                regionCode === r.code
                  ? "border-[#3f6e4a] bg-[#eef3ee] text-[#2f5538]"
                  : "border-[#e3e6e8] bg-white text-[#1d2329] hover:border-[#3f6e4a]"
              }`}
            >
              {r.name} <span className="text-[#8a929a]">({r.count})</span>
            </Link>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center text-[#5d6670]">
          <p className="m-0">{t("noResults")}</p>
        </div>
      ) : mode === "profiles" ? (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {items.map((p) => (
            <Link
              key={p.id}
              href={p.href}
              className="flex items-center gap-3 rounded-2xl border border-[#e3e6e8] bg-white p-3.5 transition hover:border-[#3f6e4a] hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
            >
              <div className={`relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-full ${p.imageUrl ? "bg-white" : "bg-[#e4eaf0]"}`}>
                {p.imageUrl ? (
                  <Image src={p.imageUrl} alt={p.title} fill sizes="48px" className="object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-[#3b5166]">
                    {p.title.slice(0, 1).toUpperCase()}
                  </div>
                )}
                {p.adminBadge && (
                  <IconShield className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white text-red-600" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-semibold text-[#1d2329]">{p.title}</span>
                  {p.verified && <IconCheck className="h-[15px] w-[15px] flex-shrink-0 text-[#3f6e4a]" />}
                </div>
                {p.subtitle && <div className="truncate text-[13px] text-[#5d6670]">{p.subtitle}</div>}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(230px,1fr))]">
          {items.map((l) => (
            <Link
              key={l.id}
              href={l.href}
              className="flex flex-col overflow-hidden rounded-2xl border border-[#e3e6e8] bg-white transition hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
            >
              <div className="relative h-[150px] bg-[#f0f2f0]">
                {l.imageUrl && <Image src={l.imageUrl} alt={l.title} fill sizes="230px" className="object-cover" />}
              </div>
              <div className="flex flex-1 flex-col gap-1 p-3.5">
                {l.badgeText && <div className="text-xs text-[#5d6670]">{l.badgeText}</div>}
                <div className="line-clamp-2 text-[15px] font-medium leading-snug text-[#1d2329]">{l.title}</div>
                {l.priceText && <div className="text-base font-semibold text-[#1d2329]">{l.priceText}</div>}
                {l.subtitle && <div className="mt-auto truncate text-xs text-[#5d6670]">{l.subtitle}</div>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
