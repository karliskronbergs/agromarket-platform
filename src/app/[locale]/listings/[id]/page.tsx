import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { MessageSellerButton } from "@/components/message-seller-button";
import { MobileActionBar } from "@/components/mobile-action-bar";
import { ContactReveal } from "@/components/contact-reveal";
import { MiniMap } from "@/components/mini-map";
import { getLocationModes } from "@/lib/location-privacy";
import { DirectionsLinks } from "@/components/directions-links";
import { IconShield, IconLeaf } from "@/components/icons";
import { ProPill, VerifiedPill } from "@/components/pro-avatar";
import { getProProfileIds } from "@/lib/pro";
import { formatRelativeDays, priceUnitSuffix } from "@/lib/format";
import { getAnimalGroupForCategory, breedLabel } from "@/lib/livestock";
import { buildCategoryTree, categoryMapPath, findCategoryPath, getSelfAndDescendantIds } from "@/lib/categories";
import { conditionLabel } from "@/lib/equipment";
import { Gallery } from "./gallery";
import { ViewTracker } from "./view-tracker";
import { BackBar } from "@/components/back-bar";
import { AttributeBadges, type AttributeInfo } from "@/components/attribute-badges";
import { getAttributesByProfileIds, makeListingAttributeFilter } from "@/lib/attributes";
import { buildListingProductJsonLd, buildBreadcrumbJsonLd, safeJsonLd } from "@/lib/structured-data";
import { pageMetadata } from "@/lib/metadata";
import { shareVersion } from "@/lib/share-version";

export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";

const STRIPE_BG = {
  backgroundImage:
    "repeating-linear-gradient(135deg, #eceee9 0px, #eceee9 8px, #e4e7e1 8px, #e4e7e1 16px)",
};

function initialsFor(name: string): string {
  return name.slice(0, 1).toUpperCase();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const supabase = await createClient();
  const [{ data: listing }, { data: firstImage }] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "title, description, listing_type, price, price_unit, price_plus_vat, category_id, expires_at, profiles(business_name, avatar_url, region_name)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("listing_images").select("url").eq("listing_id", id).order("sort_order").limit(1),
  ]);

  if (!listing) return {};
  const title =
    listing.listing_type === "sell" && listing.price != null ? `${listing.title} — €${listing.price}` : listing.title;
  const metadata = pageMetadata({
    locale,
    pathAndQuery: `/listings/${id}`,
    title,
    description: listing.description ?? undefined,
    // Photo + title, price, place and seller in one picture (./opengraph-image.tsx).
    // ?v= changes whenever anything drawn in it changes (see share-version.ts).
    images: [
      {
        url: `/${locale}/listings/${id}/opengraph-image?v=${shareVersion([
          listing.title,
          listing.listing_type,
          listing.price,
          listing.price_unit,
          listing.price_plus_vat,
          listing.category_id,
          listing.profiles,
          firstImage?.[0]?.url,
        ])}`,
        width: 1200,
        height: 630,
      },
    ],
  });
  // An expired listing shows the "no longer active" page: out of the index,
  // its links (similar listings, the seller) still followed.
  if (!listing.expires_at || new Date(listing.expires_at) <= new Date()) {
    metadata.robots = { index: false, follow: true };
  }
  return metadata;
}

// How long an expired listing keeps its "no longer active" page (for people
// arriving from old search results or shared links) before it is a 404.
const INACTIVE_GRACE_DAYS = 60;

type InactiveListingData = NonNullable<Awaited<ReturnType<typeof loadInactiveListing>>>;

// An expired listing (still status active, past expires_at) whose seller is
// active and which expired within the grace period; null otherwise (removed,
// pending, hidden seller, or expired long ago -> 404).
async function loadInactiveListing(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const now = new Date();
  const { data } = await supabase
    .from("listings")
    .select(
      "id, listing_type, title, price, price_unit, price_plus_vat, category_id, expires_at, profiles(id, user_id, business_name, slug, avatar_url, verified, admin_badge, address, status)",
    )
    .eq("id", id)
    .eq("status", "active")
    .lte("expires_at", now.toISOString())
    .maybeSingle();
  if (!data?.expires_at) return null;
  const profile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles;
  if (!profile || profile.status !== "active") return null;
  const graceEnds = new Date(data.expires_at).getTime() + INACTIVE_GRACE_DAYS * 24 * 60 * 60 * 1000;
  if (now.getTime() > graceEnds) return null;
  // Hidden by its owner ("Paslēpt"): never shown publicly. Its own query
  // (hidden_at is migration 0055); if it can't be read, play safe: 404.
  const { data: hidden, error: hiddenError } = await supabase
    .from("listings")
    .select("hidden_at")
    .eq("id", id)
    .maybeSingle();
  if (hiddenError || hidden?.hidden_at) return null;
  return { ...data, profile };
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations("Listing");
  const tProfile = await getTranslations("Profile");
  const tNav = await getTranslations("Nav");
  const tReport = await getTranslations("Report");
  const tContact = await getTranslations("Contact");
  const supabase = await createClient();

  const {
    data: { user: viewer },
  } = await supabase.auth.getUser();

  const { data: adminRow } = viewer
    ? await supabase.from("admins").select("user_id").eq("user_id", viewer.id).maybeSingle()
    : { data: null };
  const isAdmin = !!adminRow;

  const listingQuery = supabase
    .from("listings")
    .select(
      "id, listing_type, title, description, price, price_unit, price_plus_vat, breed, age_months, quantity, condition, manufacturer, model, organic_certified, availability, category_id, status, lat, lng, created_at, expires_at, profiles(id, user_id, business_name, slug, avatar_url, verified, admin_badge, address, region_name, country, status), categories(name_lv, name_en)",
    )
    .eq("id", id);

  const { data: rawListing } = isAdmin
    ? await listingQuery.maybeSingle()
    : await listingQuery.eq("status", "active").gt("expires_at", new Date().toISOString()).maybeSingle();

  const rawProfile = rawListing
    ? Array.isArray(rawListing.profiles)
      ? rawListing.profiles[0]
      : rawListing.profiles
    : null;
  const listing = !isAdmin && rawProfile?.status !== "active" ? null : rawListing;

  if (!listing) {
    const inactive = await loadInactiveListing(supabase, id);
    if (!inactive) notFound();
    return <InactiveListing listing={inactive} locale={locale} viewerId={viewer?.id ?? null} />;
  }

  const approximate = rawProfile?.id
    ? (await getLocationModes(supabase, [rawProfile.id])).get(rawProfile.id) === "approx"
    : false;

  const [{ data: images }, { data: allCategories }] = await Promise.all([
    supabase.from("listing_images").select("url").eq("listing_id", id).order("sort_order"),
    supabase.from("categories").select("id, slug, name_lv, name_en, parent_id"),
  ]);

  const profile = Array.isArray(listing.profiles) ? listing.profiles[0] : listing.profiles;
  const sellerIsPro = profile ? (await getProProfileIds(supabase, [profile.id])).has(profile.id) : false;
  const { data: maskedPhone } = profile
    ? await supabase.rpc("masked_profile_phone", { p_profile_id: profile.id })
    : { data: null };
  // Imported from the seller's web shop -> "Pirkt e-veikalā" button. Own,
  // error-tolerant query: external_url comes from migration 0050 and must
  // not break the listing page where that hasn't run yet.
  const { data: shopRow } = await supabase.from("listings").select("external_url").eq("id", listing.id).maybeSingle();
  const shopUrl = shopLink(shopRow?.external_url ?? null);
  const category = Array.isArray(listing.categories) ? listing.categories[0] : listing.categories;
  const categoryLabel = category ? (locale === "lv" ? category.name_lv : category.name_en) : null;
  const animalGroup = getAnimalGroupForCategory(allCategories ?? [], listing.category_id);
  const breedText = animalGroup && listing.breed ? breedLabel(animalGroup, listing.breed, locale) : null;
  const conditionText = listing.condition ? conditionLabel(listing.condition, locale) : null;
  const isSell = listing.listing_type === "sell";
  const priceText =
    listing.price != null
      ? `€${listing.price}${priceUnitSuffix(listing.price_unit, locale)}${listing.price_plus_vat ? ` ${t("plusVat")}` : ""}`
      : t("priceOnRequest");

  let activeListingsCount = 0;
  let sellerAttributes: AttributeInfo[] = [];
  let similar: {
    id: string;
    title: string;
    price: number | null;
    price_unit: string | null;
    listing_images: { url: string }[];
    profiles: { address: string | null } | { address: string | null }[] | null;
  }[] = [];
  if (profile) {
    const [{ count }, attributesByProfile, { data: similarData }] = await Promise.all([
      supabase
        .from("listings")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", profile.id)
        .eq("status", "active"),
      getAttributesByProfileIds(supabase, [profile.id]),
      listing.category_id
        ? supabase
            .from("listings")
            .select("id, title, price, price_unit, listing_images(url, sort_order), profiles(address)")
            .eq("category_id", listing.category_id)
            .eq("status", "active")
            .neq("id", listing.id)
            .gt("expires_at", new Date().toISOString())
            .limit(3)
        : Promise.resolve({ data: [] }),
    ]);
    activeListingsCount = count ?? 0;
    // The leaf (organic) badge is left out here: the header already shows
    // the listing's own "Bioloģiskais sertifikāts" chip.
    sellerAttributes = makeListingAttributeFilter(allCategories ?? [])(attributesByProfile.get(profile.id) ?? [], {
      listingType: listing.listing_type,
      categoryId: listing.category_id,
      organicCertified: false,
      breed: listing.breed,
    });
    similar = similarData ?? [];
  }

  const productJsonLd =
    listing.status === "active" && rawProfile?.status === "active"
      ? buildListingProductJsonLd({
          listing,
          profile: profile
            ? {
                business_name: profile.business_name,
                slug: profile.slug,
                address: profile.address,
                region_name: profile.region_name,
                country: profile.country,
              }
            : null,
          images: (images ?? []).map((img) => img.url),
          categoryName: categoryLabel,
          locale,
        })
      : null;

  // Breadcrumb carries the full category path (Lopkopība → Gaļas liellopi →
  // Vaislas buļļi), each step at its own clean category page.
  const categoryPath = listing.category_id
    ? findCategoryPath(buildCategoryTree(allCategories ?? []), listing.category_id)
    : [];
  const categoryCrumbs = categoryPath.map((c) => ({
    name: locale === "lv" ? c.name_lv : c.name_en,
    url: `${SITE_URL}/${locale}${
      categoryMapPath(allCategories ?? [], c.id, listing.listing_type) ??
      `/map?mode=${listing.listing_type}&category=${c.id}`
    }`,
  }));

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: tNav("tabHome"), url: `${SITE_URL}/${locale}` },
    ...categoryCrumbs,
    { name: listing.title, url: `${SITE_URL}/${locale}/listings/${listing.id}` },
  ]);

  return (
    <div className="pb-24 sm:pb-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      {productJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(productJsonLd) }}
        />
      )}
      <ViewTracker listingId={listing.id} />
      <BackBar
        fallbackHref={`/${locale}/map?mode=${listing.listing_type}`}
        fallbackLabel={tNav("listings")}
        labels={{ map: tNav("map"), listings: tNav("listings"), home: tNav("tabHome") }}
      />
      <div className="mx-auto flex w-full max-w-[1248px] flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6">
        {isAdmin && (listing.status !== "active" || rawProfile?.status !== "active") && (
          <div className="rounded-lg bg-[#fbe9dd] px-3.5 py-2.5 text-xs font-medium text-[#8a4a26]">
            {t("adminPreviewNote")} ({listing.status}
            {rawProfile?.status !== "active" ? `, ${rawProfile?.status}` : ""})
          </div>
        )}

        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
          <div className="min-w-0 flex-1 sm:flex sm:flex-col sm:gap-6">
            <Gallery images={(images ?? []).map((img) => img.url)} title={listing.title} locale={locale} />

            {/* Title/price/meta block right under the gallery, at every breakpoint */}
            <div className="flex flex-col gap-2.5 border-b border-line py-4 sm:gap-3 sm:border-0 sm:py-0">
              <TypeAndCategoryRow
                isSell={isSell}
                categoryLabel={categoryLabel}
                organic={!!listing.organic_certified}
                t={t}
              />
              <h1 className="m-0 text-balance text-[22px] font-semibold leading-[1.25] tracking-[-0.01em] text-ink sm:text-[28px] sm:leading-[1.2]">
                {listing.title}
              </h1>
              {priceText && (
                <div className="text-[26px] font-bold tracking-[-0.01em] text-ink sm:text-[30px]">{priceText}</div>
              )}
              {isSell && listing.availability === "reservation" && (
                <span className="w-fit rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-white">
                  {t("availabilityReservation")}
                </span>
              )}
              <div className="text-[13px] text-muted sm:text-sm">
                {[profile?.address, formatRelativeDays(listing.created_at, locale)].filter(Boolean).join(" · ")}
              </div>
              {sellerAttributes.length > 0 && <AttributeBadges attributes={sellerAttributes} locale={locale} />}
            </div>

            {/* Seller card right after the top info block, at every breakpoint */}
            {profile && (
              <Link
                href={`/profiles/${profile.slug}`}
                className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 transition sm:gap-3.5 sm:rounded-[18px] sm:p-[18px] sm:hover:border-action"
              >
                <SellerAvatar profile={profile} size={48} pro={sellerIsPro} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[15px] font-semibold text-ink">{profile.business_name}</span>
                    {sellerIsPro ? <ProPill /> : profile.verified && <VerifiedPill title={tProfile("verifiedShort")} />}
                  </div>
                  {categoryLabel && <div className="mt-0.5 text-[13px] text-muted">{categoryLabel}</div>}
                </div>
                <span className="text-lg text-action sm:hidden">→</span>
                <span className="hidden flex-shrink-0 text-sm font-medium text-action sm:inline">{t("viewProfile")}</span>
              </Link>
            )}

            <div className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-4 sm:p-6">
              {listing.description && (
                <div>
                  <h2 className="m-0 mb-2.5 text-lg font-semibold text-ink sm:text-xl">{t("description")}</h2>
                  <p className="m-0 whitespace-pre-line text-pretty text-[15px] leading-[1.6] text-ink sm:text-base sm:leading-[1.65]">
                    {listing.description}
                  </p>
                </div>
              )}

              <div>
                <h2 className="m-0 mb-1.5 text-lg font-semibold text-ink sm:text-xl">{t("details")}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
                  {categoryLabel && <DetailRow label={t("category")} value={categoryLabel} />}
                  {isSell && (
                    <DetailRow
                      label={t("availability")}
                      value={listing.availability === "reservation" ? t("availabilityReservation") : t("availabilityImmediate")}
                    />
                  )}
                  {breedText && <DetailRow label={t("breed")} value={breedText} />}
                  {listing.manufacturer && <DetailRow label={t("manufacturer")} value={listing.manufacturer} />}
                  {listing.model && <DetailRow label={t("model")} value={listing.model} />}
                  {listing.age_months != null && (
                    <DetailRow label={t("ageMonths")} value={`${listing.age_months} ${t("ageMonthsShort")}`} />
                  )}
                  {conditionText && <DetailRow label={t("condition")} value={conditionText} />}
                  {listing.quantity != null && (
                    <DetailRow label={t("quantity")} value={t("quantityAvailable", { count: listing.quantity })} />
                  )}
                  {profile?.address && <DetailRow label={t("location")} value={profile.address} />}
                  <DetailRow label={t("postedLabel")} value={formatRelativeDays(listing.created_at, locale)} />
                  <DetailRow label={t("listingNumber")} value={listing.id.slice(0, 8).toUpperCase()} />
                </div>
              </div>
            </div>

            {shopUrl && (
              <div className="my-3.5 sm:hidden">
                <ShopButton href={shopUrl} label={t("buyInShop")} />
              </div>
            )}
            <div className="rounded-xl bg-subtle px-3.5 py-3 text-[13px] leading-[1.5] text-[#4a535b] sm:rounded-[14px] sm:px-4 sm:py-3.5">
              {t("safetyTip")}
            </div>
          </div>

          {/* Desktop sticky contact sidebar -- mobile gets the fixed MobileActionBar instead */}
          <div className="hidden w-full flex-col gap-3.5 sm:sticky sm:top-[calc(132px_+_var(--cat-bar))] sm:flex sm:w-full sm:max-w-[400px] sm:flex-1">
            <div id="contact" className="flex flex-col gap-2 rounded-[18px] border border-line bg-white p-6 scroll-mt-[calc(6rem_+_var(--cat-bar))]">
              {shopUrl && <ShopButton href={shopUrl} label={t("buyInShop")} />}
              {profile && (
                <MessageSellerButton
                  locale={locale}
                  viewerUserId={viewer?.id ?? null}
                  sellerUserId={profile.user_id}
                  listingId={listing.id}
                  returnPath={`/listings/${listing.id}`}
                />
              )}
              {profile && (
                <ContactReveal
                  profileId={profile.id}
                  labels={{
                    reveal: tContact("reveal"),
                    revealShort: tContact("revealPhone"),
                    revealing: tContact("revealing"),
                    rateLimited: tContact("rateLimited"),
                    error: tContact("error"),
                  }}
                  buttonClassName="flex items-center justify-center rounded-md border border-line-strong px-4 py-3.5 text-base font-medium text-ink transition hover:border-action disabled:opacity-60"
                  revealedClassName="flex flex-col items-center gap-1 rounded-md border border-line-strong px-4 py-3.5 text-center text-base font-medium text-ink"
                  maskedPhone={maskedPhone}
                />
              )}
            </div>

            {listing.lat != null && listing.lng != null && (
              <div className="overflow-hidden rounded-[18px] border border-line bg-white">
                <div className="h-[200px] bg-map-bg">
                  <MiniMap
                    lat={listing.lat}
                    lng={listing.lng}
                    color={isSell ? "var(--color-action)" : "var(--color-accent)"}
                    approximate={approximate}
                  />
                </div>
                {approximate ? (
                  <div className="px-4 py-3 text-[13px] text-muted">{tProfile("approxLocationNote")}</div>
                ) : (
                  <DirectionsLinks lat={listing.lat} lng={listing.lng} label={t("getDirections")} />
                )}
              </div>
            )}

            {activeListingsCount > 1 && (
              <div className="text-sm text-muted">
                {activeListingsCount} {t("activeListings")}
              </div>
            )}

            {viewer && (
              <Link href={`/report/listing/${listing.id}`} className="w-fit text-xs text-faint underline">
                {tReport("reportLink")}
              </Link>
            )}
          </div>
        </div>

        {similar.length > 0 && (
          <div className="flex flex-col gap-3">
            <h2 className="m-0 text-lg font-semibold text-ink sm:text-2xl">{t("similarListings")}</h2>
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:gap-4 sm:px-6 [&::-webkit-scrollbar]:hidden">
              {similar.map((l) => (
                <SimilarCard key={l.id} listing={l} locale={locale} />
              ))}
            </div>
          </div>
        )}
      </div>

      {profile && (
        <MobileActionBar
          // "+PVN" moves to the small line above so the big line is just the
          // amount -- otherwise it truncates on 360-375px phones.
          typeLabel={`${isSell ? t("sell") : t("buy")}${listing.price != null && listing.price_plus_vat ? ` · ${t("plusVat")}` : ""}`}
          price={
            listing.price != null ? `€${listing.price}${priceUnitSuffix(listing.price_unit, locale)}` : t("priceOnRequest")
          }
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
              listingId={listing.id}
              returnPath={`/listings/${listing.id}`}
              compact
            />
          }
        />
      )}
    </div>
  );
}

// "No longer active" page for a recently expired listing: what it was (one
// greyed photo, title, last price), the seller, and live alternatives from
// the same part of the catalog. No contact buttons, no description.
async function InactiveListing({
  listing,
  locale,
  viewerId,
}: {
  listing: InactiveListingData;
  locale: string;
  viewerId: string | null;
}) {
  const t = await getTranslations("Listing");
  const tProfile = await getTranslations("Profile");
  const tNav = await getTranslations("Nav");
  const supabase = await createClient();
  const { profile } = listing;
  const isSell = listing.listing_type === "sell";

  const [{ data: firstImage }, { data: allCategories }, { count: sellerActiveCount }, proIds] = await Promise.all([
    supabase.from("listing_images").select("url").eq("listing_id", listing.id).order("sort_order").limit(1),
    supabase.from("categories").select("id, slug, name_lv, name_en, parent_id"),
    supabase
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profile.id)
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString()),
    getProProfileIds(supabase, [profile.id]),
  ]);
  const categories = allCategories ?? [];
  const category = categories.find((c) => c.id === listing.category_id);
  const categoryLabel = category ? (locale === "lv" ? category.name_lv : category.name_en) : null;

  // Alternatives: live listings of the same type from the listing's own
  // category and its siblings (the parent's whole branch), newest first.
  const scopeId = category?.parent_id ?? category?.id;
  const scopeIds = scopeId ? getSelfAndDescendantIds(categories, scopeId) : null;
  let similarQuery = supabase
    .from("listings")
    .select("id, title, price, price_unit, listing_images(url, sort_order), profiles!inner(address, status)")
    .eq("status", "active")
    .eq("listing_type", listing.listing_type)
    .eq("profiles.status", "active")
    .neq("id", listing.id)
    .gt("expires_at", new Date().toISOString());
  if (scopeIds) similarQuery = similarQuery.in("category_id", scopeIds);
  const { data: similarData } = await similarQuery.order("created_at", { ascending: false }).limit(8);
  const similar = (similarData ?? []).map((l) => ({
    ...l,
    listing_images: [...(l.listing_images ?? [])].sort((a, b) => a.sort_order - b.sort_order),
  }));

  const categoryHref = listing.category_id
    ? (categoryMapPath(categories, listing.category_id, listing.listing_type) ?? `/map?mode=${listing.listing_type}`)
    : `/map?mode=${listing.listing_type}`;
  // Latvian: 28.12.2026 (a spelled-out month would need the locative case
  // after "beidzās"); English: 28 December 2026.
  const expiredDate = new Date(listing.expires_at!);
  const expiredOn =
    locale === "lv"
      ? `${String(expiredDate.getDate()).padStart(2, "0")}.${String(expiredDate.getMonth() + 1).padStart(2, "0")}.${expiredDate.getFullYear()}`
      : expiredDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const priceText =
    listing.price != null
      ? `€${listing.price}${priceUnitSuffix(listing.price_unit, locale)}${listing.price_plus_vat ? ` ${t("plusVat")}` : ""}`
      : null;
  const thumb = firstImage?.[0]?.url;
  const isOwner = !!viewerId && viewerId === profile.user_id;

  return (
    <div>
      <BackBar
        fallbackHref={`/${locale}/map?mode=${listing.listing_type}`}
        fallbackLabel={tNav("listings")}
        labels={{ map: tNav("map"), listings: tNav("listings"), home: tNav("tabHome") }}
      />
      <div className="mx-auto flex w-full max-w-[1248px] flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:gap-6 sm:rounded-[18px] sm:p-6">
            <div
              style={!thumb ? STRIPE_BG : undefined}
              className="relative aspect-[4/3] w-full flex-shrink-0 overflow-hidden rounded-xl sm:w-[260px]"
            >
              {thumb && (
                <Image src={thumb} alt={listing.title} fill sizes="(min-width: 640px) 260px, 100vw" className="object-cover opacity-70 grayscale" />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <span className="w-fit rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-muted">
                {t("inactiveTitle")}
              </span>
              <TypeAndCategoryRow isSell={isSell} categoryLabel={categoryLabel} organic={false} t={t} />
              <h1 className="m-0 text-balance text-[22px] font-semibold leading-[1.25] tracking-[-0.01em] text-ink/70 sm:text-[26px]">
                {listing.title}
              </h1>
              {priceText && (
                <div className="text-sm text-muted">
                  {t("inactiveLastPrice")}: <span className="font-semibold text-ink/70">{priceText}</span>
                </div>
              )}
              <p className="m-0 text-pretty text-[15px] leading-[1.55] text-muted">{t("inactiveBody", { date: expiredOn })}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {isOwner ? (
                  <Link
                    href="/dashboard/listings"
                    className="inline-flex h-11 items-center rounded-md bg-action px-5 text-[15px] font-medium text-white transition hover:bg-action-hover"
                  >
                    {t("inactiveOwnerCta")}
                  </Link>
                ) : (
                  <Link
                    href={categoryHref}
                    className="inline-flex h-11 items-center rounded-md bg-action px-5 text-[15px] font-medium text-white transition hover:bg-action-hover"
                  >
                    {categoryLabel ? t("inactiveSeeCategory", { category: categoryLabel }) : t("inactiveSeeAll")}
                  </Link>
                )}
              </div>
            </div>
          </div>

          <Link
            href={`/profiles/${profile.slug}`}
            className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 transition sm:w-full sm:max-w-[400px] sm:gap-3.5 sm:rounded-[18px] sm:p-[18px] sm:hover:border-action"
          >
            <SellerAvatar profile={profile} size={48} pro={proIds.has(profile.id)} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[15px] font-semibold text-ink">{profile.business_name}</span>
                {proIds.has(profile.id) ? <ProPill /> : profile.verified && <VerifiedPill title={tProfile("verifiedShort")} />}
              </div>
              <div className="mt-0.5 text-[13px] text-muted">
                {(sellerActiveCount ?? 0) > 0
                  ? `${sellerActiveCount} ${t("activeListings")}`
                  : (profile.address ?? "")}
              </div>
            </div>
            <span className="text-lg text-action sm:hidden">→</span>
            <span className="hidden flex-shrink-0 text-sm font-medium text-action sm:inline">{t("viewProfile")}</span>
          </Link>
        </div>

        {similar.length > 0 && (
          <div className="flex flex-col gap-3">
            <h2 className="m-0 text-lg font-semibold text-ink sm:text-2xl">{t("similarListings")}</h2>
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:gap-4 sm:px-6 [&::-webkit-scrollbar]:hidden">
              {similar.map((l) => (
                <SimilarCard key={l.id} listing={l} locale={locale} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function TypeAndCategoryRow({
  isSell,
  categoryLabel,
  organic,
  t,
}: {
  isSell: boolean;
  categoryLabel: string | null;
  organic: boolean;
  t: Awaited<ReturnType<typeof getTranslations>>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span
        className="rounded-full px-2.5 py-1 text-xs font-semibold"
        style={isSell ? { background: "var(--color-action-soft-strong)", color: "var(--color-action-ink)" } : { background: "var(--color-accent-soft)", color: "var(--color-accent)" }}
      >
        {isSell ? t("sell") : t("buy")}
      </span>
      {categoryLabel && <span className="text-[13px] text-muted">{categoryLabel}</span>}
      {organic && (
        <span className="flex items-center gap-1 rounded-full bg-action-soft px-2.5 py-1 text-xs font-semibold text-action-ink">
          <IconLeaf className="h-3 w-3" />
          {t("organicCertified")}
        </span>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line-soft py-3 text-[15px]">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium text-ink">{value}</span>
    </div>
  );
}

type SellerLite = {
  avatar_url: string | null;
  business_name: string;
  verified: boolean | null;
  admin_badge: boolean | null;
};

function SellerAvatar({ profile, size, pro = false }: { profile: SellerLite; size: number; pro?: boolean }) {
  return (
    <div
      className={`relative flex-shrink-0 overflow-hidden rounded-full ${profile.avatar_url ? "bg-white" : "bg-avatar"}`}
      style={{ width: size, height: size }}
    >
      {profile.avatar_url ? (
        <Image src={profile.avatar_url} alt={profile.business_name} fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-semibold text-brand">
          {initialsFor(profile.business_name)}
        </div>
      )}
      {!pro && profile.admin_badge && (
        <IconShield className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white text-red-600" />
      )}
    </div>
  );
}

function SimilarCard({
  listing,
  locale,
}: {
  listing: {
    id: string;
    title: string;
    price: number | null;
    price_unit: string | null;
    listing_images: { url: string }[];
    profiles: { address: string | null } | { address: string | null }[] | null;
  };
  locale: string;
}) {
  const thumb = listing.listing_images?.[0]?.url;
  const p = Array.isArray(listing.profiles) ? listing.profiles[0] : listing.profiles;
  return (
    <Link
      href={`/listings/${listing.id}`}
      className="flex w-[180px] flex-shrink-0 snap-start flex-col overflow-hidden rounded-[14px] border border-line bg-white transition hover:shadow-[0_8px_20px_rgba(29,35,41,0.08)] sm:w-[210px]"
    >
      <div style={!thumb ? STRIPE_BG : undefined} className="relative aspect-[4/3]">
        {thumb && <Image src={thumb} alt={listing.title} fill sizes="210px" className="object-cover" />}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="line-clamp-2 text-sm font-medium leading-tight text-ink">{listing.title}</div>
        {listing.price != null && (
          <div className="text-sm font-semibold text-ink">
            €{listing.price}
            <span className="ml-1 text-xs font-normal text-muted">{priceUnitSuffix(listing.price_unit, locale)}</span>
          </div>
        )}
        {p?.address && <div className="mt-auto truncate text-xs text-muted">{p.address}</div>}
      </div>
    </Link>
  );
}

// Only plain http(s) links, tagged so the shop can see the traffic came
// from lauks24.lv.
function shopLink(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.searchParams.set("utm_source", "lauks24.lv");
    url.searchParams.set("utm_medium", "referral");
    return url.toString();
  } catch {
    return null;
  }
}

// "Buy in the online shop": one button for every seller with a web shop, in
// the same metallic style as the other main buttons (btn-metal).
function ShopButton({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="flex items-center justify-center gap-1.5 btn-metal rounded-md px-4 py-3.5 text-base font-normal text-white/95"
    >
      {label}
    </a>
  );
}
