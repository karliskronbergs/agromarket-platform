import type { Metadata } from "next";
import { buildAlternates, canonicalUrl } from "./alternates";

const SITE_NAME = "lauks24.lv";
const DEFAULT_OG_IMAGE = "/icon-512.png";

function ogLocale(locale: string): string {
  return locale === "lv" ? "lv_LV" : "en_US";
}

// Shared Open Graph / Twitter defaults for pages that don't build their own
// full metadata (legal pages, dashboard, auth) -- no canonical/alternates
// here since those are per-path and this has no path to anchor them to.
export function baseMetadata(locale: string): Metadata {
  return {
    openGraph: {
      siteName: SITE_NAME,
      locale: ogLocale(locale),
      type: "website",
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

// Full metadata for a crawlable, shareable page: canonical + hreflang
// alternates, and matching Open Graph / Twitter tags so a link pasted into
// WhatsApp/Facebook/Twitter shows a title, description and image instead of
// nothing.
export function pageMetadata({
  locale,
  pathAndQuery,
  title,
  description,
  images,
  ogType = "website",
}: {
  locale: string;
  pathAndQuery: string;
  title: string;
  description?: string;
  images?: string[];
  ogType?: "website" | "profile";
}): Metadata {
  const url = canonicalUrl(locale, pathAndQuery);
  const ogImages = images && images.length > 0 ? images : [DEFAULT_OG_IMAGE];
  return {
    title,
    description,
    alternates: buildAlternates(locale, pathAndQuery),
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: ogLocale(locale),
      type: ogType,
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages,
    },
  };
}
