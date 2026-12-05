import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, type CategoryRow } from "@/lib/categories";
import { getAttributesByProfileIds } from "@/lib/attributes";
import { CATEGORY_ICONS } from "@/components/icons";
import { HeroSearch } from "@/components/hero-search";
import { HomeMapPreview } from "@/components/home-map-preview";
import { LatestListingsShelf, type QuickLookListing } from "@/components/latest-listings";
import { RememberListContext } from "@/components/remember-list-context";
import { pageMetadata } from "@/lib/metadata";
import { buildOrganizationJsonLd, buildWebSiteJsonLd } from "@/lib/structured-data";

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
          "id, title, description, price, price_unit, price_plus_vat, listing_type, availability, created_at, profiles(id, address, business_name, avatar_url), categories(name_lv, name_en), listing_images(url, sort_order)",
        )
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false })
        .limit(4),
      supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
    ]);

  const organizationJsonLd = buildOrganizationJsonLd({ locale, logoUrl: logoSetting?.value ?? null });
  const webSiteJsonLd = buildWebSiteJsonLd(locale);

  const categoryTree = buildCategoryTree<CategoryRow>(allCategories ?? []);
  const topCategories = categoryTree.slice(0, 5);

  const listingProfileIds = Array.from(
    new Set((latestListings ?? []).map((l) => (Array.isArray(l.profiles) ? l.profiles[0] : l.profiles)?.id)),
  ).filter((id): id is string => !!id);
  const attributesByProfile = await getAttributesByProfileIds(supabase, listingProfileIds);

  const mapPoints = (mapProfiles ?? [])
    .filter((p) => p.lat != null && p.lng != null)
    .map((p) => ({ lat: p.lat as number, lng: p.lng as number }));

  const listingCards = (latestListings ?? []).map((l) => {
    const profile = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
    const category = Array.isArray(l.categories) ? l.categories[0] : l.categories;
    const images = (l.listing_images ?? []) as { url: string; sort_order: number }[];
    const firstImage = [...images].sort((a, b) => a.sort_order - b.sort_order)[0];
    const isSell = l.listing_type === "sell";
    const badge = profile?.id ? attributesByProfile.get(profile.id)?.[0] : undefined;
    return { listing: l, profile, category, firstImage, isSell, badge };
  });

  const quickLookListings: QuickLookListing[] = listingCards.map(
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
      badgeName: badge ? (locale === "lv" ? badge.name_lv : badge.name_en) : null,
      // The icon *key*, not a rendered element -- resolving it to a component
      // and rendering client-side keeps icons.tsx's SVG path data out of the
      // RSC payload (a rendered element here gets serialized whole, once per
      // listing, instead of living once in the client bundle).
      badgeIcon: badge?.icon ?? null,
    }),
  );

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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(webSiteJsonLd) }} />
      <RememberListContext />
      {/* ======================= MOBILE ======================= */}
      <div className="sm:hidden">
        <section className="flex flex-col gap-4 border-b border-[#e3e6e8] bg-white px-4 pb-7 pt-6">
          <h1 className="m-0 text-balance text-[30px] font-semibold leading-[1.12] tracking-[-0.02em] text-[#1d2329]">
            {t("title")}
          </h1>
          <p className="m-0 text-pretty text-base leading-[1.5] text-[#5d6670]">{t("subtitle")}</p>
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
        </section>

        <section className="px-4 pt-6">
          <Link
            href="/map"
            className="relative block h-[200px] overflow-hidden rounded-2xl border border-[#e3e6e8] bg-[#e8ece6]"
          >
            <HomeMapPreview points={mapPoints} />
            <div className="absolute inset-x-2.5 bottom-2.5 z-[500] flex items-center gap-3 rounded-xl bg-white p-3 shadow-[0_4px_14px_rgba(29,35,41,0.12)]">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-[#1d2329]">{t("mapPreviewTitleMobile")}</div>
                <div className="mt-0.5 text-xs text-[#5d6670]">{t("mapPreviewSubtitleMobile")}</div>
              </div>
              <span className="flex-shrink-0 rounded-[9px] bg-[#3b5166] px-3 py-2 text-[13px] font-semibold text-white">
                {t("mapPreviewCtaShort")}
              </span>
            </div>
          </Link>
        </section>

        {topCategories.length > 0 && (
          <section className="flex flex-col gap-3 pt-7">
            <h2 className="m-0 px-4 text-lg font-semibold text-[#1d2329]">{t("industriesLabel")}</h2>
            <div className="flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {topCategories.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  <Link
                    key={c.id}
                    href={{ pathname: "/map", query: { mode: "profiles", category: c.id } }}
                    className="flex-shrink-0 basis-[132px] overflow-hidden rounded-[14px] border border-[#e3e6e8] bg-white"
                  >
                    <div className="flex h-[84px] items-center justify-center bg-[#f5f6f4]">
                      <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#eef3ee]">
                        {CategoryIcon && <CategoryIcon className="h-9 w-9 text-[#3f6e4a]" />}
                      </div>
                    </div>
                    <div className="px-3 py-2.5 text-sm font-medium leading-tight text-[#1d2329]">
                      {locale === "lv" ? c.name_lv : c.name_en}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {listingCards.length > 0 && (
          <section className="flex flex-col gap-3 pt-7">
            <div className="flex items-baseline justify-between px-4">
              <span className="text-lg font-semibold text-[#1d2329]">{t("latestListings")}</span>
              <Link href={{ pathname: "/map", query: { mode: "sell" } }} className="text-sm font-medium text-[#3f6e4a]">
                {t("allListingsShort")}
              </Link>
            </div>
            <LatestListingsShelf variant="mobile" listings={quickLookListings} locale={locale} labels={quickLookLabels} />
          </section>
        )}

        <section className="flex flex-col gap-3 px-4 pt-8">
          <div className="text-[13px] font-medium text-[#3f6e4a]">{t("howEyebrow")}</div>
          <div className="-mt-1.5 text-[22px] font-semibold tracking-[-0.01em] text-[#1d2329]">{t("howTitle")}</div>
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[#e3e6e8] bg-white">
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
          <div className="flex flex-col gap-3.5 rounded-[20px] bg-[#3b5166] p-6">
            <div className="text-balance text-[21px] font-semibold leading-[1.25] text-white">{t("ctaTitle")}</div>
            <div className="text-sm leading-[1.5] text-[#d6dee6]">{t("ctaBodyShort")}</div>
            <Link
              href="/auth/sign-up"
              className="rounded-[10px] bg-white py-3.5 text-center font-semibold text-[#3b5166]"
            >
              {t("ctaPrimary")}
            </Link>
          </div>
        </section>
      </div>

      {/* ======================= DESKTOP ======================= */}
      <div className="hidden sm:block">
        {/* Hero */}
        <section className="border-b border-[#e3e6e8] bg-white">
          <div className="mx-auto grid max-w-[1328px] items-center gap-12 px-6 py-14 sm:py-16 [grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr))]">
            <div className="flex flex-col gap-[22px]">
              <h1 className="m-0 text-balance text-[clamp(34px,4.4vw,52px)] font-semibold leading-[1.08] tracking-[-0.02em] text-[#1d2329]">
                {t("title")}
              </h1>
              <p className="m-0 max-w-[540px] text-pretty text-lg leading-[1.55] text-[#5d6670]">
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
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-sm text-[#5d6670]">{t("popularLabel")}</span>
                  {topCategories.map((c) => (
                    <Link
                      key={c.id}
                      href={{ pathname: "/map", query: { mode: "profiles", category: c.id } }}
                      className="rounded-full border border-[#e3e6e8] bg-white px-3 py-1.5 text-sm text-[#1d2329] transition hover:border-[#3f6e4a] hover:text-[#2f5538]"
                    >
                      {locale === "lv" ? c.name_lv : c.name_en}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="relative h-[460px] overflow-hidden rounded-[20px] border border-[#e3e6e8] bg-[#e8ece6]">
              <HomeMapPreview points={mapPoints} />
              <div className="absolute inset-x-4 bottom-4 z-[500] flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 shadow-[0_6px_20px_rgba(29,35,41,0.12)]">
                <div className="min-w-[180px] flex-1">
                  <div className="text-[15px] font-semibold text-[#1d2329]">{t("mapPreviewTitle")}</div>
                  <div className="mt-0.5 text-[13px] text-[#5d6670]">{t("mapPreviewSubtitle")}</div>
                </div>
                <Link
                  href="/map"
                  className="rounded-[10px] bg-[#3b5166] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2f4254]"
                >
                  {t("mapPreviewCta")}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Browse by industry */}
        {topCategories.length > 0 && (
          <section className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
            <h2 className="mb-6 text-[28px] font-semibold tracking-[-0.01em] text-[#1d2329]">
              {t("browseByIndustry")}
            </h2>
            <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
              {topCategories.map((c) => {
                const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
                return (
                  <div
                    key={c.id}
                    className="flex flex-col gap-3.5 rounded-2xl border border-[#e3e6e8] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#3f6e4a] hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
                  >
                    <Link href={{ pathname: "/map", query: { mode: "profiles", category: c.id } }} className="flex flex-col gap-3.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#eef3ee]">
                        {CategoryIcon && <CategoryIcon className="h-[26px] w-[26px] text-[#3f6e4a]" />}
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[17px] font-semibold leading-[1.3] text-[#1d2329]">
                          {locale === "lv" ? c.name_lv : c.name_en}
                        </span>
                        <span className="text-lg leading-tight text-[#3f6e4a]">→</span>
                      </div>
                    </Link>
                    {c.children.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {c.children.slice(0, 3).map((sub) => (
                          <Link
                            key={sub.id}
                            href={{ pathname: "/map", query: { mode: "profiles", category: sub.id } }}
                            className="truncate text-sm text-[#5d6670] hover:text-[#2f5538]"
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
        {listingCards.length > 0 && (
          <section className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <h2 className="m-0 text-[28px] font-semibold tracking-[-0.01em] text-[#1d2329]">
                {t("latestListings")}
              </h2>
              <Link
                href={{ pathname: "/map", query: { mode: "sell" } }}
                className="text-[15px] font-medium text-[#3f6e4a] hover:text-[#2f5538]"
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
              <div className="mb-2 text-sm font-medium text-[#3f6e4a]">{t("howEyebrow")}</div>
              <h2 className="m-0 text-[32px] font-semibold tracking-[-0.01em] text-[#1d2329]">{t("howTitle")}</h2>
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
          <div className="flex flex-wrap items-center justify-between gap-8 rounded-[24px] bg-[#3b5166] p-12">
            <div className="max-w-[620px]">
              <h2 className="m-0 mb-2.5 text-balance text-[30px] font-semibold tracking-[-0.01em] text-white">
                {t("ctaTitle")}
              </h2>
              <p className="m-0 text-base leading-[1.55] text-[#d6dee6]">{t("ctaBody")}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/auth/sign-up"
                className="rounded-[10px] bg-white px-5 py-3.5 font-semibold text-[#3b5166] transition hover:bg-[#e9eef3]"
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
    <div className="flex flex-col gap-3 rounded-2xl border border-[#e3e6e8] bg-white p-7">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef3ee] font-semibold text-[#2f5538]">
        {number}
      </div>
      <h3 className="m-0 text-xl font-semibold text-[#1d2329]">{title}</h3>
      <p className="m-0 text-[15px] leading-[1.55] text-[#5d6670]">{body}</p>
      <Link href={href} className="mt-auto pt-2 text-[15px] font-medium text-[#3f6e4a] hover:text-[#2f5538]">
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
      className={`flex gap-3.5 p-4 ${border ? "border-b border-[#eef0f1]" : ""}`}
    >
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] bg-[#eef3ee] font-semibold text-[#2f5538]">
        {number}
      </div>
      <div className="flex-1">
        <div className="mb-[3px] text-base font-semibold text-[#1d2329]">{title}</div>
        <div className="text-sm leading-[1.45] text-[#5d6670]">{body}</div>
      </div>
    </Link>
  );
}
