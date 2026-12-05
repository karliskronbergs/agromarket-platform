import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { Lexend } from "next/font/google";
import { routing } from "@/i18n/routing";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { FooterGate } from "@/components/footer-gate";
import { baseMetadata } from "@/lib/metadata";
import { pickMessages } from "@/lib/messages";
import "../globals.css";

const lexend = Lexend({
  variable: "--font-heading",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "600", "700"],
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
      className={`${lexend.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f5f6f4]">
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
