import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";

// Crawlers get the real pages (home, category, region, listing, profile,
// catalog pages incl. ?page=N) but not the endless filter/sort/search/map-
// position variants of them: those all point their canonical at the clean
// page anyway, and each one is a full server render (CPU we pay for).
// Private areas (login, dashboard, admin) and the API are off-limits too.
const NO_CRAWL_PARAMS = [
  "q",
  "sort",
  "lat",
  "lng",
  "zoom",
  "mode",
  "category",
  "subcategories",
  "region",
  "breed",
  "ageMin",
  "ageMax",
  "quantityMin",
  "priceMin",
  "priceMax",
  "condition",
  "manufacturer",
  "model",
  "title",
  "organic",
  "plaukts",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/*/auth/",
        "/*/dashboard",
        "/*/admin",
        "/*/report/",
        // A parameter anywhere in the query: first (?x=) or later (&x=).
        ...NO_CRAWL_PARAMS.flatMap((p) => [`/*?${p}=`, `/*&${p}=`]),
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
