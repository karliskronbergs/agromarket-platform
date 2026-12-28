import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { MessageSellerButton } from "@/components/message-seller-button";
import { IconPin, IconPhone, IconMail, IconCheckmark, IconShield, IconGlobe } from "@/components/icons";
import { websiteLink } from "@/lib/website";
import { MiniMap } from "@/components/mini-map";
import { getLocationModes } from "@/lib/location-privacy";
import { DirectionsLinks } from "@/components/directions-links";
import { ViewTracker } from "./view-tracker";
import Image from "next/image";
import { AttributeBadges } from "@/components/attribute-badges";
import { getAttributesByProfileIds } from "@/lib/attributes";
import { priceUnitSuffix, formatRelativeDays } from "@/lib/format";
import { ProfileTabs } from "@/components/profile-tabs";
import { MobileActionBar } from "@/components/mobile-action-bar";
import { ContactReveal } from "@/components/contact-reveal";
import { BackBar } from "@/components/back-bar";
import { buildProfileLocalBusinessJsonLd, buildBreadcrumbJsonLd, safeJsonLd } from "@/lib/structured-data";
import { pageMetadata } from "@/lib/metadata";
import { shareVersion } from "@/lib/share-version";
import { ProfileListingCard, type ProfileListingCardData } from "@/components/profile-listing-card";
import { ProAvatar } from "@/components/pro-avatar";
import { ProListingShelves, type ShelfSection } from "@/components/pro-listing-shelves";
import { groupListingsIntoSections } from "@/lib/listing-sections";

export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";

const STRIPE_BG = {
  backgroundImage:
    "repeating-linear-gradient(135deg, #eceee9 0px, #eceee9 10px, #e4e7e1 10px, #e4e7e1 20px)",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("business_name, description, avatar_url, cover_url, region_name, address")
    .eq("slug", slug)
    .maybeSingle();

  if (!profile) return {};
  return pageMetadata({
    locale,
    pathAndQuery: `/profiles/${slug}`,
    title: profile.business_name,
    description: profile.description ?? undefined,
    // Cover + logo, name, region and listing count in one picture (./opengraph-image.tsx).
    // ?v= changes whenever the name, logo, cover or region changes (see share-version.ts).
    images: [
      {
        url: `/${locale}/profiles/${slug}/opengraph-image?v=${shareVersion([
          profile.business_name,
          profile.avatar_url,
          profile.cover_url,
          profile.region_name ?? profile.address,
        ])}`,
        width: 1200,
        height: 630,
      },
    ],
    ogType: "profile",
  });
}

export default async function PublicProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ plaukts?: string }>;
}) {
  const { locale, slug } = await params;
  // ?plaukts=<category-slug>: opens that shelf (links from the catalog group cards).
  const { plaukts } = await searchParams;
  const t = await getTranslations("Listing");
  const tProfile = await getTranslations("Profile");
  const tReport = await getTranslations("Report");
  const tContact = await getTranslations("Contact");
  const tNav = await getTranslations("Nav");
  const tMap = await getTranslations("Map");
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, user_id, slug, business_name, description, website, address, region_name, country, avatar_url, cover_url, verified, admin_badge, lat, lng, created_at",
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!profile) notFound();

  const approximate = (await getLocationModes(supabase, [profile.id])).get(profile.id) === "approx";

  const {
    data: { user: viewer },
  } = await supabase.auth.getUser();

  const { data: maskedPhone } = await supabase.rpc("masked_profile_phone", { p_profile_id: profile.id });

  const [{ data: profileCategories }, { data: listings }] = await Promise.all([
    supabase
      .from("profile_categories")
      .select("categories(name_lv, name_en)")
      .eq("profile_id", profile.id),
    supabase
      .from("listings")
      .select(
        "id, title, listing_type, price, price_unit, price_plus_vat, availability, category_id, created_at, listing_images(url, sort_order)",
      )
      .eq("profile_id", profile.id)
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);

  const attributesByProfile = await getAttributesByProfileIds(supabase, [profile.id]);
  const attributes = attributesByProfile.get(profile.id) ?? [];

  const memberSince = new Date(profile.created_at).getFullYear();
  const categories = (profileCategories ?? [])
    .map((pc) => pc.categories as unknown as { name_lv: string; name_en: string } | null)
    .filter((c): c is { name_lv: string; name_en: string } => !!c);
  const primaryCategoryName = categories[0] ? (locale === "lv" ? categories[0].name_lv : categories[0].name_en) : "";
  const initials = profile.business_name.slice(0, 1).toUpperCase();

  const localBusinessJsonLd = buildProfileLocalBusinessJsonLd({
    profile,
    categoryName: primaryCategoryName || null,
    locale,
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: tNav("tabHome"), url: `${SITE_URL}/${locale}` },
    { name: tMap("modeProfiles"), url: `${SITE_URL}/${locale}/map?mode=profiles` },
    { name: profile.business_name, url: `${SITE_URL}/${locale}/profiles/${profile.slug}` },
  ]);

  // Pro profiles (profiles.is_pro, migration 0050) get category shelves.
  // Own query so a missing column can't break the page.
  const { data: proRow } = await supabase.from("profiles").select("is_pro").eq("id", profile.id).maybeSingle();
  const isPro = !!proRow?.is_pro;

  const cardLabels = {
    sell: t("sell"),
    buy: t("buy"),
    reservation: t("availabilityReservation"),
    priceOnRequest: t("priceOnRequest"),
  };
  const formatPrice = (p: number) => `€${Number.isInteger(p) ? p : p.toFixed(2)}`;
  const cards: (ProfileListingCardData & { categoryId: string | null })[] = (listings ?? []).map((l) => {
    const images = (l.listing_images ?? []) as { url: string; sort_order: number }[];
    const firstImage = [...images].sort((a, b) => a.sort_order - b.sort_order)[0];
    return {
      id: l.id,
      title: l.title,
      imageUrl: firstImage?.url ?? null,
      isSell: l.listing_type === "sell",
      reservation: l.availability === "reservation",
      price: l.price != null ? formatPrice(Number(l.price)) : null,
      priceSuffix: `${priceUnitSuffix(l.price_unit, locale)}${l.price_plus_vat ? ` ${t("plusVat")}` : ""}`.trim(),
      date: formatRelativeDays(l.created_at, locale),
      categoryId: l.category_id,
    };
  });

  let shelves: ShelfSection[] | null = null;
  let initialShelf: string | null = null;
  if (isPro && cards.length > 0) {
    const { data: allCategories } = await supabase
      .from("categories")
      .select("id, slug, parent_id, name_lv, name_en")
      .order("sort_order")
      .order("name_lv");
    const catById = new Map((allCategories ?? []).map((c) => [c.id, c]));
    const cardById = new Map(cards.map((c) => [c.id, c]));
    shelves = groupListingsIntoSections(
      cards.map((c) => ({ id: c.id, category_id: c.categoryId })),
      allCategories ?? [],
    ).map((sec) => {
      const cat = catById.get(sec.categoryId)!;
      return {
        id: sec.categoryId,
        title: locale === "lv" ? cat.name_lv : cat.name_en,
        listings: sec.listingIds.map((id) => cardById.get(id)!),
      };
    });
    const wanted = plaukts ? (allCategories ?? []).find((c) => c.slug === plaukts)?.id : undefined;
    if (wanted && shelves.some((s) => s.id === wanted)) initialShelf = wanted;
  }

  const listingsTabContent =
    cards.length === 0 ? (
      <p className="text-sm text-muted">{t("noListingsForProfile")}</p>
    ) : shelves && shelves.length > 0 ? (
      <ProListingShelves
        sections={shelves}
        initialActive={initialShelf}
        labels={{
          ...cardLabels,
          all: t("proAll"),
          // placeholder kept literally; the shelves fill in each count
          seeAll: t("proSeeAll", { count: "{count}" }),
          search: t("proSearch"),
          backToAll: t("proBackToAll"),
          noResults: t("proNoResults"),
        }}
      />
    ) : (
      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
        {cards.map((c) => (
          <ProfileListingCard key={c.id} l={c} labels={cardLabels} />
        ))}
      </div>
    );

  const aboutTabContent = (
    <div className="flex flex-col gap-4">
      {/* Mobile only (desktop has contacts in the sidebar): contacts first,
          above the description. */}
      <div className="sm:hidden">
        <ContactsCard
          profile={profile}
          tProfile={tProfile}
          tContact={tContact}
          memberSince={memberSince}
          showSince
          maskedPhone={maskedPhone}
        />
      </div>
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-6">
        {profile.description && (
          <p className="m-0 whitespace-pre-line text-pretty text-base leading-[1.65] text-ink">{profile.description}</p>
        )}
        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {categories.map((c, i) => (
              <span key={i} className="rounded-full bg-subtle px-3 py-1.5 text-[13px] text-ink">
                {locale === "lv" ? c.name_lv : c.name_en}
              </span>
            ))}
          </div>
        )}
      </div>
      {profile.lat != null && profile.lng != null && (
        <div className="overflow-hidden rounded-2xl border border-line bg-white sm:hidden">
          <div className="h-[200px] bg-map-bg">
            <MiniMap lat={profile.lat} lng={profile.lng} approximate={approximate} />
          </div>
          {approximate ? (
            <div className="px-4 py-3 text-[13px] text-muted">{tProfile("approxLocationNote")}</div>
          ) : (
            <DirectionsLinks lat={profile.lat} lng={profile.lng} label={t("getDirections")} />
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="pb-24 sm:pb-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(localBusinessJsonLd) }}
      />
      <ViewTracker profileId={profile.id} />
      <BackBar
        fallbackHref={`/${locale}/map?mode=profiles`}
        fallbackLabel={tNav("map")}
        labels={{ map: tNav("map"), listings: tNav("listings"), home: tNav("tabHome") }}
      />
      <div className="mx-auto flex w-full max-w-[1248px] flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6">
        <div className="overflow-hidden rounded-2xl border border-line bg-white sm:rounded-[20px]">
          <div
            style={!profile.cover_url ? STRIPE_BG : undefined}
            className="relative h-[120px] font-mono text-[11px] text-[#7a8279] sm:h-40"
          >
            {profile.cover_url ? (
              <Image src={profile.cover_url} alt={profile.business_name} fill sizes="(max-width: 640px) 100vw, 1248px" className="object-cover" priority />
            ) : (
              <div className="flex h-full items-center justify-center">{tProfile("coverPlaceholder")}</div>
            )}
          </div>
          <div className="flex flex-col gap-4 px-4 pb-4 sm:flex-row sm:flex-wrap sm:items-end sm:gap-6 sm:px-7 sm:pb-7">
            <ProAvatar
              src={profile.avatar_url}
              alt={profile.business_name}
              fallback={<span className="text-[26px] sm:text-[32px]">{initials}</span>}
              sizes="104px"
              pro={isPro}
              ring={4}
              badge="lg"
              intro
              className="-mt-[42px] h-[84px] w-[84px] sm:-mt-[52px] sm:h-[104px] sm:w-[104px]"
              faceClassName={isPro ? "border-[3px] border-white" : "border-4 border-white"}
            />

            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:min-w-[260px] sm:pt-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="m-0 text-2xl font-semibold tracking-[-0.01em] text-ink sm:text-[30px]">
                  {profile.business_name}
                </h1>
                {!isPro && profile.verified && (
                  <span className="flex items-center gap-1.5 rounded-full bg-verified px-2.5 py-1 text-[13px] font-semibold text-white">
                    <IconCheckmark className="h-3.5 w-3.5 flex-shrink-0" />
                    {tProfile("verifiedShort")}
                  </span>
                )}
                {!isPro && profile.admin_badge && (
                  <span className="flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[13px] font-medium text-red-600">
                    <IconShield className="h-3.5 w-3.5" />
                    {tProfile("adminBadge")}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1 text-sm text-muted sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5 sm:text-[15px]">
                {primaryCategoryName && <span className="font-medium text-ink">{primaryCategoryName}</span>}
                {profile.address && <span>{profile.address}</span>}
                <span className="hidden sm:inline">{tProfile("onPlatformSince", { year: memberSince })}</span>
              </div>
              {attributes.length > 0 && (
                <div>
                  <AttributeBadges attributes={attributes} locale={locale} />
                </div>
              )}
            </div>

            <div className="hidden flex-shrink-0 gap-2.5 sm:flex">
              <MessageSellerButton
                locale={locale}
                viewerUserId={viewer?.id ?? null}
                sellerUserId={profile.user_id}
                returnPath={`/profiles/${profile.slug}`}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <ProfileTabs
              listingsLabel={t("myListings")}
              aboutLabel={tProfile("tabAbout")}
              listingsContent={listingsTabContent}
              aboutContent={aboutTabContent}
            />
          </div>

          <div className="hidden w-full flex-col gap-4 sm:flex sm:w-full sm:max-w-[400px] sm:flex-1">
            <ContactsCard
              profile={profile}
              tProfile={tProfile}
              tContact={tContact}
              memberSince={memberSince}
              maskedPhone={maskedPhone}
            />
            {profile.lat != null && profile.lng != null && (
              <div className="overflow-hidden rounded-2xl border border-line bg-white">
                <div className="h-[240px] bg-map-bg">
                  <MiniMap lat={profile.lat} lng={profile.lng} approximate={approximate} />
                </div>
                {approximate ? (
                  <div className="px-4 py-3 text-[13px] text-muted">{tProfile("approxLocationNote")}</div>
                ) : (
                  <DirectionsLinks lat={profile.lat} lng={profile.lng} label={t("getDirections")} />
                )}
              </div>
            )}
            {viewer && (
              <Link href={`/report/profile/${profile.id}`} className="w-fit text-xs text-faint underline">
                {tReport("reportLink")}
              </Link>
            )}
          </div>
        </div>
      </div>

      <MobileActionBar
        contact={
          <ContactReveal
            profileId={profile.id}
            labels={{
              reveal: tContact("revealPhone"),
              revealing: tContact("revealing"),
              rateLimited: tContact("rateLimited"),
              error: tContact("error"),
            }}
            buttonClassName="flex flex-shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-line-strong px-2 py-3 text-[15px] font-semibold text-ink"
            revealedClassName="flex flex-shrink-0 flex-col items-center justify-center rounded-xl border border-line-strong px-3.5 py-2.5 text-center text-[13px] font-semibold text-ink"
            showEmail={false}
            maskedPhone={maskedPhone}
            compact
          />
        }
        message={
          <MessageSellerButton
            locale={locale}
            viewerUserId={viewer?.id ?? null}
            sellerUserId={profile.user_id}
            returnPath={`/profiles/${profile.slug}`}
            compact
          />
        }
      />
    </div>
  );
}

type ProfileRow = {
  id: string;
  user_id: string;
  address: string | null;
  website: string | null;
  verified: boolean | null;
};

function ContactsCard({
  profile,
  tProfile,
  tContact,
  memberSince,
  showSince,
  maskedPhone,
}: {
  profile: ProfileRow;
  tProfile: Awaited<ReturnType<typeof getTranslations>>;
  tContact: Awaited<ReturnType<typeof getTranslations>>;
  memberSince: number;
  showSince?: boolean;
  maskedPhone?: string | null;
}) {
  const website = websiteLink(profile.website);
  return (
    <div className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-5">
      <h2 className="m-0 text-base font-semibold text-ink">{tProfile("contactsTitle")}</h2>
      <div className="flex flex-col gap-3">
        {profile.address && (
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <IconPin className="h-3.5 w-3.5" />
              {tProfile("address")}
            </span>
            <span className="text-[15px] text-ink">{profile.address}</span>
          </div>
        )}
        {website && (
          <div className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <IconGlobe className="h-3.5 w-3.5" />
              {tProfile("website")}
            </span>
            {/* Seller-entered link: nofollow until the business is verified,
                so profiles can't be created just to place links. */}
            <a
              href={website.href}
              target="_blank"
              rel={profile.verified ? "noopener" : "noopener nofollow ugc"}
              className="w-fit break-all text-[15px] font-medium text-action hover:underline"
            >
              {website.label}
            </a>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <IconPhone className="h-3.5 w-3.5" />
            {tProfile("phone")} / {tProfile("emailLabel")}
          </span>
          <ContactReveal
            profileId={profile.id}
            labels={{
              reveal: tContact("reveal"),
              revealShort: tContact("revealPhone"),
              revealing: tContact("revealing"),
              rateLimited: tContact("rateLimited"),
              error: tContact("error"),
            }}
            buttonClassName="flex w-full items-center justify-center rounded-md border border-line-strong bg-white px-4 py-3 text-[15px] font-medium transition hover:border-action"
            revealedClassName="flex flex-col gap-1 text-[15px] text-ink"
            maskedPhone={maskedPhone}
          />
        </div>
        {showSince && (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted">{tProfile("onPlatformLabel")}</span>
            <span className="text-[15px] text-ink">{tProfile("sinceShort", { year: memberSince })}</span>
          </div>
        )}
      </div>
    </div>
  );
}
