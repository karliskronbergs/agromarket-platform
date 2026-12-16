import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getImageProps } from "next/image";
import { Link } from "@/i18n/navigation";
import heroDesktop from "../../../public/hero-desktop.jpg";
import heroMobile from "../../../public/hero-mobile.jpg";

// Hero background photo, art-directed (see the <picture> in the hero).
const {
  props: { srcSet: heroDesktopSrcSet },
} = getImageProps({ src: heroDesktop, alt: "", sizes: "100vw", quality: 80 });
const { props: heroImgProps } = getImageProps({
  src: heroMobile,
  alt: "",
  sizes: "100vw",
  quality: 80,
  loading: "eager",
  fetchPriority: "high",
});
// Tiny blurred previews (inlined by the static import) shown under the photo
// until it arrives, so the hero never sits as a flat dark block.
const heroBlur = (src: { blurDataURL?: string }) => ({
  backgroundImage: `url("${src.blurDataURL}")`,
});
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, type CategoryRow } from "@/lib/categories";
import { getAttributesByProfileIds, makeListingAttributeFilter } from "@/lib/attributes";
import { CATEGORY_ICONS } from "@/components/icons";
import { HeroSearch } from "@/components/hero-search";
import { SignupBanner } from "@/components/signup-banner";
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
  // Every top-level category, for the mobile industry cards.
  const industries = categoryTree;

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
      {/* Hero: one instance at every breakpoint (exactly one <h1>). Photo
          background, copy + "Atvērt karti" + search; no map preview card. */}
      <section className="relative isolate overflow-hidden border-b border-line bg-ink px-4 pb-[42px] pt-7 sm:px-6 sm:pb-6 lg:py-16">
        {/* Background photo at full strength (art-directed: a tall crop on
            phones/tablets, a wide one on desktop; both keep the tractor clear
            of the copy). A dark wash behind the copy only: from the top on
            phones, from the left on desktop. */}
        <div
          aria-hidden="true"
          style={heroBlur(heroMobile)}
          className="absolute inset-0 -z-30 scale-110 bg-cover bg-[42%_50%] blur-xl brightness-[.92] saturate-[.6] lg:hidden"
        />
        <div
          aria-hidden="true"
          style={heroBlur(heroDesktop)}
          className="absolute inset-0 -z-30 hidden scale-110 bg-cover bg-left blur-xl brightness-[.92] saturate-[.6] lg:block"
        />
        <picture aria-hidden="true">
          <source media="(min-width: 1024px)" srcSet={heroDesktopSrcSet} />
          <img
            {...heroImgProps}
            alt=""
            className="absolute inset-0 -z-20 h-[452px] w-full object-cover object-[-76px_0px] brightness-[.92] contrast-[.95] saturate-[.6] sm:h-full sm:object-[42%_50%] lg:object-left"
          />
        </picture>
        {/* Soft light from the top-right corner (under the dark text wash). */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_100%_0%,rgb(255_255_255/0.32)_0%,rgb(255_255_255/0.12)_35%,transparent_65%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(29_35_41/0.62)_0%,rgb(29_35_41/0.3)_42%,transparent_58%)] lg:bg-[linear-gradient(90deg,rgb(29_35_41/0.66)_0%,rgb(29_35_41/0.4)_38%,transparent_60%)]"
        />
        {/* Hairline shade under the header / category bar so the photo tucks under it. */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-4 bg-gradient-to-b from-black/25 to-transparent" />
        {/* Phones/tablets: copy at the top, the tractor shows in the middle,
            search at the bottom. Desktop: everything in a left column, the
            tractor on the right. */}
        <div className="mx-auto flex max-w-[1280px] flex-col sm:min-h-[480px] lg:min-h-0">
          <div className="flex flex-col items-start gap-3.5 sm:max-w-[560px] sm:gap-[18px] lg:max-w-[680px]">
            <h1 className="m-0 text-balance text-[clamp(25px,7.4vw,30px)] font-semibold leading-[1.12] tracking-[-0.02em] text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.3),0_4px_24px_rgb(0_0_0/0.4)] sm:text-[clamp(34px,4.4vw,52px)] sm:leading-[1.08] lg:text-[clamp(38px,3.1vw,46px)]">
              {t("title")}
            </h1>
            <p className="m-0 text-pretty text-base leading-[1.5] text-white/95 [text-shadow:0_1px_2px_rgb(0_0_0/0.35),0_2px_14px_rgb(0_0_0/0.35)] sm:max-w-[560px] sm:text-lg sm:leading-[1.55]">
              {t("subtitle")}
            </p>
            <Link
              href="/map"
              // Phones: dark glass (it sits over the pale, misty part of the
              // photo, where light glass got lost); larger screens keep the
              // light glass over the darker shaded side.
              className="mt-1 inline-flex h-11 items-center rounded-md border border-white/75 bg-ink/45 px-5 text-[15px] font-medium text-white shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45)] backdrop-blur-sm transition-colors [text-shadow:0_1px_2px_rgb(0_0_0/0.3)] hover:bg-ink/55 sm:bg-white/15 sm:hover:bg-white/25"
            >
              {t("mapPreviewCta")}
            </Link>
          </div>
          <div className="mt-auto pt-6 sm:max-w-[600px] sm:pt-8 lg:mt-8 lg:max-w-[540px] lg:pt-0">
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
          </div>
        </div>
      </section>

      {/* ======================= MOBILE ======================= */}
      <div className="sm:hidden">
        {industries.length > 0 && (
          // Design: "Mobile category cards" canvas, option C. A white panel
          // with rounded top corners tucked 18px over the bottom of the hero
          // photo (the hero has 42px bottom padding on phones to make room),
          // holding one swipe row of small cards joined edge to edge.
          <nav
            aria-label={t("industriesLabel")}
            className="relative z-10 -mt-[18px] overflow-hidden rounded-t-[18px] bg-white shadow-[0_-6px_18px_rgba(0,0,0,0.12)]"
          >
            <div className="flex overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {industries.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  // 120px: "Lauksaimniecības" (~106px at 11px) fits inside
                  // the padding, and a partly shown 4th card says "swipe".
                  // Under 375px: 104px cards with 10px text, so the 4th
                  // still peeks in.
                  <Link
                    key={c.id}
                    href={`/map/profiles/${c.slug}`}
                    className="flex flex-shrink-0 basis-[104px] flex-col items-center gap-2 border-r border-line px-1.5 pb-3 pt-4 text-center last:border-r-0 active:bg-subtle min-[375px]:basis-[120px]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-action-soft text-action">
                      {CategoryIcon && <CategoryIcon className="h-[22px] w-[22px]" />}
                    </span>
                    <span className="text-[10px] font-normal leading-[1.25] text-ink min-[375px]:text-[11px]">
                      {locale === "lv" ? c.name_lv : c.name_en}
                    </span>
                  </Link>
                );
              })}
            </div>
          </nav>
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
          <SignupBanner title={t("ctaTitle")} body={t("ctaBodyShort")} cta={t("ctaPrimary")} yourFarm={t("ctaYourFarm")} points={mapPoints} />
        </section>
      </div>

      {/* ======================= DESKTOP ======================= */}
      <div className="hidden sm:block">
        {/* The desktop industry tiles were here; the header's category bar
            replaced them. Saved in src/components/industry-tiles.tsx. */}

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
        {/* About 2/3 of the content width, centred. */}
        <section className="mx-auto max-w-[904px] px-6 pb-20 pt-14">
          <SignupBanner title={t("ctaTitle")} body={t("ctaBody")} cta={t("ctaPrimary")} yourFarm={t("ctaYourFarm")} points={mapPoints} />
        </section>
      </div>
    </main>
  );
}
