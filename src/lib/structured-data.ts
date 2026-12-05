import { priceUnitSuffix } from "@/lib/format";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";

// JSON-LD is embedded via dangerouslySetInnerHTML inside a literal <script>
// tag, and listing/profile titles & descriptions are seller-authored text --
// without this, a description containing "</script><script>..." would close
// the JSON-LD script tag early and inject arbitrary script into every
// visitor's page. Escaping "<" (as the standard <) is the documented
// fix; every call site below must go through this, not raw JSON.stringify.
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

type ListingForJsonLd = {
  id: string;
  listing_type: string;
  title: string;
  description: string | null;
  price: number | null;
  price_unit: string | null;
  price_plus_vat: boolean;
  availability: string | null;
  condition: string | null;
  category_id: string | null;
  expires_at: string;
};

type ProfileForJsonLd = { business_name: string; slug: string; address: string | null } | null;

// Only "sell" listings are real products -- marking up "buy" (wanted) posts
// as schema.org Product/Offer would be semantically wrong and risks Google
// treating the markup as mismatched/spammy. A missing price ("price on
// request") still gets a Product/Offer, just without a price -- Google
// won't show a price snippet for it, but the markup stays valid rather than
// skipping the listing entirely.
export function buildListingProductJsonLd({
  listing,
  profile,
  images,
  categoryName,
  locale,
}: {
  listing: ListingForJsonLd;
  profile: ProfileForJsonLd;
  images: string[];
  categoryName: string | null;
  locale: string;
}): Record<string, unknown> | null {
  if (listing.listing_type !== "sell") return null;

  const url = `${SITE_URL}/${locale}/listings/${listing.id}`;
  const availability =
    listing.availability === "reservation" ? "https://schema.org/PreOrder" : "https://schema.org/InStock";

  const itemCondition =
    listing.condition === "new"
      ? "https://schema.org/NewCondition"
      : listing.condition === "used"
        ? "https://schema.org/UsedCondition"
        : undefined;

  const offer: Record<string, unknown> = {
    "@type": "Offer",
    url,
    priceCurrency: "EUR",
    availability,
    priceValidUntil: listing.expires_at.slice(0, 10),
    ...(itemCondition ? { itemCondition } : {}),
    ...(profile
      ? {
          seller: {
            "@type": "Organization",
            name: profile.business_name,
            url: `${SITE_URL}/${locale}/profiles/${profile.slug}`,
          },
          ...(profile.address ? { availableAtOrFrom: { "@type": "Place", address: profile.address } } : {}),
        }
      : {}),
  };

  // "+PVN" means the shown price excludes VAT (added on top) -- so the price
  // itself is still exactly the number on the page, Google just also needs
  // to know whether that number already has VAT folded in.
  if (listing.price != null) {
    offer.price = listing.price;
    offer.priceSpecification = {
      "@type": "UnitPriceSpecification",
      price: listing.price,
      priceCurrency: "EUR",
      valueAddedTaxIncluded: !listing.price_plus_vat,
      // priceUnitSuffix is the same locale-aware label shown on the page
      // itself ("bale" -> "rullis" in Latvian) -- raw price_unit would have
      // said "bale" even here, out of step with what the listing displays.
      ...(listing.price_unit ? { unitText: priceUnitSuffix(listing.price_unit, locale).replace(/^\//, "") } : {}),
    };
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: listing.title,
    ...(listing.description ? { description: listing.description } : {}),
    ...(images.length > 0 ? { image: images } : {}),
    ...(categoryName ? { category: categoryName } : {}),
    url,
    offers: offer,
  };
}

type ProfileForLocalBusiness = {
  slug: string;
  business_name: string;
  description: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  avatar_url: string | null;
  cover_url: string | null;
};

// Phone/email are deliberately left out: the UI gates them behind login
// (ContactsCard) as a signup incentive, and JSON-LD lives in the raw server
// HTML, so including them here would bypass that gate for anyone reading
// page source. Address is already shown publicly in the page header, so
// it carries no equivalent tradeoff.
export function buildProfileLocalBusinessJsonLd({
  profile,
  categoryName,
  locale,
}: {
  profile: ProfileForLocalBusiness;
  categoryName: string | null;
  locale: string;
}): Record<string, unknown> {
  const images = [profile.avatar_url, profile.cover_url].filter((u): u is string => !!u);

  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: profile.business_name,
    url: `${SITE_URL}/${locale}/profiles/${profile.slug}`,
    ...(profile.description ? { description: profile.description } : {}),
    ...(images.length > 0 ? { image: images } : {}),
    ...(profile.address ? { address: profile.address } : {}),
    ...(profile.lat != null && profile.lng != null
      ? { geo: { "@type": "GeoCoordinates", latitude: profile.lat, longitude: profile.lng } }
      : {}),
    ...(categoryName ? { knowsAbout: categoryName } : {}),
  };
}

const SITE_NAME = "lauks24.lv";
// The Organization/WebSite entities represent the brand as a whole, not one
// locale's page -- a single @id reused across locales, not duplicated per
// language, linked from WebSite.publisher the way most sites running this
// pattern do it.
const ORGANIZATION_ID = `${SITE_URL}/#organization`;

// Organization: brand identity markup -- lets Google associate a logo and
// name with the site (a prerequisite for a Knowledge Panel).
export function buildOrganizationJsonLd({ logoUrl }: { logoUrl: string | null }): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    ...(logoUrl ? { logo: logoUrl } : {}),
  };
}

// WebSite + SearchAction: /map?q= genuinely filters results (confirmed: it
// ilike-matches business_name/title server-side), so this isn't inert even
// though Google retired the sitelinks searchbox that used to be the payoff
// for it -- still correct, just no longer a ranking lever.
export function buildWebSiteJsonLd(locale: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    publisher: { "@id": ORGANIZATION_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/${locale}/map?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

// ItemList of the listings/profiles actually shown on a map/category page --
// tells Google this is a collection page, not a single item.
export function buildItemListJsonLd(urls: string[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: urls.map((url, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url,
    })),
  };
}

export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
