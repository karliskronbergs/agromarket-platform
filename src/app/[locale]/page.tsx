import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, categoryMapPath, type CategoryRow } from "@/lib/categories";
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
  const topCategories = categoryTree.slice(0, 5);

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
        {topCategories.length > 0 && (
          <section className="flex flex-col gap-3 pt-7">
            <h2 className="m-0 px-4 text-lg font-semibold text-ink">{t("industriesLabel")}</h2>
            <div className="flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {topCategories.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  <Link
                    key={c.id}
                    href={`/map/profiles/${c.slug}`}
                    className="flex-shrink-0 basis-[132px] overflow-hidden rounded-[14px] border border-line bg-white"
                  >
                    <div className="flex h-[84px] items-center justify-center bg-canvas">
                      <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-action-soft">
                        {CategoryIcon && <CategoryIcon className="h-9 w-9 text-action" />}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-sm font-medium leading-tight text-ink">
                      {locale === "lv" ? c.name_lv : c.name_en}
                    </div>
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

        <section className="flex flex-col gap-3 px-4 pt-8">
          <div className="text-[13px] font-medium text-action">{t("howEyebrow")}</div>
          <div className="-mt-1.5 text-[22px] font-semibold tracking-[-0.01em] text-ink">{t("howTitle")}</div>
          <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white">
            <MobileHowRow number={1} title={t("how1Title")} body={t("how1BodyShort")} href="/auth/sign-up" border />
            <MobileHowRow
              number={2}
              title={t("how2Title")}
              body={t("how2BodyShort")}
              href={{ pathname: "/map", query: { mode: "sell" } }}
              border
            />
            <MobileHowRow number={3} title={t("how3Title")} body={t("how3BodyShort")} href="/map" />
          </div>
        </section>

        <section className="px-4 pb-7 pt-7">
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
        {topCategories.length > 0 && (
          <section className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
            <h2 className="mb-6 text-[28px] font-semibold tracking-[-0.01em] text-ink">
              {t("browseByIndustry")}
            </h2>
            <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
              {topCategories.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  <div
                    key={c.id}
                    className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:border-action hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
                  >
                    <Link href={`/map/profiles/${c.slug}`} className="flex flex-col gap-3.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-action-soft">
                        {CategoryIcon && <CategoryIcon className="h-[26px] w-[26px] text-action" />}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[17px] font-semibold leading-[1.3] text-ink">
                          {locale === "lv" ? c.name_lv : c.name_en}
                        </span>
                        <span className="text-lg leading-tight text-action">→</span>
                      </div>
                    </Link>
                    {c.children.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {c.children.slice(0, 3).map((sub) => (
                          <Link
                            key={sub.id}
                            href={categoryMapPath(allCategories ?? [], sub.id, "profiles") ?? { pathname: "/map", query: { mode: "profiles", category: sub.id } }}
                            className="truncate text-sm text-muted hover:text-action-ink"
                          >
                            {locale === "lv" ? sub.name_lv : sub.name_en}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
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

        {/* How it works */}
        <section id="how" className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-2 text-sm font-medium text-action">{t("howEyebrow")}</div>
              <h2 className="m-0 text-[32px] font-semibold tracking-[-0.01em] text-ink">{t("howTitle")}</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 min-[900px]:grid-cols-3">
            <HowCard number={1} title={t("how1Title")} body={t("how1Body")} cta={t("how1Cta")} href="/auth/sign-up" />
            <HowCard
              number={2}
              title={t("how2Title")}
              body={t("how2Body")}
              cta={t("how2Cta")}
              href={{ pathname: "/map", query: { mode: "sell" } }}
            />
            <HowCard number={3} title={t("how3Title")} body={t("how3Body")} cta={t("how3Cta")} href="/map" />
          </div>
        </section>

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

function HowCard({
  number,
  title,
  body,
  cta,
  href,
}: {
  number: number;
  title: string;
  body: string;
  cta: string;
  href: Parameters<typeof Link>[0]["href"];
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-7">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-action-soft font-semibold text-action-ink">
        {number}
      </div>
      <h3 className="m-0 text-xl font-semibold text-ink">{title}</h3>
      <p className="m-0 text-[15px] leading-[1.55] text-muted">{body}</p>
      <Link href={href} className="mt-auto pt-2 text-[15px] font-medium text-action hover:text-action-ink">
        {cta}
      </Link>
    </div>
  );
}

function MobileHowRow({
  number,
  title,
  body,
  href,
  border,
}: {
  number: number;
  title: string;
  body: string;
  href: Parameters<typeof Link>[0]["href"];
  border?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex gap-3.5 p-4 ${border ? "border-b border-line-soft" : ""}`}
    >
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] bg-action-soft font-semibold text-action-ink">
        {number}
      </div>
      <div className="flex-1">
        <div className="mb-[3px] text-base font-semibold text-ink">{title}</div>
        <div className="text-sm leading-[1.45] text-muted">{body}</div>
      </div>
    </Link>
  );
}
