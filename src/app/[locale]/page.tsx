import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CSSProperties } from "react";
import { buildCategoryTree, type CategoryRow } from "@/lib/categories";
import { industryColumns } from "@/lib/industry-grid";
import { getAttributesByProfileIds, makeListingAttributeFilter } from "@/lib/attributes";
import { CATEGORY_ICONS } from "@/components/icons";
import { HeroSearch } from "@/components/hero-search";
import { HomeMapPreview } from "@/components/home-map-preview";
import { LatestListingsShelf, type QuickLookListing } from "@/components/latest-listings";
import { RememberListContext } from "@/components/remember-list-context";
import { pageMetadata } from "@/lib/metadata";
import { getProProfileIds } from "@/lib/pro";
import { buildCatalogUnits, describeGroup, type CatalogUnit } from "@/lib/catalog-units";
import { priceUnitSuffix } from "@/lib/format";
import { buildOrganizationJsonLd, buildWebSiteJsonLd, safeJsonLd } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Home" });
  return pageMetadata({ locale, pathAndQuery: "", title: t("title"), description: t("subtitle") });
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Home");
  const tListing = await getTranslations("Listing");
  const tMap = await getTranslations("Map");
  const tCatalog = await getTranslations("Catalog");
  const supabase = await createClient();

  const [{ data: allCategories }, { data: mapProfiles }, { data: latestListings }, { data: logoSetting }] =
    await Promise.all([
      supabase
        .from("categories")
        .select("id, slug, name_lv, name_en, parent_id")
        .order("sort_order")
        .order("name_lv"),
      supabase
        .from("profiles")
        .select("id, lat, lng")
        .eq("status", "active")
        .not("lat", "is", null)
        .limit(300),
      supabase
        .from("listings")
        .select(
          "id, title, description, price, price_unit, price_plus_vat, listing_type, category_id, availability, organic_certified, breed, created_at, profile_id, profiles(id, slug, address, business_name, avatar_url, verified), categories(name_lv, name_en), listing_images(url, sort_order)",
        )
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .order("id")
        // Enough to fill 4 cards after a big shop's listings are grouped.
        .limit(200),
      supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
    ]);

  const organizationJsonLd = buildOrganizationJsonLd({ logoUrl: logoSetting?.value ?? null });
  const webSiteJsonLd = buildWebSiteJsonLd(locale);

  const categoryTree = buildCategoryTree<CategoryRow>(allCategories ?? []);
  // The hero's "popular" chips stay at 5; the industry sections show them all.
  const topCategories = categoryTree.slice(0, 5);
  const industries = categoryTree;
  const industryCols = industryColumns(industries.length);

  // Same grouping as the catalog: a seller's shelf of 3+ is one card
  // (sell and wanted listings never share a card).
  const latestById = new Map((latestListings ?? []).map((l) => [l.id, l]));
  const latestUnits = buildCatalogUnits(
    (latestListings ?? []).map((l) => ({ id: l.id, profile_id: `${l.profile_id}:${l.listing_type}`, category_id: l.category_id })),
    allCategories ?? [],
    { group: true },
  )
    // At most 2 cards per seller, so one big shop can't fill the section.
    .filter(
      (
        (seen) => (u: CatalogUnit) => {
          const pid = latestById.get(u.kind === "group" ? u.listingIds[0] : u.id)!.profile_id;
          seen.set(pid, (seen.get(pid) ?? 0) + 1);
          return seen.get(pid)! <= 2;
        }
      )(new Map<string, number>()),
    )
    .slice(0, 4);
  const shownListings = latestUnits.flatMap((u) => (u.kind === "listing" ? [latestById.get(u.id)!] : []));
  const groupProfileIds = [
    ...new Set(latestUnits.flatMap((u) => (u.kind === "group" ? [latestById.get(u.listingIds[0])!.profile_id] : []))),
  ];
  // Pro status for group sellers and for the quick-look seller box.
  const proIds = await getProProfileIds(supabase, [
    ...new Set([...groupProfileIds, ...shownListings.map((l) => l.profile_id)]),
  ]);

  const listingProfileIds = Array.from(
    new Set(shownListings.map((l) => (Array.isArray(l.profiles) ? l.profiles[0] : l.profiles)?.id)),
  ).filter((id): id is string => !!id);
  const attributesByProfile = await getAttributesByProfileIds(supabase, listingProfileIds);

  const mapPoints = (mapProfiles ?? [])
    .filter((p) => p.lat != null && p.lng != null)
    .map((p) => ({ lat: p.lat as number, lng: p.lng as number }));

  const listingAttributeFilter = makeListingAttributeFilter(allCategories ?? []);
  const listingCards = shownListings.map((l) => {
    const profile = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
    const category = Array.isArray(l.categories) ? l.categories[0] : l.categories;
    const images = (l.listing_images ?? []) as { url: string; sort_order: number }[];
    const firstImage = [...images].sort((a, b) => a.sort_order - b.sort_order)[0];
    const isSell = l.listing_type === "sell";
    const profileAttributes = profile?.id ? (attributesByProfile.get(profile.id) ?? []) : [];
    const badge = listingAttributeFilter(profileAttributes, {
      listingType: l.listing_type,
      categoryId: l.category_id,
      organicCertified: !!l.organic_certified,
      breed: l.breed,
    })[0];
    return { listing: l, profile, category, firstImage, isSell, badge };
  });

  const cardById = new Map(
    listingCards.map(
    ({ listing: l, profile, category, firstImage, isSell, badge }) => ({
      id: l.id,
      title: l.title,
      description: l.description,
      price: l.price,
      priceUnit: l.price_unit,
      plusVat: !!l.price_plus_vat,
      categoryName: category ? (locale === "lv" ? category.name_lv : category.name_en) : null,
      isSell,
      reservation: l.availability === "reservation",
      imageUrl: firstImage?.url ?? null,
      address: profile?.address ?? null,
      createdAt: l.created_at,
      sellerName: profile?.business_name ?? null,
      sellerAvatarUrl: profile?.avatar_url ?? null,
      sellerPro: proIds.has(l.profile_id),
      sellerVerified: !!profile?.verified,
      badgeName: badge ? (locale === "lv" ? badge.name_lv : badge.name_en) : null,
      // The icon *key*, not a rendered element -- resolving it to a component
      // and rendering client-side keeps icons.tsx's SVG path data out of the
      // RSC payload (a rendered element here gets serialized whole, once per
      // listing, instead of living once in the client bundle).
      badgeIcon: badge?.icon ?? null,
    }),
  ).map((c) => [c.id, c] as const),
  );
  const firstImageOf = (l: (typeof shownListings)[number]) =>
    [...((l.listing_images ?? []) as { url: string; sort_order: number }[])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
  const categoryById = new Map((allCategories ?? []).map((c) => [c.id, c]));
  const quickLookListings: QuickLookListing[] = latestUnits.map((u) => {
    if (u.kind === "listing") return cardById.get(u.id)!;
    const first = latestById.get(u.listingIds[0])!;
    const profile = Array.isArray(first.profiles) ? first.profiles[0] : first.profiles;
    const cat = categoryById.get(u.categoryId);
    const group = describeGroup(u, {
      row: (id) => latestById.get(id)!,
      image: (id) => firstImageOf(latestById.get(id)!),
      priceText: (r) =>
        r.price != null
          ? `€${r.price}${priceUnitSuffix(r.price_unit, locale)}${r.price_plus_vat ? ` ${tListing("plusVat")}` : ""}`
          : tListing("priceOnRequest"),
      category: cat && { slug: cat.slug, name: locale === "lv" ? cat.name_lv : cat.name_en },
      seller: {
        slug: profile?.slug ?? "",
        name: profile?.business_name ?? "",
        avatar: profile?.avatar_url ?? null,
        verified: !!profile?.verified,
        isPro: proIds.has(first.profile_id),
      },
      text: {
        from: tCatalog("groupFrom"),
        priceOnRequest: tListing("priceOnRequest"),
        offers: (count) => tCatalog("groupOffers", { count }),
        seeAll: (count) => tCatalog("groupSeeAll", { count }),
      },
    });
    return {
      id: group.id,
      title: group.title,
      description: null,
      price: null,
      priceUnit: null,
      plusVat: false,
      categoryName: group.title,
      isSell: first.listing_type === "sell",
      reservation: false,
      imageUrl: group.images[0] ?? null,
      address: profile?.address ?? null,
      createdAt: first.created_at,
      sellerName: group.sellerName,
      sellerAvatarUrl: group.sellerAvatar,
      sellerPro: group.isPro,
      sellerVerified: group.verified,
      badgeName: null,
      badgeIcon: null,
      group,
    };
  });

  const quickLookLabels = {
    sell: tListing("sell"),
    buy: tListing("buy"),
    priceOnRequest: tListing("priceOnRequest"),
    plusVat: tListing("plusVat"),
    reservation: tListing("availabilityReservation"),
    message: t("quickLookMessage"),
    openListing: t("quickLookOpen"),
    close: t("quickLookClose"),
  };

  return (
    <main className="flex flex-1 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationJsonLd) }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(webSiteJsonLd) }} />
      <RememberListContext />
      {/* Hero + map preview -- one instance at every breakpoint (a single
          grid, collapsing to one column below 440px via the auto-fit/minmax
          trick, no sm: toggle needed for the structure itself) so there's
          exactly one <h1>, not the mobile/desktop pair this used to render.
          The map-preview card is now a single tappable/clickable Link at
          every size (previously only mobile's version was; desktop's own
          "mapPreviewCta" was a separately-clickable link inside a
          non-clickable card) -- a bigger click target, not a scope change
          anywhere else. */}
      <section className="border-b border-line bg-white px-4 pb-7 pt-6 sm:px-6 sm:py-14 md:py-16">
        <div className="sm:mx-auto sm:grid sm:max-w-[1328px] sm:items-center sm:gap-12 sm:[grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr))]">
          <div className="flex flex-col gap-4 sm:gap-[22px]">
            <h1 className="m-0 text-balance text-[30px] font-semibold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[clamp(34px,4.4vw,52px)] sm:leading-[1.08]">
              {t("title")}
            </h1>
            <p className="m-0 text-pretty text-base leading-[1.5] text-muted sm:max-w-[540px] sm:text-lg sm:leading-[1.55]">
              {t("subtitle")}
            </p>
            <HeroSearch
              labels={{
                tabProfiles: t("heroTabProfiles"),
                tabSell: t("heroTabSell"),
                tabBuy: t("heroTabBuy"),
                placeholderProfiles: tMap("searchPlaceholderProfiles"),
                placeholderListings: tMap("searchPlaceholderListings"),
                searchCta: t("heroSearchCta"),
              }}
            />
            {topCategories.length > 0 && (
              <div className="hidden flex-wrap items-center gap-2 sm:flex">
                <span className="mr-1 text-sm text-muted">{t("popularLabel")}</span>
                {topCategories.map((c) => (
                  <Link
                    key={c.id}
                    href={`/map/profiles/${c.slug}`}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink transition hover:border-action hover:text-action-ink"
                  >
                    {locale === "lv" ? c.name_lv : c.name_en}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Link
            href="/map"
            className="relative mt-6 block h-[200px] overflow-hidden rounded-2xl border border-line bg-map-bg sm:mt-0 sm:h-[460px] sm:rounded-[20px]"
          >
            <HomeMapPreview points={mapPoints} />
            <div className="absolute inset-x-2.5 bottom-2.5 z-[500] flex items-center gap-3 rounded-xl bg-white p-3 shadow-[0_4px_14px_rgba(29,35,41,0.12)] sm:hidden">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-ink">{t("mapPreviewTitleMobile")}</div>
                <div className="mt-0.5 text-xs text-muted">{t("mapPreviewSubtitleMobile")}</div>
              </div>
              <span className="flex-shrink-0 rounded-[9px] bg-action px-3 py-2 text-[13px] font-semibold text-white">
                {t("mapPreviewCtaShort")}
              </span>
            </div>
            <div className="absolute inset-x-4 bottom-4 z-[500] hidden flex-wrap items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_6px_20px_rgba(29,35,41,0.12)] sm:flex">
              <div className="min-w-[180px] flex-1">
                <div className="text-[15px] font-semibold text-ink">{t("mapPreviewTitle")}</div>
                <div className="mt-0.5 text-[13px] text-muted">{t("mapPreviewSubtitle")}</div>
              </div>
              <span className="rounded-[10px] bg-action px-4 py-2.5 text-sm font-semibold text-white">
                {t("mapPreviewCta")}
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* ======================= MOBILE ======================= */}
      <div className="sm:hidden">
        {industries.length > 0 && (
          <section className="flex flex-col gap-3 pt-7">
            <h2 className="m-0 px-4 text-lg font-semibold text-ink">{t("industriesLabel")}</h2>
            <div className="flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {industries.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  // Same tile as desktop, sized for a swipe row: 148px leaves
                  // "Lauksaimniecības" (126px at 14px) room inside the padding.
                  <Link
                    key={c.id}
                    href={`/map/profiles/${c.slug}`}
                    className="flex flex-shrink-0 basis-[148px] flex-col items-center gap-3 rounded-2xl border border-line bg-white px-2 py-5 text-center active:border-action"
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-action-soft text-action">
                      {CategoryIcon && <CategoryIcon className="h-[26px] w-[26px]" />}
                    </span>
                    <span className="text-sm font-semibold leading-[1.3] text-ink [overflow-wrap:anywhere]">
                      {locale === "lv" ? c.name_lv : c.name_en}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {quickLookListings.length > 0 && (
          <section className="flex flex-col gap-3 pt-7">
            <div className="flex items-baseline justify-between px-4">
              <span className="text-lg font-semibold text-ink">{t("latestListings")}</span>
              <Link href={{ pathname: "/map", query: { mode: "sell" } }} className="text-sm font-medium text-action">
                {t("allListingsShort")}
              </Link>
            </div>
            <LatestListingsShelf variant="mobile" listings={quickLookListings} locale={locale} labels={quickLookLabels} />
          </section>
        )}

        <section className="px-4 pb-7 pt-8">
          <div className="flex flex-col gap-3.5 rounded-[20px] bg-brand p-6">
            <div className="text-balance text-[21px] font-semibold leading-[1.25] text-white">{t("ctaTitle")}</div>
            <div className="text-sm leading-[1.5] text-on-brand-muted">{t("ctaBodyShort")}</div>
            <Link
              href="/auth/sign-up"
              className="rounded-[10px] bg-white py-3.5 text-center font-semibold text-action"
            >
              {t("ctaPrimary")}
            </Link>
          </div>
        </section>
      </div>

      {/* ======================= DESKTOP ======================= */}
      <div className="hidden sm:block">
        {/* Browse by industry */}
        {industries.length > 0 && (
          <section className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <h2 className="m-0 text-[28px] font-semibold tracking-[-0.01em] text-ink">{t("browseByIndustry")}</h2>
              <Link
                href={{ pathname: "/map", query: { mode: "profiles" } }}
                className="text-[15px] font-medium text-action hover:text-action-ink"
              >
                {t("allBusinessesOnMap")}
              </Link>
            </div>
            {/* Equal tiles, rows split evenly (industryColumns), a short last
                row centred. Each tile is a size container: when many share a
                row and the tile gets narrow, its icon, text and padding shrink. */}
            <div
              className="flex flex-wrap justify-center gap-4 [--c:3] md:[--c:var(--c-md)] lg:[--c:var(--c-lg)] xl:[--c:var(--c-xl)]"
              style={
                {
                  "--c-md": industryCols.md,
                  "--c-lg": industryCols.lg,
                  "--c-xl": industryCols.xl,
                } as CSSProperties
              }
            >
              {industries.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  <Link
                    key={c.id}
                    href={`/map/profiles/${c.slug}`}
                    style={{ flexBasis: "calc((100% - (var(--c) - 1) * 1rem) / var(--c))" }}
                    className="group @container min-w-0 shrink-0 grow-0 rounded-[18px] border border-line bg-white transition hover:-translate-y-0.5 hover:border-action hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)] motion-reduce:hover:translate-y-0"
                  >
                    {/* Size steps are measured: the longest word, "Lauksaimniecības",
                        is 144px wide at 16px, 135 at 15px, 126 at 14px, 117 at 13px. */}
                    <span className="flex h-full flex-col items-center gap-4 px-5 py-7 text-center @max-[187px]:gap-3.5 @max-[187px]:px-2 @max-[152px]:py-6">
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-action-soft text-action transition group-hover:bg-action group-hover:text-white @max-[187px]:h-14 @max-[187px]:w-14 @max-[152px]:h-[52px] @max-[152px]:w-[52px]">
                        {CategoryIcon && (
                          <CategoryIcon className="h-[30px] w-[30px] @max-[187px]:h-[26px] @max-[187px]:w-[26px] @max-[152px]:h-6 @max-[152px]:w-6" />
                        )}
                      </span>
                      <span className="text-base font-semibold leading-[1.3] text-ink [overflow-wrap:anywhere] @max-[187px]:text-[15px] @max-[152px]:text-sm @max-[142px]:text-[13px]">
                        {locale === "lv" ? c.name_lv : c.name_en}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Latest listings */}
        {quickLookListings.length > 0 && (
          <section className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <h2 className="m-0 text-[28px] font-semibold tracking-[-0.01em] text-ink">
                {t("latestListings")}
              </h2>
              <Link
                href={{ pathname: "/map", query: { mode: "sell" } }}
                className="text-[15px] font-medium text-action hover:text-action-ink"
              >
                {t("allListings")}
              </Link>
            </div>
            <LatestListingsShelf variant="desktop" listings={quickLookListings} locale={locale} labels={quickLookLabels} />
          </section>
        )}

        {/* CTA band */}
        <section className="mx-auto max-w-[1328px] px-6 pb-20 pt-14">
          <div className="flex flex-wrap items-center justify-between gap-8 rounded-[24px] bg-brand p-12">
            <div className="max-w-[620px]">
              <h2 className="m-0 mb-2.5 text-balance text-[30px] font-semibold tracking-[-0.01em] text-white">
                {t("ctaTitle")}
              </h2>
              <p className="m-0 text-base leading-[1.55] text-on-brand-muted">{t("ctaBody")}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/auth/sign-up"
                className="rounded-[10px] bg-white px-5 py-3.5 font-semibold text-action transition hover:bg-action-soft"
              >
                {t("ctaPrimary")}
              </Link>
              <Link
                href="/map"
                className="rounded-[10px] border border-white/40 px-5 py-3.5 font-medium text-white transition hover:bg-white/10"
              >
                {t("ctaSecondary")}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
