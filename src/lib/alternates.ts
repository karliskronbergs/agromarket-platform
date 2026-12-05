import { routing } from "@/i18n/routing";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";

// pathAndQuery is the part after the locale segment, e.g. "" for the home
// page, "/listings/abc123", or "/map?mode=sell&category=xyz". Every locale
// in routing.locales shares the same path shape (no localized pathnames),
// so swapping the locale segment is all that's needed.
export function buildLanguageAlternates(pathAndQuery: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of routing.locales) {
    languages[locale] = `${SITE_URL}/${locale}${pathAndQuery}`;
  }
  languages["x-default"] = `${SITE_URL}/${routing.defaultLocale}${pathAndQuery}`;
  return languages;
}

// Canonical + hreflang alternates for a page, in the shape Next's Metadata
// API expects. The canonical is just this locale's own entry from the
// hreflang map -- every page that sets hreflang alternates should set a
// matching canonical, or search engines have no single preferred URL to
// consolidate ranking signals onto.
export function buildAlternates(locale: string, pathAndQuery: string) {
  const languages = buildLanguageAlternates(pathAndQuery);
  return { canonical: languages[locale], languages };
}

export function canonicalUrl(locale: string, pathAndQuery: string): string {
  return `${SITE_URL}/${locale}${pathAndQuery}`;
}
