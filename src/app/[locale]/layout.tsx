import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import localFont from "next/font/local";
import { routing } from "@/i18n/routing";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { FooterGate } from "@/components/footer-gate";
import { baseMetadata } from "@/lib/metadata";
import { pickMessages } from "@/lib/messages";
import "../globals.css";

// Lexend, from files in the repo (src/fonts/lexend/README.md) instead of
// next/font/google, which downloads them from Google during every build --
// a Google Fonts hiccup failed Vercel deploys and CI runs. The same files,
// split and order as Google serves: three @font-face rules all named
// "Lexend", each for its own unicode-range, so a page only downloads what its
// text needs. Declared vietnamese, latin-ext, latin like Google: where ranges
// overlap the browser prefers the face declared last. latin and latin-ext
// (Latvian letters) are preloaded, as before. Weights 300-700 as before (a
// variable font: one file covers them all). next/font needs literal values
// here, hence the repetition. The metric-matched Arial fallback ("Lexend
// Fallback") is in globals.css with next/font/google's exact values.
const lexendVietnamese = localFont({
  src: "../../fonts/lexend/lexend-vietnamese.woff2",
  weight: "300 700",
  variable: "--font-lexend-vietnamese",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Lexend" },
    {
      prop: "unicode-range",
      value:
        "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB",
    },
  ],
});
const lexendLatinExt = localFont({
  src: "../../fonts/lexend/lexend-latin-ext.woff2",
  weight: "300 700",
  variable: "--font-lexend-latin-ext",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Lexend" },
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});
const lexend = localFont({
  src: "../../fonts/lexend/lexend-latin.woff2",
  weight: "300 700",
  variable: "--font-heading",
  fallback: ["Lexend Fallback"],
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Lexend" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const viewport: Viewport = {
  themeColor: "#3b5166",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Home" });
  return {
    ...baseMetadata(locale),
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL ?? "https://agromarket-platform-three.vercel.app",
    ),
    title: { template: "%s | lauks24.lv", default: t("title") },
    description: t("subtitle"),
    manifest: "/site.webmanifest",
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Only the not-found page's retry banner runs client-side at this level --
  // everything else (header, footer, page bodies) is server-rendered text or
  // reads its own scoped provider further down the tree. Keeping this to one
  // namespace stops every other namespace (Admin, Dashboard, Auth, ...) from
  // being serialized into every page's HTML, where a logged-out visitor
  // could otherwise read them in the page source.
  const messages = await getMessages();
  const rootMessages = pickMessages(messages, ["NotFound"]);

  return (
    <html
      lang={locale}
      // The extra subsets' variables are unused; referencing them keeps their
      // @font-face rules in the CSS.
      className={`${lexendVietnamese.variable} ${lexendLatinExt.variable} ${lexend.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white">
        <NextIntlClientProvider messages={rootMessages}>
          <SiteHeader locale={locale} />
          {children}
          <FooterGate>
            <SiteFooter locale={locale} />
          </FooterGate>
        </NextIntlClientProvider>
        <Analytics />
      </body>
    </html>
  );
}
